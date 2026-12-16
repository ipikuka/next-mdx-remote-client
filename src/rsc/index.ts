/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export { MDXRemote } from "./MDXRemote.js";
export { evaluate } from "./evaluate.js";
export { inComposedAst, type ComposedAstOptions } from "./in-composed-ast.js";
export { getNodeDocumentId } from "./node-document-id.js";

export type {
  MDXRemoteProps,
  MDXRemoteOptions,
  EvaluateProps,
  EvaluateOptions,
  EvaluateResult,
  Modules,
} from "./types.js";
export type { ModuleNamespace } from "../lib/module-resolution/module-registry.js";

// for who needs to use them without installing the "mdx/types"
export type { MDXComponents, MDXContent, MDXProps, MDXModule } from "../lib/mdx-types.js";
