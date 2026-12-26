/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile as compileMDX, type CompileOptions as CompileMDXOptions } from "@mdx-js/mdx";
import type { VFile } from "vfile";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";

import { getDocumentInfo } from "./prepare.js";
import { openDocumentScope } from "./source-context.js";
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
  observePlugins: ReturnType<typeof openDocumentScope>["observePlugins"],
): CompileMDXOptions {
  const { mdxOptions = {}, disableImports, disableExports } = options;

  const remarkPlugins = observePlugins(mdxOptions.remarkPlugins);

  if (disableImports || disableExports) {
    remarkPlugins.push([
      remarkMdxRemoveEsm,
      [disableExports && "export", disableImports && "import"],
    ]);
  }

  return {
    ...mdxOptions,
    remarkPlugins,
    rehypePlugins: observePlugins(mdxOptions.rehypePlugins),
    outputFormat: "function-body",
  };
}

/**
 * compiles the vfile source via the compile of the "@mdx-js/mdx".
 *
 * returns the compiled source.
 */
export async function compile(vfile: VFile, options?: CompileOptions): Promise<CompileResult> {
  const trees = openDocumentScope(vfile);

  try {
    const compiledSource = await compileMDX(
      vfile,
      composeCompileOptions(options, trees.observePlugins),
    ).finally(trees.close);

    // for debugging
    if (options?.debugCompiledSource) {
      console.log(String(compiledSource));
    }

    // await new Promise((resolve) => setTimeout(resolve, 500));

    return {
      compiledSource,
    };
  } catch (error: unknown) {
    throw createFormattedMDXError(error, String(vfile), getDocumentInfo(vfile));
  }
}
