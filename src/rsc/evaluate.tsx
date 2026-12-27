/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/compile.js";
import { FrontmatterError, prepare } from "../lib/prepare.js";
import { registerSourceContext } from "../lib/source-context.js";
import { runSync, runAsync } from "../lib/run.js";
import { copyScope, passVfileDataIntoScope } from "../lib/util.js";

import { routeComposedPlugins } from "../lib/cast/operate-in-cast.js";
import { assertSourcesCompilation } from "../lib/sources-compilation.js";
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
  try {
    return await evaluateSource<TFrontmatter, TScope>(props);
  } catch (error) {
    if (!(error instanceof FrontmatterError)) throw error;

    return {
      content: <div className="mdx-empty" />,
      mod: {},
      frontmatter: {} as TFrontmatter,
      scope: copyScope(props.options?.scope),
      error,
    };
  }
}

async function evaluateSource<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>({
  source,
  options = {},
  components = {},
}: EvaluateProps<TScope>): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const { modules, sources, sourcesCompilation, disableNativeImportFallback } = options;
  const scope = copyScope(options.scope);
  options = { ...options, scope };

  try {
    assertSourcesCompilation(sourcesCompilation, sources);

    if (
      disableNativeImportFallback === true &&
      modules === undefined &&
      sources === undefined
    ) {
      throw new Error(
        '[module resolution in mdx] The "disableNativeImportFallback" option requires the "modules" or "sources" option.',
      );
    }

    // Without "sources", the wrapped plugins run as ordinary plugins.
    // Active CAST routing is owned by the selected composition evaluator.
    if (sources === undefined) {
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
      scope,
      error: error as Error,
    };
  }

  if (sources !== undefined) {
    if (sourcesCompilation === "compile-per-occurrence") {
      const { evaluateWithSourceInstanceComposition } = await import("./evaluate-with-sicf.js");
      return evaluateWithSourceInstanceComposition<TFrontmatter, TScope>(
        { source, options, components },
        sources,
      );
    }

    const { evaluateWithSourceComposition } = await import("./evaluate-with-scf.js");
    return evaluateWithSourceComposition<TFrontmatter, TScope>(
      { source, options, components },
      sources,
    );
  }

  // Standard MDX loads its imports itself, so they are visible only through an empty registry.
  // Without a base URL, standard MDX rejects every import.
  const showNativeImports =
    options.debug?.nativeImports && options.mdxOptions?.baseUrl && !options.disableImports;
  const registry = modules === undefined && showNativeImports ? {} : modules;

  if (registry !== undefined) {
    const { evaluateWithModuleResolution } = await import("./evaluate-with-mrf.js");
    return evaluateWithModuleResolution<TFrontmatter, TScope>(
      { source, options, components },
      registry,
    );
  }

  const {
    mdxOptions = {},
    disableExports,
    disableImports,
    disableRuntimeCache,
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
