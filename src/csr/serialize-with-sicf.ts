/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Program } from "estree-jsx";
import type { Plugin } from "unified-ast-transform";
import type { VFile } from "vfile";

import { compile } from "../lib/mrf/compile-with-mrf.js";
import { isNamespaceObject } from "../lib/mrf/module-registry.js";
import { prepare } from "../lib/prepare.js";
import { withSourceFormat } from "../lib/scf/source-format.js";
import { registerSourceId } from "../lib/scf/source-id.js";
import { suggestSource } from "../lib/scf/suggest-source.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope } from "../lib/run.js";
import {
  bundleInstances,
  type InstanceDocument,
  type InstanceLink,
} from "../lib/scf/bundle-documents.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import type { InstanceComposition } from "../lib/cast/cast-with-sicf.js";
import {
  assertInstanceScope,
  assertLateImports,
  instanceError,
  planInstances,
  type InstancePlan,
} from "../lib/sicf/plan-instances.js";
import {
  associateSourceInstance,
  createSourceInstanceAllocator,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
import { toSerializableError } from "../lib/serialize-error.js";
import { copyScope, passVfileDataIntoScope } from "../lib/util.js";

import type { SerializeResult, SerializeProps, SerializeOptions, Sources } from "./types.js";

const MAX_SOURCE_INSTANCE_DEPTH = 100;
const MAX_SOURCE_COMPILATIONS = 256;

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

  let mdxOptions = options.mdxOptions ?? {};
  let composition: InstanceComposition | undefined;
  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  registerSourceContext(vfile, frontmatter, scope);

  const useModules = options.enableModuleResolution === true;
  const rootBase = mdxOptions.baseUrl ?? undefined;
  const rawSources = new Map<string, string>();
  const allocateZone = createSourceInstanceAllocator();
  let rootPlan: InstancePlan = new Map();
  let compilations = 0;

  async function compileDocument(
    file: VFile,
    baseUrl: string | URL | undefined,
    active: readonly string[],
    isRoot: boolean,
    zone?: SourceInstance,
  ): Promise<InstanceDocument> {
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
      disableExports: isRoot ? disableExports : undefined,
      disableImports: isRoot ? disableImports : undefined,
      observers: {
        beforeRemark: () => (tree, currentFile) =>
          associateSourceInstance(tree, currentFile, zone),
        afterRemark: observation?.captureRemark && (() => observation.captureRemark),
        beforeRehype: () => (tree, currentFile) =>
          associateSourceInstance(tree, currentFile, zone),
        afterRehype: () => (tree, currentFile) => {
          if (allowZones) {
            observation?.captureRehype?.(tree);
            // Registered modules are known only at execution.
            plan = planInstances(
              tree,
              currentFile,
              baseUrl,
              sources,
              {},
              scope,
              selection,
              observation?.recordSite,
            );
          }
        },
      },
    });
    if (selection) passVfileDataIntoScope(compiledSource.data, selection, scope);
    assertInstanceScope(plan, scope);
    if (staticDependencies.length > 0) assertRuntimeScope(scope);
    if (isRoot) rootPlan = plan;

    // Compile reached occurrences in final HAST depth-first order so naming
    // follows the static composition, even when import declarations are reversed.
    const instances = new Map<string, InstanceLink["source"]>();
    const reached = new Set(staticDependencies);
    for (const [key, { sourceId }] of plan) {
      if (!reached.has(key)) continue;
      const child = allocateZone(sourceId, zone);
      observation?.bind(key, child);
      instances.set(key, await compileSource(sourceId, active, child));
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

        child = await compileSource(key, active);
      }

      links.push({ key, isPrivate: plan.get(key)?.binding !== undefined, source: child });
    }

    return { compiledSource: String(compiledSource), links };
  }

  async function compileSource(
    sourceId: string,
    active: readonly string[],
    zone?: SourceInstance,
  ): Promise<InstanceLink["source"]> {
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

    const isUrl = URL.canParse(sourceId);
    if (isUrl && new URL(sourceId).href !== sourceId) {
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
    // Raw sources run with the scope supplied to the root at execution.
    registerSourceContext(child.vfile, child.frontmatter, scope);
    // A document that is imported but not placed has no instance to take the ID from.
    registerSourceId(child.vfile, sourceId);

    const document = await compileDocument(
      child.vfile,
      // Bare/alias keys have no document URL; use the configured root base.
      isUrl ? sourceId : rootBase,
      [...active, sourceId],
      false,
      zone,
    );
    return { ...document, sourceId, frontmatter: child.frontmatter };
  }

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError(`${instanceError} Expected a registry of raw MDX sources`);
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
    const root = await compileDocument(vfile, rootBase, active, true);

    // Children keep the values from before CAST, as they do in RSC.
    const ordinaryScope: Record<string, unknown> = { ...scope };
    if (composition) {
      await composition.finish(vfile, scope, vfileDataIntoScope);
      assertInstanceScope(rootPlan, scope);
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
