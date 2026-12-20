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

/** A readable basename, independent of the import binding and canonical identity. */
function zoneBase(sourceId: string): string {
  const path = URL.canParse(sourceId) ? new URL(sourceId).pathname : sourceId;
  let name = path.split("/").filter(Boolean).at(-1) ?? "";

  try {
    name = decodeURIComponent(name);
  } catch {
    // A bare registry key or URL path can contain a literal malformed escape.
  }

  return (
    name
      .replace(/\.mdx?$/i, "")
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "source"
  );
}

/** Allocate unique, readable zone identities for one evaluation. */
export function createSourceZoneAllocator() {
  const used = new Set<string>();
  const counts = new Map<string, number>();
  return (sourceId: string, parent: SourceZone | undefined): SourceZone => {
    const base = zoneBase(sourceId);
    let count = counts.get(base) ?? 0;
    let occurrenceId = count === 0 ? base : `${base}-${count}`;
    while (used.has(occurrenceId)) occurrenceId = `${base}-${++count}`;
    counts.set(base, count + 1);
    used.add(occurrenceId);
    return Object.freeze({ sourceId, occurrenceId, ...(parent && { parent }) });
  };
}

let zones: WeakMap<object, SourceZone> | undefined;

/** Returns the SICF zone of an ordinary or composed AST node or VFile, if recorded. */
export function getSourceZone(target: Node | VFile): SourceZone | undefined {
  return zones?.get(target);
}

export function registerSourceZone(target: Node | VFile, zone: SourceZone): void {
  (zones ??= new WeakMap()).set(target, zone);
}

type SyntaxNode =
  MdastRoot | MdastRoot["children"][number] | HastRoot | HastRoot["children"][number];

/** Associate the actual ordinary tree at the start of each stage, not a snapshot. */
export function associateSourceZone(
  tree: SyntaxNode,
  file: VFile,
  zone: SourceZone | undefined,
): void {
  if (zone) registerSourceZone(file, zone);
  if (!zones) return;

  if (!zone) zones.delete(file);

  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (zone) zones.set(node, zone);
    else zones.delete(node);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}
