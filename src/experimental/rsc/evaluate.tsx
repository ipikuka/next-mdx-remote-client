/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/compile.js";
import { prepare } from "../lib/prepare.js";
import { runSync, runAsync } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import type { EvaluateProps, EvaluateResult } from "./types.js";

/**
 * "compiles" the MDX source and "runs" the javascript code in the compiled source, so it basically "evaluates" the MDX.
 *
 * returns the frontmatter, exported object and the react server component to be rendered on the server.
 *
 */
export async function evaluate<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(props: EvaluateProps<TScope>): Promise<EvaluateResult<TFrontmatter, TScope>> {
  return evaluateDocument<TFrontmatter, TScope>(props);
}

/** Evaluates one document and optionally prepares its static registry dependencies. */
export async function evaluateDocument<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  { source, options = {}, components = {} }: EvaluateProps<TScope>,
  prepareDependencies?: (dependencies: readonly string[]) => Promise<void>,
): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const {
    mdxOptions = {},
    modules,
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
      mdxOptions,
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    if (prepareDependencies) await prepareDependencies(staticDependencies);

    // This check is necessary otherwise "await" expression in the compiledSource throws a syntax error
    const { Content, mod } = disableImports
      ? runSync(String(compiledSource), {
          modules,
          frontmatter,
          scope,
          disableRuntimeCache,
        })
      : await runAsync(String(compiledSource), {
          modules,
          mdxOptions: { baseUrl },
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
      frontmatter: frontmatter as TFrontmatter,
      scope,
      error: error as Error,
    };
  }
}
