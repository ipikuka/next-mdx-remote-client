/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile as compileMDX, type CompileOptions as CompileMDXOptions } from "@mdx-js/mdx";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";
import type { PluggableList } from "unified-ast-transform";
import type { VFile } from "vfile";

import {
  recmaModuleProvenance,
  type LoweringProof,
} from "./plugins/recma-module-provenance.js";
import { recmaModuleResolution } from "./plugins/recma-module-resolution.js";
import { rehypeModuleProvenance, type Provenance } from "./plugins/rehype-module-provenance.js";
import { openTreeScope } from "../source-context.js";
import type { CompileOptions, CompileResult } from "../types.js";
import { createFormattedMDXError } from "../util.js";

type ModuleCompileResult = CompileResult & { staticDependencies: readonly string[] };

type ModuleCompileOptions = CompileOptions & { nativeFallback?: boolean };

export type ModuleCompilation = {
  provenance?: Provenance;
  proof?: LoweringProof;
  readonly staticDependencies: Set<string>;
  readonly nativeFallback?: boolean;
};

/**
 * Composes MDX options and places the internal plugins around user plugins.
 */
function composeCompileOptions(
  state: ModuleCompilation,
  options: CompileOptions = {},
  observe: (tree: object) => void,
): CompileMDXOptions {
  const { mdxOptions = {}, disableImports, disableExports, observers } = options;

  const remarkPlugins: PluggableList = [...(mdxOptions.remarkPlugins || [])];

  if (disableImports || disableExports) {
    remarkPlugins.push([
      remarkMdxRemoveEsm,
      [disableExports && "export", disableImports && "import"],
    ]);
  }

  if (observers) {
    remarkPlugins.unshift(observers.beforeRemark);
    if (observers.afterRemark) remarkPlugins.push(observers.afterRemark);
  }

  // A separate attacher per stage, because unified merges repeated plugins.
  remarkPlugins.unshift(() => observe);

  const compilerOptions: CompileMDXOptions = {
    ...mdxOptions,
    remarkPlugins,
    outputFormat: "function-body",
  };
  const configuredBase = compilerOptions.baseUrl || undefined;
  const baseUrl = typeof configuredBase === "object" ? configuredBase.href : configuredBase;

  return {
    ...compilerOptions,
    rehypePlugins: [
      () => observe,
      ...(observers ? [observers.beforeRehype] : []),
      ...(compilerOptions.rehypePlugins ?? []),
      ...(observers?.afterRehype ? [observers.afterRehype] : []),
      [rehypeModuleProvenance, state],
    ],
    recmaPlugins: [
      [recmaModuleProvenance, state, compilerOptions],
      ...(compilerOptions.recmaPlugins ?? []),
      [recmaModuleResolution, state, baseUrl, !!compilerOptions.recmaPlugins?.length],
    ],
  };
}

/**
 * Compiles the source and collects the emitted static registry keys.
 */
export async function compile(
  vfile: VFile,
  options?: ModuleCompileOptions,
): Promise<ModuleCompileResult> {
  const trees = openTreeScope(() => vfile);

  try {
    const state: ModuleCompilation = {
      staticDependencies: new Set(),
      nativeFallback: options?.nativeFallback,
    };
    const compiledSource = await compileMDX(
      vfile,
      composeCompileOptions(state, options, trees.observe),
    ).finally(trees.close);
    if (options?.debugCompiledSource) {
      console.log(String(compiledSource));
    }

    return {
      compiledSource,
      staticDependencies: [...state.staticDependencies],
    };
  } catch (error: any) {
    throw createFormattedMDXError(error, String(vfile));
  }
}
