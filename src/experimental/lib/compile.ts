/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile as compileMDX, type CompileOptions as CompileMDXOptions } from "@mdx-js/mdx";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";
import type { PluggableList } from "unified";
import type { VFile } from "vfile";

import { appendModuleArtifact } from "./module-artifact.js";
import {
  recmaModuleProvenance,
  type LoweringProof,
} from "./plugins/recma-module-provenance.js";
import { recmaModuleResolution } from "./plugins/recma-module-resolution.js";
import { rehypeModuleProvenance, type Provenance } from "./plugins/rehype-module-provenance.js";
import type { CompileOptions, CompileResult } from "./types.js";
import { createFormattedMDXError } from "./util.js";

export type ModuleCompilation = {
  provenance?: Provenance;
  proof?: LoweringProof;
  binding?: string;
  readonly staticDependencies: Set<string>;
};

/**
 * Composes MDX options and places the internal plugins around user plugins.
 */
function composeCompileOptions(
  state: ModuleCompilation,
  options: CompileOptions = {},
): CompileMDXOptions {
  const { mdxOptions = {}, disableImports, disableExports } = options;

  const remarkPlugins: PluggableList = [...(mdxOptions.remarkPlugins || [])];

  if (disableImports || disableExports) {
    remarkPlugins.push([
      remarkMdxRemoveEsm,
      [disableExports && "export", disableImports && "import"],
    ]);
  }

  const compilerOptions: CompileMDXOptions = {
    ...mdxOptions,
    remarkPlugins,
    outputFormat: "function-body",
  };
  const configuredBase = compilerOptions.baseUrl || undefined;
  const baseUrl = typeof configuredBase === "object" ? configuredBase.href : configuredBase;

  return {
    ...compilerOptions,
    rehypePlugins: [...(compilerOptions.rehypePlugins ?? []), [rehypeModuleProvenance, state]],
    recmaPlugins: [
      [recmaModuleProvenance, state, compilerOptions],
      ...(compilerOptions.recmaPlugins ?? []),
      [recmaModuleResolution, state, baseUrl],
    ],
  };
}

/**
 * Compiles the source and collects the emitted static registry keys.
 */
export async function compile(vfile: VFile, options?: CompileOptions): Promise<CompileResult> {
  try {
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const compiledSource = await compileMDX(vfile, composeCompileOptions(state, options));
    if (state.binding) {
      compiledSource.value = appendModuleArtifact(String(compiledSource), state.binding);
    }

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
