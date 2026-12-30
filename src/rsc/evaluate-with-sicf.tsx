/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { types } from "node:util";

import { createNativeImportLog } from "../lib/mrf/native-import-log.js";
import { isNamespaceObject, type ModuleNamespace } from "../lib/mrf/module-registry.js";
import { prepare } from "../lib/prepare.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope, nestDocument } from "../lib/run.js";
import {
  compileInstance,
  type CompiledInstance,
  type InstanceContext,
  type SourceDocument,
} from "../lib/sicf/compile-instance.js";
import { assertInstanceScope, instanceError } from "../lib/sicf/plan-instances.js";
import { createDocumentModules } from "../lib/sicf/document-modules.js";
import { runWithSourceInstances } from "../lib/sicf/run-with-sicf.js";
import {
  createSourceInstanceAllocator,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
import { createSourceReader } from "../lib/sicf/source-reader.js";
import type { RunResult } from "../lib/types.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Sources } from "./types.js";

type PreparedDocument = () => Promise<RunResult>;

/** Independently compile each reached static source occurrence, with optional CAST. */
export async function evaluateWithSourceInstanceComposition<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  {
    source,
    options,
    components = {},
  }: EvaluateProps<TScope> & { options: EvaluateOptions<TScope> },
  sources: Sources,
): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const {
    disableImports,
    disableExports,
    disableRuntimeCache,
    disableNativeImportFallback,
    parseFrontmatter,
    vfileDataIntoScope,
    debug,
    debugNativeImports,
    scope = {} as TScope,
  } = options;
  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  const mdxOptions = options.mdxOptions ?? {};
  const modules = options.modules === undefined ? {} : options.modules;
  const rootBase = mdxOptions.baseUrl ?? undefined;
  const nativeFallback = !disableImports && disableNativeImportFallback !== true;
  const logNativeImport = createNativeImportLog(debugNativeImports);
  const readSource = createSourceReader({ sources, rootBase, parseFrontmatter });
  const allocateZone = createSourceInstanceAllocator();
  const context: InstanceContext = { mdxOptions, sources, modules, nativeFallback };
  let inheritedScope: Record<string, unknown> = {};

  /** Compiles a document and the documents that it places. The result executes them. */
  async function prepareDocument(document: SourceDocument): Promise<PreparedDocument> {
    registerSourceContext(document.file, document.frontmatter, document.scope);

    const compiled = await compileInstance(document, context);
    if (compiled.staticDependencies.length > 0) {
      assertRuntimeScope(document.scope);
      // All children inherit the root scope, not another child's VFile data.
      if (document.rootOptions) inheritedScope = { ...document.scope };
    }

    const instances = await prepareInstances(document, compiled);
    return () => runDocument(document, compiled, instances);
  }

  async function prepareSource(
    sourceId: string,
    parent: SourceDocument,
    zone?: SourceInstance,
  ): Promise<PreparedDocument> {
    const child = readSource(sourceId, parent.active);
    return prepareDocument({ ...child, scope: { ...inheritedScope }, zone });
  }

  /**
   * Compiles reached occurrences in final HAST depth-first order so naming
   * follows the static composition, even when import declarations are reversed.
   */
  async function prepareInstances(
    document: SourceDocument,
    { staticDependencies, plan, bindInstance }: CompiledInstance,
  ): Promise<Map<string, PreparedDocument>> {
    const instances = new Map<string, PreparedDocument>();
    const reached = new Set(staticDependencies);
    for (const [key, { sourceId, binding }] of plan) {
      if (
        reached.has(key) &&
        (binding || !Object.hasOwn(modules, key)) &&
        Object.hasOwn(sources, sourceId)
      ) {
        const zone = allocateZone(sourceId, document.zone);
        bindInstance?.(key, zone);
        instances.set(key, await prepareSource(sourceId, document, zone));
      }
    }

    return instances;
  }

  /**
   * Executes namespaces in the original static dependency order. Ordinary
   * module-only imports still compile lazily at their original execution point.
   */
  async function runDependencies(
    document: SourceDocument,
    { staticDependencies, plan }: CompiledInstance,
    instances: Map<string, PreparedDocument>,
  ) {
    const prepared = Object.create(null) as Record<string, ModuleNamespace>;
    const privateInstances = Object.create(null) as Record<string, ModuleNamespace>;
    const preloaded = new Map<PropertyKey, unknown>();
    for (const key of staticDependencies) {
      const instance = plan.get(key);
      const sourceId = instance?.sourceId ?? key;
      if (!instance?.binding && Object.hasOwn(modules, key)) {
        preloaded.set(key, modules[key]);
        continue;
      }

      const execute =
        instances.get(key) ??
        (Object.hasOwn(sources, sourceId)
          ? await prepareSource(sourceId, document)
          : undefined);
      if (!execute) continue;
      instances.delete(key);
      const { mod } = await execute();
      (instance?.binding ? privateInstances : prepared)[key] = mod;
    }

    return {
      privateInstances,
      documentModules: createDocumentModules(prepared, preloaded, {
        modules,
        sources,
        nativeFallback,
      }),
    };
  }

  async function runDocument(
    document: SourceDocument,
    compiled: CompiledInstance,
    instances: Map<string, PreparedDocument>,
  ): Promise<RunResult> {
    const { file, scope, baseUrl, rootOptions } = document;
    const { privateInstances, documentModules } = await runDependencies(
      document,
      compiled,
      instances,
    );

    if (rootOptions && context.composition) {
      await context.composition.finish(file, scope, rootOptions.vfileDataIntoScope);
      assertInstanceScope(compiled.plan, scope);
    }

    return runWithSourceInstances(
      rootOptions ? compiled.code : nestDocument(compiled.code),
      {
        modules: documentModules,
        scope,
        frontmatter: document.frontmatter,
        mdxOptions: { baseUrl, useMDXComponents: () => components },
        disableRuntimeCache,
      },
      privateInstances,
      nativeFallback,
      rootOptions?.disableImports,
      sources,
      logNativeImport,
    );
  }

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError(`${instanceError} Expected a registry of raw MDX sources`);
    }

    if (!isNamespaceObject(modules)) {
      throw new TypeError(
        "[module resolution in mdx] Expected a registry of preloaded namespaces",
      );
    }

    if (
      options.modules !== undefined &&
      (types.isProxy(modules) ||
        types.isProxy(sources) ||
        Object.getOwnPropertyNames(modules).some((key) => Object.hasOwn(sources, key)))
    ) {
      for (const key of Object.getOwnPropertyNames(sources)) {
        if (Object.hasOwn(modules, key)) {
          throw new Error(
            `${instanceError} The specifier ${JSON.stringify(key)} cannot be defined in both "modules" and "sources".`,
          );
        }
      }
    }

    const remark = routeComposedPlugins(mdxOptions.remarkPlugins, true);
    const rehype = routeComposedPlugins(mdxOptions.rehypePlugins, true);
    if (remark || rehype) {
      context.mdxOptions = {
        ...mdxOptions,
        ...(remark && { remarkPlugins: remark.ordinaryPlugins }),
        ...(rehype && { rehypePlugins: rehype.ordinaryPlugins }),
      };
      if (remark?.composed || rehype?.composed) {
        const { createInstanceComposition } = await import("../lib/cast/cast-with-sicf.js");
        context.composition = await createInstanceComposition(
          remark?.composed,
          rehype?.composed,
          String(vfile),
        );
      }
    }

    const active = rootBase && URL.canParse(rootBase) ? [new URL(rootBase).href] : [];
    const execute = await prepareDocument({
      file: vfile,
      frontmatter,
      scope,
      baseUrl: rootBase,
      active,
      rootOptions: {
        disableImports,
        disableExports,
        vfileDataIntoScope,
        debugCompiledSource: debug?.compiledSource,
      },
    });
    const { Content, mod } = await execute();
    return { content: <Content components={components} />, mod, frontmatter, scope };
  } catch (error: unknown) {
    return {
      content: <div className="mdx-empty" />,
      mod: {},
      frontmatter,
      scope,
      error: error as Error,
    };
  }
}
