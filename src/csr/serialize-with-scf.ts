/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { VFile } from "vfile";

import { compile } from "../lib/mrf/compile-with-mrf.js";
import { isNamespaceObject } from "../lib/mrf/module-registry.js";
import { prepare } from "../lib/prepare.js";
import { withSourceFormat } from "../lib/scf/source-format.js";
import { registerSourceId } from "../lib/scf/source-id.js";
import { suggestSource } from "../lib/scf/suggest-source.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope } from "../lib/run.js";
import { bundleDocuments, type CompiledDocument } from "../lib/scf/bundle-documents.js";
import type { Composition } from "../lib/cast/cast-with-scf.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import { toSerializableError } from "../lib/serialize-error.js";
import { copyScope, passVfileDataIntoScope } from "../lib/util.js";

import type { SerializeResult, SerializeProps, SerializeOptions, Sources } from "./types.js";

/** Compiles the root and its reached raw sources into one program, with optional CAST. */
export async function serializeWithSourceComposition<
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
  let composition: Composition | undefined;
  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  registerSourceContext(vfile, frontmatter, scope);

  const useModules = options.enableModuleResolution === true;
  const rootBase = mdxOptions.baseUrl;
  const compiled = new Set<string>();
  const documents: CompiledDocument[] = [];

  async function compileDocument(
    file: VFile,
    baseUrl: typeof rootBase,
    active: readonly string[],
    sourceKey?: string,
  ): Promise<string> {
    const isRoot = sourceKey === undefined;
    const { compiledSource, staticDependencies } = await compile(file, {
      mdxOptions: {
        ...withSourceFormat(mdxOptions, file),
        baseUrl,
        providerImportSource: "#",
      },
      disableExports: isRoot ? disableExports : undefined,
      disableImports: isRoot ? disableImports : undefined,
      observers: composition?.observe(file, baseUrl, isRoot, sourceKey),
    });

    if (isRoot && vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    if (staticDependencies.length > 0) assertRuntimeScope(scope);

    for (const key of staticDependencies) {
      if (!compiled.has(key)) await compileSource(key, active);
    }

    return String(compiledSource);
  }

  async function compileSource(key: string, active: readonly string[]): Promise<void> {
    const hasSource = Object.hasOwn(sources, key);
    if (!hasSource && useModules) return;

    const cycleStart = active.indexOf(key);
    if (cycleStart !== -1) {
      const cycle = [...active.slice(cycleStart), key].join(" -> ");
      throw new Error(`[source composition in mdx] Circular MDX dependency: ${cycle}`);
    }

    if (!hasSource) {
      throw new Error(
        `[source composition in mdx] Module ${JSON.stringify(key)} is not registered in "sources". If it is an MDX document, add its text to "sources". Otherwise, set "enableModuleResolution" to true and supply it through "modules" at execution.${suggestSource(key, sources)}`,
      );
    }

    const raw: unknown = sources[key];
    if (typeof raw !== "string") {
      throw new TypeError(
        `[source composition in mdx] Expected a raw MDX source string for ${JSON.stringify(key)}`,
      );
    }

    if (!rootBase || !URL.canParse(rootBase)) {
      throw new Error(
        `[source composition in mdx] A valid mdxOptions.baseUrl is required to prepare MDX source ${JSON.stringify(key)}`,
      );
    }

    const isUrl = URL.canParse(key);
    if (isUrl && new URL(key).href !== key) {
      throw new Error(
        `[source composition in mdx] Expected a canonical URL for MDX source key ${JSON.stringify(key)}`,
      );
    }

    const child = prepare(raw, parseFrontmatter, key);
    // Raw sources run with the scope supplied to the root at execution.
    registerSourceContext(child.vfile, child.frontmatter, scope);
    registerSourceId(child.vfile, key);

    const compiledSource = await compileDocument(
      child.vfile,
      // Bare/alias keys have no document URL; use the configured root base.
      isUrl ? key : rootBase,
      [...active, key],
      key,
    );
    compiled.add(key);
    documents.push({ key, compiledSource, frontmatter: child.frontmatter });
  }

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError("[source composition in mdx] Expected a registry of raw MDX sources");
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
        const { createComposition } = await import("../lib/cast/cast-with-scf.js");
        composition = await createComposition(remark?.composed, rehype?.composed);
      }
    }

    const active = rootBase && URL.canParse(rootBase) ? [new URL(rootBase).href] : [];
    const compiledRoot = await compileDocument(vfile, rootBase, active);

    // Children keep the values from before CAST, as they do in RSC.
    const ordinaryScope: Record<string, unknown> = { ...scope };
    await composition?.finish(vfile, scope, vfileDataIntoScope);

    // A document without module lookups needs no runner.
    const needsRunner = compiledRoot.includes(".moduleResolution");
    if (needsRunner) assertRuntimeScope(scope);

    return {
      compiledSource: needsRunner
        ? bundleDocuments(compiledRoot, documents, {
            useModules,
            inheritFrontmatter: Object.hasOwn(ordinaryScope, "frontmatter"),
            shadowedScope: Object.keys(scope)
              .filter((name) => !Object.is(scope[name], ordinaryScope[name]))
              .map((name) => [name, ordinaryScope[name]]),
          })
        : compiledRoot,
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
