/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node, Root as MdastRoot } from "mdast-util-compose";
import type { Root as HastRoot } from "hast-util-compose";
import type { VFile } from "vfile";

/** The immutable identity of a statically instantiated raw source. */
export interface SourceZone {
  readonly sourceId: string;
  readonly occurrenceId: string;
  readonly parent?: SourceZone;
}

let zones: WeakMap<object, SourceZone> | undefined;

/** Returns the SICF zone of an ordinary AST node or VFile, if recorded. */
export function getSourceZone(target: Node | VFile): SourceZone | undefined {
  return zones?.get(target);
}

type SyntaxNode =
  MdastRoot | MdastRoot["children"][number] | HastRoot | HastRoot["children"][number];

/** Associate the actual ordinary tree at the start of each stage, not a snapshot. */
export function associateSourceZone(
  tree: SyntaxNode,
  file: VFile,
  zone: SourceZone | undefined,
): void {
  if (zone) zones ??= new WeakMap();
  if (!zones) return;

  if (zone) zones.set(file, zone);
  else zones.delete(file);

  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (zone) zones.set(node, zone);
    else zones.delete(node);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}
