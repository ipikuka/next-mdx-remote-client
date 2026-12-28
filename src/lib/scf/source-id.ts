/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node } from "mdast-util-compose";
import type { VFile } from "vfile";

import { recordedSourceInstance } from "../sicf/source-instance.js";
import { getSourceFile } from "../source-context.js";

type SourceLookup = (node: Node) => string | undefined;

/** `null` records that a composed node belongs to the article, which has no source ID. */
const sourceIds = new WeakMap<object, string | null>();
let mdastLookup: SourceLookup | undefined;
let hastLookup: SourceLookup | undefined;

/**
 * Returns the `sources` key of the document that a node or VFile comes from. A node without
 * a recorded identity, such as one compiled without CAST, takes the key of its document.
 */
export function getSourceId(target: Node | VFile): string | undefined {
  const id = recordedSourceId(target);
  if (id !== undefined) return id;

  const file = getSourceFile(target);
  return file && file !== target ? recordedSourceId(file) : undefined;
}

/** The identity recorded for the target itself, without looking up its document. */
export function recordedSourceId(target: object): string | undefined {
  const instance = recordedSourceInstance(target);
  if (instance !== undefined) return instance?.sourceId;

  // The utility accessors use WeakMap lookups, not AST shape inspection. Composed SICF
  // nodes are recorded as instances above, so these lookups only see SCF identities.
  const id = sourceIds.get(target);
  if (id !== undefined) return id ?? undefined;

  return mdastLookup?.(target as Node) ?? hastLookup?.(target as Node);
}

export function registerSourceId(node: object, id: string): void {
  if (recordedSourceId(node) === undefined) sourceIds.set(node, id);
}

/** Records the document of a composed node, which wins over the ID of the utilities. */
export function registerComposedSourceId(node: object, id: string | undefined): void {
  sourceIds.set(node, id ?? null);
}

/** Register the module-scoped accessor without loading an inactive composition stage. */
export function registerComposedSourceLookup(
  stage: "mdast" | "hast",
  lookup: SourceLookup,
): void {
  if (stage === "mdast") mdastLookup = lookup;
  else hastLookup = lookup;
}
