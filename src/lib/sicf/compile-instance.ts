/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Program } from "estree-jsx";
import type { Plugin } from "unified-ast-transform";
import type { VFile } from "vfile";

import type { InstanceComposition } from "../cast/cast-with-sicf.js";
import { compile } from "../mrf/compile-with-mrf.js";
import type { Modules } from "../mrf/module-registry.js";
import { withSourceFormat } from "../scf/source-format.js";
import type { CompileMdxOptions, Sources } from "../types.js";
import { passVfileDataIntoScope, type VfileDataIntoScope } from "../util.js";
import {
  assertInstanceScope,
  assertLateImports,
  planInstances,
  type InstancePlan,
} from "./plan-instances.js";
import { associateSourceInstance, type SourceInstance } from "./source-instance.js";

/** The article, or one use of a document in "sources". */
export type SourceDocument = {
  file: VFile;
  frontmatter: Record<string, unknown>;
  scope: Record<string, unknown>;
  baseUrl: string | URL | undefined;
  /** The IDs of the documents from the article to this one, to detect cycles. */
  active: readonly string[];
  /** Missing in the article, and in a document that is imported but not placed. */
  zone?: SourceInstance;
  /** The options that apply only to the article; imported documents do not have them. */
  rootOptions?: {
    disableImports?: boolean;
    disableExports?: boolean;
    vfileDataIntoScope?: VfileDataIntoScope;
    debugCompiledSource?: boolean;
  };
};

/** What all documents of one evaluation or serialization share. */
export type InstanceContext = {
  mdxOptions: CompileMdxOptions;
  sources: Sources;
  modules: Modules;
  composition?: InstanceComposition;
  nativeFallback?: boolean;
};

export type CompiledInstance = {
  code: string;
  staticDependencies: readonly string[];
  plan: InstancePlan;
  /** Tells the composed AST which instance a planned key belongs to. */
  bindInstance?: (key: string, child: SourceInstance) => void;
};

/** Compiles one document and plans the instances of the documents that it places. */
export async function compileInstance(
  { file, scope, baseUrl, zone, rootOptions }: SourceDocument,
  { mdxOptions, sources, modules, composition, nativeFallback }: InstanceContext,
): Promise<CompiledInstance> {
  let plan: InstancePlan = new Map();
  const selection = rootOptions?.vfileDataIntoScope;
  const allowZones = rootOptions !== undefined || zone !== undefined;
  const observation = allowZones
    ? composition?.observe(file, zone, baseUrl, sources, mdxOptions.remarkRehypeOptions)
    : undefined;
  const checkLateImports: Plugin<[], Program> = () => (tree) =>
    assertLateImports(tree, plan, baseUrl);

  const { compiledSource, staticDependencies } = await compile(file, {
    mdxOptions: {
      ...withSourceFormat(mdxOptions, file),
      ...(observation && { remarkRehypeOptions: observation.remarkRehypeOptions }),
      baseUrl,
      providerImportSource: "#",
      // Only user plugins can add late imports.
      recmaPlugins: mdxOptions.recmaPlugins?.length
        ? [...mdxOptions.recmaPlugins, checkLateImports]
        : [],
    },
    disableImports: rootOptions?.disableImports,
    disableExports: rootOptions?.disableExports,
    debugCompiledSource: rootOptions?.debugCompiledSource,
    nativeFallback,
    observers: {
      beforeRemark: () => (tree, currentFile) =>
        associateSourceInstance(tree, currentFile, zone),
      afterRemark: observation?.captureRemark && (() => observation.captureRemark),
      beforeRehype: () => (tree, currentFile) =>
        associateSourceInstance(tree, currentFile, zone),
      afterRehype: () => (tree, currentFile) => {
        if (allowZones) {
          observation?.captureRehype?.(tree);
          plan = planInstances(
            tree,
            currentFile,
            baseUrl,
            sources,
            modules,
            scope,
            selection,
            observation?.recordSite,
          );
        }
      },
    },
  });

  if (selection) passVfileDataIntoScope(compiledSource.data, selection, scope);
  assertInstanceScope(plan, scope);

  return {
    code: String(compiledSource),
    staticDependencies,
    plan,
    bindInstance: observation?.bind,
  };
}
