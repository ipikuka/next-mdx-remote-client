/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { isNamespaceObject } from "../lib/mrf/module-registry.js";
import { prepare } from "../lib/prepare.js";
import { suggestSource } from "../lib/scf/suggest-source.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope } from "../lib/run.js";
import {
  bundleInstances,
  type InstanceDocument,
  type InstanceLink,
} from "../lib/scf/bundle-documents.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import {
  compileInstance,
  type CompiledInstance,
  type InstanceContext,
  type SourceDocument,
} from "../lib/sicf/compile-instance.js";
import { assertInstanceScope, instanceError } from "../lib/sicf/plan-instances.js";
import {
  createSourceInstanceAllocator,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
import { createSourceReader } from "../lib/sicf/source-reader.js";
import { toSerializableError } from "../lib/serialize-error.js";
import { copyScope } from "../lib/util.js";

import type { SerializeResult, SerializeProps, SerializeOptions, Sources } from "./types.js";

/** Compiles the root and each reached source occurrence into one program, with optional CAST. */
export async function serializeWithSourceInstanceComposition<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  { source, options }: SerializeProps<TScope> & { options: SerializeOptions<TScope> },
  sources: Sources,
): Promise<SerializeResult<TFrontmatter, TScope>> {
  const {
    disableExports,
    disableImports,
    parseFrontmatter,
    scope = {} as TScope,
    vfileDataIntoScope,
  } = options;

  // An error may come after the values of "vfileDataIntoScope" are in the scope.
  const givenScope = copyScope(scope);

  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  registerSourceContext(vfile, frontmatter, scope);

  const mdxOptions = options.mdxOptions ?? {};
  const useModules = options.enableModuleResolution === true;
  const rootBase = mdxOptions.baseUrl ?? undefined;
  const readSource = createSourceReader({ sources, rootBase, parseFrontmatter });
  const allocateZone = createSourceInstanceAllocator();
  // Registered modules are known only at execution.
  const context: InstanceContext = { mdxOptions, sources, modules: {} };

  /** Compiles the documents that a compiled document imports, and links them to it. */
  async function linkSources(
    document: SourceDocument,
    { code, staticDependencies, plan, bindInstance }: CompiledInstance,
  ): Promise<InstanceDocument> {
    if (staticDependencies.length > 0) assertRuntimeScope(scope);

    // Compile reached occurrences in final HAST depth-first order so naming
    // follows the static composition, even when import declarations are reversed.
    const instances = new Map<string, InstanceLink["source"]>();
    const reached = new Set(staticDependencies);
    for (const [key, { sourceId }] of plan) {
      if (!reached.has(key)) continue;
      const zone = allocateZone(sourceId, document.zone);
      bindInstance?.(key, zone);
      instances.set(key, await compileSource(sourceId, document, zone));
    }

    // Link namespaces in the original static dependency order.
    const links: InstanceLink[] = [];
    for (const key of staticDependencies) {
      let child = instances.get(key);
      if (!child) {
        if (!Object.hasOwn(sources, key)) {
          if (useModules) continue;
          throw new Error(
            `${instanceError} Module ${JSON.stringify(key)} is not registered in "sources". If it is an MDX document, add its text to "sources". Otherwise, set "enableModuleResolution" to true and supply it through "modules" at execution.${suggestSource(key, sources)}`,
          );
        }

        child = await compileSource(key, document);
      }

      links.push({ key, isPrivate: plan.get(key)?.binding !== undefined, source: child });
    }

    return { compiledSource: code, links };
  }

  async function compileSource(
    sourceId: string,
    parent: SourceDocument,
    zone?: SourceInstance,
  ): Promise<InstanceLink["source"]> {
    // Raw sources run with the scope supplied to the root at execution.
    const document = { ...readSource(sourceId, parent.active), scope, zone };
    const { file, frontmatter } = document;
    registerSourceContext(file, frontmatter, scope);

    const compiled = await compileInstance(document, context);
    return { ...(await linkSources(document, compiled)), sourceId, frontmatter };
  }

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError(`${instanceError} Expected a registry of raw MDX sources`);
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
    const document: SourceDocument = {
      file: vfile,
      frontmatter,
      scope,
      baseUrl: rootBase,
      active,
      rootOptions: { disableImports, disableExports, vfileDataIntoScope },
    };
    const compiled = await compileInstance(document, context);
    const root = await linkSources(document, compiled);

    // Children keep the values from before CAST, as they do in RSC.
    const ordinaryScope: Record<string, unknown> = { ...scope };
    if (context.composition) {
      await context.composition.finish(vfile, scope, vfileDataIntoScope);
      assertInstanceScope(compiled.plan, scope);
    }

    // A document without module lookups needs no runner.
    const needsRunner = root.compiledSource.includes(".moduleResolution");
    if (needsRunner) assertRuntimeScope(scope);

    return {
      compiledSource: needsRunner
        ? bundleInstances(root, {
            useModules,
            inheritFrontmatter: Object.hasOwn(ordinaryScope, "frontmatter"),
            shadowedScope: Object.keys(scope)
              .filter((name) => !Object.is(scope[name], ordinaryScope[name]))
              .map((name) => [name, ordinaryScope[name]]),
          })
        : root.compiledSource,
      frontmatter,
      scope,
    };
  } catch (error: unknown) {
    return {
      error: toSerializableError(error),
      frontmatter,
      scope: givenScope,
    };
  }
}
