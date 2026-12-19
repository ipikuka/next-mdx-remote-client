/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node } from "mdast-util-compose";
import { getSourceZone } from "../source-instance-composition/source-zone.js";

type SourceLookup = (node: Node) => string | undefined;

let ordinarySourceIds: WeakMap<object, string> | undefined;
let mdastLookup: SourceLookup | undefined;
let hastLookup: SourceLookup | undefined;

/** Returns the source identity of an ordinary or composed AST node. */
export function getSourceId(node: object): string | undefined {
  // The utility accessors use WeakMap lookups, not AST shape inspection.
  return (
    ordinarySourceIds?.get(node) ??
    // Both CAST implementations use the same utility accessors. SICF's
    // occurrence IDs are not SCF source IDs.
    (getSourceZone(node as Node)
      ? undefined
      : (mdastLookup?.(node as Node) ?? hastLookup?.(node as Node)))
  );
}

export function registerSourceId(node: object, id: string): void {
  if (getSourceId(node) === undefined) {
    (ordinarySourceIds ??= new WeakMap()).set(node, id);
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
