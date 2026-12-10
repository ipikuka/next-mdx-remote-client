/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile as compileMDX, type CompileOptions as CompileMDXOptions } from "@mdx-js/mdx";
import type { VFile } from "vfile";
import type { PluggableList } from "unified";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";

import type { CompileOptions, CompileResult } from "./types.js";
import { moduleResolutionPlugins } from "./module-resolution.js";
import { createFormattedMDXError } from "./util.js";

/**
 * composes an opinionated version of CompileOptions of the "@mdx-js/mdx"
 *
 * @param options CompileOptions
 * @returns CompileOptions of the "@mdx-js/mdx"
 */
function composeCompileOptions(options: CompileOptions = {}): CompileMDXOptions {
  const { mdxOptions = {}, disableImports, disableExports } = options;

  const remarkPlugins: PluggableList = [...(mdxOptions.remarkPlugins || [])];

  if (disableImports || disableExports) {
    remarkPlugins.push([
      remarkMdxRemoveEsm,
      [disableExports && "export", disableImports && "import"],
    ]);
  }

  return {
    ...mdxOptions,
    remarkPlugins,
    outputFormat: "function-body",
  };
}

/**
 * compiles the vfile source via the compile of the "@mdx-js/mdx".
 *
 * returns the compiled source.
 */
export async function compile(vfile: VFile, options?: CompileOptions): Promise<CompileResult> {
  try {
    const mdxOptions = composeCompileOptions(options);
    const { rehypePlugins, recmaPlugins, artifactMarker, staticDependencies } =
      moduleResolutionPlugins(mdxOptions);
    const compiledSource = await compileMDX(vfile, {
      ...mdxOptions,
      rehypePlugins,
      recmaPlugins,
    });
    const marker = artifactMarker();
    if (marker) {
      const source = String(compiledSource);
      compiledSource.value = source + (source.endsWith("\n") ? "" : "\n") + marker;
    }

    // for debugging
    if (options?.debugCompiledSource) {
      console.log(String(compiledSource));
    }

    // await new Promise((resolve) => setTimeout(resolve, 500));

    return {
      compiledSource,
      staticDependencies: [...staticDependencies],
    };
  } catch (error: any) {
    throw createFormattedMDXError(error, String(vfile));
  }
}
