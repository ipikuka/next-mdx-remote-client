/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { types } from "node:util";
import type { VFile } from "vfile";
import type { Program } from "estree-jsx";
import type { Plugin } from "unified-ast-transform";

import { compile } from "../lib/mrf/compile-with-mrf.js";
import { createNativeImportLog } from "../lib/mrf/native-import-log.js";
import { isNamespaceObject, type ModuleNamespace } from "../lib/mrf/module-registry.js";
import { prepare } from "../lib/prepare.js";
import { withSourceFormat } from "../lib/scf/source-format.js";
import { registerSourceId } from "../lib/scf/source-id.js";
import { assertNoSimilarSource } from "../lib/scf/suggest-source.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope, nestDocument } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";
import {
  assertInstanceScope,
  assertLateImports,
  instanceError,
  planInstances,
  type InstancePlan,
} from "../lib/sicf/plan-instances.js";
import { runWithSourceInstances } from "../lib/sicf/run-with-sicf.js";
import {
  associateSourceInstance,
  createSourceInstanceAllocator,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
import type { RunResult } from "../lib/types.js";
import type { InstanceComposition } from "../lib/cast/cast-with-sicf.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Sources } from "./types.js";

const MAX_SOURCE_INSTANCE_DEPTH = 100;
const MAX_SOURCE_COMPILATIONS = 256;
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
    scope = {} as TScope,
  } = options;
  let mdxOptions = options.mdxOptions ?? {};
  let composition: InstanceComposition | undefined;
  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  const entries = options.modules === undefined ? {} : options.modules;
  const rootBase = mdxOptions.baseUrl ?? undefined;
  const nativeFallback = !disableImports && disableNativeImportFallback !== true;
  const logNativeImport = createNativeImportLog(debug?.nativeImports);
  const rawSources = new Map<string, string>();
  const allocateZone = createSourceInstanceAllocator();
  let inheritedScope: Record<string, unknown> = {};
  let compilations = 0;

  async function prepareDocument(
    file: VFile,
    matter: Record<string, unknown>,
    localScope: Record<string, unknown>,
    baseUrl: string | URL | undefined,
    active: readonly string[],
    isRoot: boolean,
    zone?: SourceInstance,
  ): Promise<PreparedDocument> {
    registerSourceContext(file, matter, localScope);

    let plan: InstancePlan = new Map();
    const selection = isRoot ? vfileDataIntoScope : undefined;
    const allowZones = isRoot || zone !== undefined;
    const observation = allowZones
      ? composition?.observe(file, zone, baseUrl, sources, mdxOptions.remarkRehypeOptions)
      : undefined;
    const checkLateImports: Plugin<[], Program> = () => (tree) =>
      assertLateImports(tree, plan, baseUrl);
    const { compiledSource, staticDependencies } = await compile(file, {
      mdxOptions: {
        ...withSourceFormat(mdxOptions, file),
        ...(observation && { remarkRehypeOptions: observation.remarkRehypeOptions }),
        baseUrl,
        providerImportSource: "#",
        // Only user plugins can add late imports.
        recmaPlugins: mdxOptions.recmaPlugins?.length
          ? [...mdxOptions.recmaPlugins, checkLateImports]
          : [],
      },
      disableImports: isRoot ? disableImports : undefined,
      disableExports: isRoot ? disableExports : undefined,
      debugCompiledSource: isRoot ? debug?.compiledSource : undefined,
      nativeFallback,
      observers: {
        beforeRemark: () => (tree, currentFile) =>
          associateSourceInstance(tree, currentFile, zone),
        afterRemark: observation?.captureRemark && (() => observation.captureRemark),
        beforeRehype: () => (tree, currentFile) =>
          associateSourceInstance(tree, currentFile, zone),
        afterRehype: () => (tree, currentFile) => {
          if (allowZones) {
            observation?.captureRehype?.(tree);
            plan = planInstances(
              tree,
              currentFile,
              baseUrl,
              sources,
              entries,
              localScope,
              selection,
              observation?.recordSite,
            );
          }
        },
      },
    });
    if (selection) passVfileDataIntoScope(compiledSource.data, selection, localScope);
    assertInstanceScope(plan, localScope);
    if (staticDependencies.length > 0) {
      assertRuntimeScope(localScope);
      // All children inherit the root scope, not another child's VFile data.
      if (isRoot) inheritedScope = { ...localScope };
    }

    async function prepareRaw(
      sourceId: string,
      childZone?: SourceInstance,
    ): Promise<PreparedDocument> {
      if (!rootBase || !URL.canParse(rootBase)) {
        throw new Error(
          `${instanceError} A valid mdxOptions.baseUrl is required to prepare MDX source ${JSON.stringify(sourceId)}`,
        );
      }

      if (active.includes(sourceId)) {
        throw new Error(
          `${instanceError} Circular MDX dependency: ${[...active.slice(active.indexOf(sourceId)), sourceId].join(" -> ")}`,
        );
      }

      if (active.length > MAX_SOURCE_INSTANCE_DEPTH) {
        throw new Error(
          `${instanceError} Maximum source instance depth (${MAX_SOURCE_INSTANCE_DEPTH}) exceeded.`,
        );
      }

      if (compilations >= MAX_SOURCE_COMPILATIONS) {
        throw new Error(
          `${instanceError} Maximum source compilations (${MAX_SOURCE_COMPILATIONS}) exceeded.`,
        );
      }

      if (URL.canParse(sourceId) && new URL(sourceId).href !== sourceId) {
        throw new Error(
          `${instanceError} Expected a canonical URL for MDX source key ${JSON.stringify(sourceId)}`,
        );
      }

      let raw = rawSources.get(sourceId);
      if (raw === undefined) {
        raw = sources[sourceId];
        if (typeof raw !== "string") {
          throw new TypeError(
            `${instanceError} Expected a raw MDX source string for ${JSON.stringify(sourceId)}`,
          );
        }

        rawSources.set(sourceId, raw);
      }

      compilations++;
      const child = prepare(raw, parseFrontmatter, sourceId);
      // A document that is imported but not placed has no instance to take the ID from.
      registerSourceId(child.vfile, sourceId);
      return prepareDocument(
        child.vfile,
        child.frontmatter,
        { ...inheritedScope },
        URL.canParse(sourceId) ? sourceId : rootBase,
        [...active, sourceId],
        false,
        childZone,
      );
    }

    // Compile reached occurrences in final HAST depth-first order so naming
    // follows the static composition, even when import declarations are reversed.
    const instances = new Map<string, PreparedDocument>();
    if (plan.size > 0) {
      const reached = new Set(staticDependencies);
      for (const [key, instance] of plan) {
        if (
          reached.has(key) &&
          (instance.binding || !Object.hasOwn(entries, key)) &&
          Object.hasOwn(sources, instance.sourceId)
        ) {
          const child = allocateZone(instance.sourceId, zone);
          observation?.bind(key, child);
          instances.set(key, await prepareRaw(instance.sourceId, child));
        }
      }
    }

    // Execute namespaces in the original static dependency order. Ordinary
    // module-only imports still compile lazily at their original execution point.
    return async () => {
      const prepared = Object.create(null) as Record<string, ModuleNamespace>;
      const privateInstances = Object.create(null) as Record<string, ModuleNamespace>;
      const preloaded = new Map<PropertyKey, unknown>();
      for (const key of staticDependencies) {
        const instance = plan.get(key);
        const sourceId = instance?.sourceId ?? key;
        if (!instance?.binding && Object.hasOwn(entries, key)) {
          preloaded.set(key, entries[key]);
          continue;
        }

        const execute =
          instances.get(key) ??
          (Object.hasOwn(sources, sourceId) ? await prepareRaw(sourceId) : undefined);
        if (!execute) continue;
        instances.delete(key);
        const { mod } = await execute();
        (instance?.binding ? privateInstances : prepared)[key] = mod;
      }

      // Preserve lazy external lookup, but never select a different parent's raw instance.
      const modules = new Proxy(prepared, {
        getOwnPropertyDescriptor(target, key) {
          const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
          if (descriptor) return descriptor;

          if (Object.hasOwn(entries, key) || Object.hasOwn(sources, key)) {
            return { configurable: true };
          }

          // With the fallback, the native loader reports the missing module.
          if (!nativeFallback) assertNoSimilarSource(String(key), sources);
          return undefined;
        },
        get(target, key): unknown {
          if (Object.hasOwn(target, key)) return Reflect.get(target, key) as unknown;
          if (preloaded.has(key)) {
            const namespace = preloaded.get(key);
            preloaded.delete(key);
            return namespace;
          }

          if (Object.hasOwn(sources, key)) {
            throw new Error(
              `${instanceError} Module ${JSON.stringify(key)} is not registered in this document instance.`,
            );
          }

          return Reflect.get(entries, key) as unknown;
        },
      });
      if (isRoot && composition) {
        await composition.finish(file, localScope, selection);
        assertInstanceScope(plan, localScope);
      }

      return runWithSourceInstances(
        isRoot ? String(compiledSource) : nestDocument(String(compiledSource)),
        {
          modules,
          scope: localScope,
          frontmatter: matter,
          mdxOptions: { baseUrl, useMDXComponents: () => components },
          disableRuntimeCache,
        },
        privateInstances,
        nativeFallback,
        isRoot ? disableImports : undefined,
        sources,
        logNativeImport,
      );
    };
  }

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError(`${instanceError} Expected a registry of raw MDX sources`);
    }

    if (!isNamespaceObject(entries)) {
      throw new TypeError(
        "[module resolution in mdx] Expected a registry of preloaded namespaces",
      );
    }

    if (
      options.modules !== undefined &&
      (types.isProxy(entries) ||
        types.isProxy(sources) ||
        Object.getOwnPropertyNames(entries).some((key) => Object.hasOwn(sources, key)))
    ) {
      for (const key of Object.getOwnPropertyNames(sources)) {
        if (Object.hasOwn(entries, key)) {
          throw new Error(
            `${instanceError} The specifier ${JSON.stringify(key)} cannot be defined in both "modules" and "sources".`,
          );
        }
      }
    }

    const remark = routeComposedPlugins(mdxOptions.remarkPlugins, true);
    const rehype = routeComposedPlugins(mdxOptions.rehypePlugins, true);
    if (remark || rehype) {
      mdxOptions = {
        ...mdxOptions,
        ...(remark && { remarkPlugins: remark.ordinaryPlugins }),
        ...(rehype && { rehypePlugins: rehype.ordinaryPlugins }),
      };
      if (remark?.composed || rehype?.composed) {
        const { createInstanceComposition } = await import("../lib/cast/cast-with-sicf.js");
        composition = await createInstanceComposition(
          remark?.composed,
          rehype?.composed,
          String(vfile),
        );
      }
    }

    const active = rootBase && URL.canParse(rootBase) ? [new URL(rootBase).href] : [];
    const execute = await prepareDocument(vfile, frontmatter, scope, rootBase, active, true);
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
