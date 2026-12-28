/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { types } from "node:util";
import { compile } from "../lib/mrf/compile-with-mrf.js";
import { explainNativeImportError } from "../lib/mrf/native-import-error.js";
import { createNativeImportLog, type NativeImportLog } from "../lib/mrf/native-import-log.js";
import { runWithNativeModuleResolution } from "../lib/mrf/run-with-native-fallback.js";
import { prepare } from "../lib/prepare.js";
import { withSourceFormat } from "../lib/scf/source-format.js";
import { registerSourceId } from "../lib/scf/source-id.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope, runSync, runAsync, nestDocument } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import type { Composition } from "../lib/cast/cast-with-scf.js";
import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import { isNamespaceObject } from "../lib/mrf/module-registry.js";
import { prepareRawMdxModules, type PrepareDependencies } from "./prepare-raw-mdx-modules.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Sources } from "./types.js";

/** Evaluates raw sources and optionally preloaded modules and CAST. */
export async function evaluateWithSourceComposition<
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
  const nativeFallback =
    !options.disableImports && options.disableNativeImportFallback !== true;
  const modules = options.modules === undefined ? {} : options.modules;
  const logNativeImport = createNativeImportLog(options.debug?.nativeImports);
  let composition: Composition | undefined;

  try {
    if (!isNamespaceObject(sources)) {
      throw new TypeError("[source composition in mdx] Expected a registry of raw MDX sources");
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
      // Retain source-side enumeration for proxies and preserve the original
      // diagnostic order on conflicts. Neither registry's values are read.
      for (const key of Object.getOwnPropertyNames(sources)) {
        if (Object.hasOwn(modules, key)) {
          throw new Error(
            `[source composition in mdx] The specifier ${JSON.stringify(key)} cannot be defined in both "modules" and "sources".`,
          );
        }
      }
    }

    const remark = routeComposedPlugins(options.mdxOptions?.remarkPlugins, true);
    const rehype = routeComposedPlugins(options.mdxOptions?.rehypePlugins, true);
    if (remark || rehype) {
      options = {
        ...options,
        mdxOptions: {
          ...options.mdxOptions,
          ...(remark && { remarkPlugins: remark.ordinaryPlugins }),
          ...(rehype && { rehypePlugins: rehype.ordinaryPlugins }),
        },
      };
      if (remark?.composed || rehype?.composed) {
        const { createComposition } = await import("../lib/cast/cast-with-scf.js");
        composition = await createComposition(remark?.composed, rehype?.composed);
      }
    }
  } catch (error) {
    const { frontmatter } = prepare<TFrontmatter>(source, options.parseFrontmatter);

    return {
      content: <div className="mdx-empty" />,
      mod: {},
      frontmatter,
      scope: options.scope as TScope,
      error: error as Error,
    };
  }

  const prepareDependencies = prepareRawMdxModules(
    sources,
    modules,
    options,
    components,
    (child, prepare, key) =>
      evaluateDocument(
        child,
        prepare,
        nativeFallback,
        logNativeImport,
        sources,
        composition,
        false,
        key,
      ),
  );
  return evaluateDocument<TFrontmatter, TScope>(
    { source, options, components },
    prepareDependencies,
    nativeFallback,
    logNativeImport,
    sources,
    composition,
    true,
  );
}

/** Evaluates one document and optionally prepares its static registry dependencies. */
async function evaluateDocument<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  {
    source,
    options,
    components = {},
  }: EvaluateProps<TScope> & { options: EvaluateOptions<TScope> },
  prepareDependencies: PrepareDependencies,
  nativeFallback: boolean,
  logNativeImport: NativeImportLog | undefined,
  sources: Sources,
  composition?: Composition,
  isRoot = false,
  sourceKey?: string,
): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const {
    mdxOptions = {},
    disableExports,
    disableImports,
    disableRuntimeCache,
    scope = {} as TScope,
    parseFrontmatter,
    vfileDataIntoScope,
    debug,
  } = options;

  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter, sourceKey);
  registerSourceContext(vfile, frontmatter, scope);
  if (!isRoot && sourceKey !== undefined) registerSourceId(vfile, sourceKey);

  const { baseUrl } = mdxOptions;

  try {
    const { compiledSource, staticDependencies } = await compile(vfile, {
      mdxOptions: { ...withSourceFormat(mdxOptions, vfile), providerImportSource: "#" },
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
      nativeFallback,
      observers: composition?.observe(vfile, baseUrl, isRoot, sourceKey),
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    const code = isRoot ? String(compiledSource) : nestDocument(String(compiledSource));
    if (staticDependencies.length > 0) assertRuntimeScope(scope);

    const { modules } = await prepareDependencies(
      staticDependencies,
      vfileDataIntoScope ? scope : undefined,
    );
    if (composition && isRoot) await composition.finish(vfile, scope, vfileDataIntoScope);

    const useMDXComponents = () => components;
    // This check is necessary otherwise "await" expression in the compiledSource throws a syntax error
    const { Content, mod } = disableImports
      ? runSync(code, {
          modules,
          mdxOptions: { useMDXComponents },
          frontmatter,
          scope,
          disableRuntimeCache,
        })
      : await (nativeFallback ? runWithNativeModuleResolution : runAsync)(
          code,
          {
            modules,
            mdxOptions: { baseUrl, useMDXComponents },
            frontmatter,
            scope,
            disableRuntimeCache,
          },
          (key, error) =>
            explainNativeImportError("[source composition in mdx]", key, error, sources),
          logNativeImport,
        );

    return {
      content: <Content components={components} />,
      mod,
      frontmatter,
      scope,
    };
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
