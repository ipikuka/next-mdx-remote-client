/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export { MDXRemote } from "./MDXRemote.js";
export { evaluate } from "./evaluate.js";
export {
  operateInComposedAst,
  operateOnlyInComposedAst,
} from "../lib/source-composition/operate-in-composed-ast.js";
export { getNodeDocumentId } from "../lib/source-composition/node-document-id.js";
export {
  getSourceZone,
  type SourceZone,
} from "../lib/source-instance-composition/source-zone.js";

export type {
  MDXRemoteProps,
  MDXRemoteOptions,
  EvaluateProps,
  EvaluateOptions,
  EvaluateResult,
  Modules,
  Sources,
} from "./types.js";
export type { ModuleNamespace } from "../lib/module-resolution/module-registry.js";

// for who needs to use them without installing the "mdx/types"
export type { MDXComponents, MDXContent, MDXProps, MDXModule } from "../lib/mdx-types.js";
