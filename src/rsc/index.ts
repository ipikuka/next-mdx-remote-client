/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export { MDXRemote } from "./MDXRemote.js";
export { evaluate } from "./evaluate.js";
export { operateInComposedAst, operateOnlyInComposedAst } from "../lib/cast/operate-in-cast.js";
export { getSourceId } from "../lib/scf/source-id.js";
export {
  getSourceInstanceId,
  getSourceInstance,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
export {
  getSourceContext,
  getSourceDeclarations,
  type SourceDeclaration,
} from "../lib/source-context.js";

export type {
  MDXRemoteProps,
  MDXRemoteOptions,
  EvaluateProps,
  EvaluateOptions,
  EvaluateResult,
  Modules,
  Sources,
  SourcesCompilation,
} from "./types.js";
export type { ModuleNamespace } from "../lib/mrf/module-registry.js";

// for who needs to use them without installing the "mdx/types"
export type { MDXComponents, MDXContent, MDXProps, MDXModule } from "../lib/mdx-types.js";
