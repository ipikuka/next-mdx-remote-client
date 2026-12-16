/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/compile.js";
import { prepare } from "../lib/prepare.js";
import { runSync, runAsync } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import type { Composition } from "./composed-ast.js";
import { routeComposedPlugins } from "./in-composed-ast.js";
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
>({
  source,
  options = {},
  components = {},
}: EvaluateProps<TScope>): Promise<EvaluateResult<TFrontmatter, TScope>> {
  let composition: Composition | undefined;
  try {
    const routed = routeComposedPlugins(
      options.mdxOptions?.remarkPlugins,
      options.enableComposedAst,
    );
    if (routed) {
      options = {
        ...options,
        mdxOptions: { ...options.mdxOptions, remarkPlugins: routed.remarkPlugins },
      };
      if (routed.composed) {
        const { createComposition } = await import("./composed-ast.js");
        composition = createComposition(routed.composed);
      }
    }
  } catch (error) {
    const { frontmatter } = prepare<TFrontmatter>(source, options.parseFrontmatter);
    return {
      content: <div className="mdx-empty" />,
      mod: {},
      frontmatter,
      scope: options.scope ?? ({} as TScope),
      error: error as Error,
    };
  }

  const { modules } = options;
  if (modules !== undefined) {
    const { evaluateWithModuleResolution } =
      await import("./evaluate-with-module-resolution.js");
    return evaluateWithModuleResolution<TFrontmatter, TScope>(
      { source, options, components },
      modules,
      composition,
    );
  }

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

  const { baseUrl, ...compileMDXOptions } = mdxOptions;

  try {
    const { compiledSource } = await compile(vfile, {
      mdxOptions: { ...compileMDXOptions, providerImportSource: "#" },
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
      observers: composition?.observe(vfile, baseUrl, true),
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);
    if (composition) await composition.finish(vfile, scope, vfileDataIntoScope);

    const useMDXComponents = () => components;
    // This check is necessary otherwise "await" expression in the compiledSource throws a syntax error
    const { Content, mod } = disableImports
      ? runSync(String(compiledSource), {
          mdxOptions: { useMDXComponents },
          frontmatter,
          scope,
          disableRuntimeCache,
        })
      : await runAsync(String(compiledSource), {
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
      frontmatter: frontmatter as TFrontmatter,
      scope,
      error: error as Error,
    };
  }
}
