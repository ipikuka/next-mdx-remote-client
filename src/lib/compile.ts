/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile as compileMDX, type CompileOptions as CompileMDXOptions } from "@mdx-js/mdx";
import type { VFile } from "vfile";
import type { PluggableList } from "unified-ast-transform";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";

import { openTreeScope } from "./source-context.js";
import type { CompileOptions, CompileResult } from "./types.js";
import { createFormattedMDXError } from "./util.js";

/**
 * composes an opinionated version of CompileOptions of the "@mdx-js/mdx"
 *
 * @param options CompileOptions
 * @returns CompileOptions of the "@mdx-js/mdx"
 */
function composeCompileOptions(
  options: CompileOptions = {},
  observe: (tree: object) => void,
): CompileMDXOptions {
  const { mdxOptions = {}, disableImports, disableExports } = options;

  // A separate attacher per stage, because unified merges repeated plugins.
  const remarkPlugins: PluggableList = [() => observe, ...(mdxOptions.remarkPlugins || [])];

  if (disableImports || disableExports) {
    remarkPlugins.push([
      remarkMdxRemoveEsm,
      [disableExports && "export", disableImports && "import"],
    ]);
  }

  return {
    ...mdxOptions,
    remarkPlugins,
    rehypePlugins: [() => observe, ...(mdxOptions.rehypePlugins || [])],
    outputFormat: "function-body",
  };
}

/**
 * compiles the vfile source via the compile of the "@mdx-js/mdx".
 *
 * returns the compiled source.
 */
export async function compile(vfile: VFile, options?: CompileOptions): Promise<CompileResult> {
  const trees = openTreeScope(() => vfile);

  try {
    const compiledSource = await compileMDX(
      vfile,
      composeCompileOptions(options, trees.observe),
    ).finally(trees.close);

    // for debugging
    if (options?.debugCompiledSource) {
      console.log(String(compiledSource));
    }

    // await new Promise((resolve) => setTimeout(resolve, 500));

    return {
      compiledSource,
    };
  } catch (error: any) {
    throw createFormattedMDXError(error, String(vfile));
  }
}
