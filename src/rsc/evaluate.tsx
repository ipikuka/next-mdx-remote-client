/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/compile.js";
import { prepare } from "../lib/prepare.js";
import { registerSourceContext } from "../lib/source-context.js";
import { runSync, runAsync } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import { routeComposedPlugins } from "../lib/scf/operate-in-composed-ast.js";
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
  const {
    enableModuleResolution,
    enableSourceComposition,
    enableSourceInstanceComposition,
    enableComposedAst,
    modules,
    sources,
  } = options;

  try {
    if (modules !== undefined && enableModuleResolution !== true) {
      throw new Error(
        '[module resolution in mdx] The "modules" option requires "enableModuleResolution" to be enabled.',
      );
    }

    if (enableSourceComposition === true && enableSourceInstanceComposition === true) {
      throw new Error(
        '[source instance composition in mdx] "enableSourceComposition" and "enableSourceInstanceComposition" cannot both be enabled.',
      );
    }

    if (
      sources !== undefined &&
      enableSourceComposition !== true &&
      enableSourceInstanceComposition !== true
    ) {
      throw new Error(
        '[source composition in mdx] The "sources" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
      );
    }

    if (
      enableComposedAst === true &&
      enableSourceComposition !== true &&
      enableSourceInstanceComposition !== true
    ) {
      throw new Error(
        '[composed ast in mdx] The "enableComposedAst" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
      );
    }

    // Disabled registrations must still be unwrapped before ordinary compilation.
    // Active CAST routing is owned by the selected composition evaluator.
    if (enableSourceComposition !== true && enableSourceInstanceComposition !== true) {
      const remark = routeComposedPlugins(options.mdxOptions?.remarkPlugins, false);
      const rehype = routeComposedPlugins(options.mdxOptions?.rehypePlugins, false);
      if (remark || rehype) {
        options = {
          ...options,
          mdxOptions: {
            ...options.mdxOptions,
            ...(remark && { remarkPlugins: remark.ordinaryPlugins }),
            ...(rehype && { rehypePlugins: rehype.ordinaryPlugins }),
          },
        };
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

  if (enableSourceInstanceComposition === true) {
    const { evaluateWithSourceInstanceComposition } = await import("./evaluate-with-sicf.js");
    return evaluateWithSourceInstanceComposition<TFrontmatter, TScope>({
      source,
      options,
      components,
    });
  }

  if (enableSourceComposition === true) {
    const { evaluateWithSourceComposition } = await import("./evaluate-with-scf.js");
    return evaluateWithSourceComposition<TFrontmatter, TScope>({ source, options, components });
  }

  if (enableModuleResolution === true) {
    const { evaluateWithModuleResolution } = await import("./evaluate-with-mrf.js");
    return evaluateWithModuleResolution<TFrontmatter, TScope>(
      { source, options, components },
      modules === undefined ? {} : modules,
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
  registerSourceContext(vfile, frontmatter, scope);

  const { baseUrl, ...compileMDXOptions } = mdxOptions;

  try {
    const { compiledSource } = await compile(vfile, {
      mdxOptions: { ...compileMDXOptions, providerImportSource: "#" },
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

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
