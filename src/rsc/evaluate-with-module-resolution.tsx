/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/module-resolution/compile-with-module-resolution.js";
import { runWithNativeModuleResolution } from "../lib/module-resolution/run-with-native-module-resolution.js";
import { prepare } from "../lib/prepare.js";
import { assertRuntimeScope, runSync, runAsync } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import { prepareRawMdxModules, type PrepareDependencies } from "./prepare-raw-mdx-modules.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Modules } from "./types.js";

/** Evaluates the root and its reachable raw MDX modules using one registry. */
export async function evaluateWithModuleResolution<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  props: EvaluateProps<TScope> & { options: EvaluateOptions<TScope> },
  modules: Modules,
): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const { disableImports, nativeModuleImportFallback } = props.options;
  const nativeFallback = !disableImports && nativeModuleImportFallback !== false;
  const prepareDependencies = prepareRawMdxModules(
    modules,
    props.options,
    props.components,
    nativeFallback
      ? (child, prepare) => evaluateDocument(child, prepare, true)
      : evaluateDocument,
  );
  return evaluateDocument<TFrontmatter, TScope>(props, prepareDependencies, nativeFallback);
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
  nativeFallback = false,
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

  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);

  const { baseUrl } = mdxOptions;

  try {
    const { compiledSource, staticDependencies } = await compile(vfile, {
      mdxOptions: { ...mdxOptions, providerImportSource: "#" },
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
      nativeFallback,
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    const code = String(compiledSource);
    if (staticDependencies.length > 0) assertRuntimeScope(scope);

    const { modules } = await prepareDependencies(
      staticDependencies,
      vfileDataIntoScope ? scope : undefined,
    );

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
      : await (nativeFallback ? runWithNativeModuleResolution : runAsync)(code, {
          modules,
          mdxOptions: { baseUrl, useMDXComponents },
          frontmatter,
          scope,
          disableRuntimeCache,
        });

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
