/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node, Root as MdastRoot } from "mdast-util-compose";
import type { Root as HastRoot } from "hast-util-compose";
import type { VFile } from "vfile";

import { getSourceFile } from "../source-context.js";

/** The immutable identity of a statically instantiated raw source. */
export interface SourceInstance {
  readonly sourceId: string;
  readonly instanceId: string;
  readonly parent?: SourceInstance;
}

/** A readable basename, independent of the import binding and canonical identity. */
function instanceBase(sourceId: string): string {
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

/** Allocate unique, readable instance identities for one evaluation. */
export function createSourceInstanceAllocator() {
  const used = new Set<string>();
  const counts = new Map<string, number>();
  return (sourceId: string, parent: SourceInstance | undefined): SourceInstance => {
    const base = instanceBase(sourceId);
    let count = counts.get(base) ?? 0;
    let instanceId = count === 0 ? base : `${base}-${count}`;
    while (used.has(instanceId)) instanceId = `${base}-${++count}`;
    counts.set(base, count + 1);
    used.add(instanceId);
    return Object.freeze({ sourceId, instanceId, ...(parent && { parent }) });
  };
}

/** `null` records that a composed node belongs to the article, which has no instance. */
let zones: WeakMap<object, SourceInstance | null> | undefined;

/**
 * Returns the SICF instance that a node or VFile belongs to. A node without a recorded
 * instance, such as one a plugin added, takes the instance of its document.
 */
export function getSourceInstance(target: Node | VFile): SourceInstance | undefined {
  if (!zones) return undefined;
  const zone = zones.get(target);
  if (zone) return zone;

  const file = getSourceFile(target);
  return (file && zones.get(file)) ?? undefined;
}

/** Returns the `instanceId` of the SICF instance that a node or VFile belongs to. */
export function getSourceInstanceId(target: Node | VFile): string | undefined {
  return getSourceInstance(target)?.instanceId;
}

/**
 * The instance recorded for the target itself, without looking up its document, or `null`
 * for a composed node that is recorded as a node of the article.
 */
export function recordedSourceInstance(target: object): SourceInstance | null | undefined {
  return zones?.get(target);
}

export function registerSourceInstance(
  target: Node | VFile,
  zone: SourceInstance | null,
): void {
  (zones ??= new WeakMap()).set(target, zone);
}

type SyntaxNode =
  MdastRoot | MdastRoot["children"][number] | HastRoot | HastRoot["children"][number];

/** Associate the actual ordinary tree at the start of each stage, not a snapshot. */
export function associateSourceInstance(
  tree: SyntaxNode,
  file: VFile,
  zone: SourceInstance | undefined,
): void {
  if (zone) registerSourceInstance(file, zone);
  if (!zones) return;

  if (!zone) zones.delete(file);

  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (zone) zones.set(node, zone);
    else zones.delete(node);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}
