/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node } from "mdast-util-compose";

type SourceLookup = (node: Node) => string | undefined;

let ordinaryDocumentIds: WeakMap<object, string> | undefined;
let mdastLookup: SourceLookup | undefined;
let hastLookup: SourceLookup | undefined;

/** Returns the document identity of an ordinary or composed AST node. */
export function getNodeDocumentId(node: object): string | undefined {
  // The utility accessors use WeakMap lookups, not AST shape inspection.
  return (
    ordinaryDocumentIds?.get(node) ?? mdastLookup?.(node as Node) ?? hastLookup?.(node as Node)
  );
}

export function registerNodeDocumentId(node: object, id: string): void {
  if (getNodeDocumentId(node) === undefined) {
    (ordinaryDocumentIds ??= new WeakMap()).set(node, id);
  }
}

/** Register the module-scoped accessor without loading an inactive composition stage. */
export function registerComposedSourceLookup(
  stage: "mdast" | "hast",
  lookup: SourceLookup,
): void {
  if (stage === "mdast") mdastLookup = lookup;
  else hastLookup = lookup;
}
