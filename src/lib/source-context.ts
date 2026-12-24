/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Node } from "mdast-util-compose";
import type { Pluggable, PluggableList } from "unified-ast-transform";
import type { VFile } from "vfile";

type Values = {
  frontmatter: Record<string, unknown>;
  scope: Record<string, unknown>;
  merged?: Readonly<Record<string, unknown>>;
};

/** The trees of one compilation or composed run, and the document each node belongs to. */
type TreeScope = {
  trees: object[];
  resolve: (node: object) => VFile | undefined;
};

const documents = new WeakMap<object, Values>();
const owners = new WeakMap<object, TreeScope>();
const open = new Set<TreeScope>();

/**
 * Returns the values that the MDX expressions of a document see at run time: its
 * frontmatter under `frontmatter`, and the names of its scope.
 */
export function getSourceContext(
  target: Node | VFile,
): Readonly<Record<string, unknown>> | undefined {
  const file = getSourceFile(target);
  return file && contextOf(file);
}

/** Returns the VFile of the document that a node comes from, or the VFile itself. */
export function getSourceFile(target: Node | VFile): VFile | undefined {
  if (looksLikeAVFile(target)) return target;

  // Nodes are indexed only when a plugin asks, so compilations that never ask pay nothing.
  let scope = owners.get(target);
  if (!scope) {
    for (const candidate of open) index(candidate);
    scope = owners.get(target);
  }

  return scope?.resolve(target);
}

/** Records the frontmatter and scope that a document receives at run time. */
export function registerSourceContext(
  file: VFile,
  frontmatter: Record<string, unknown>,
  scope: Record<string, unknown>,
): void {
  documents.set(file, { frontmatter, scope });
}

/** Gives a file the values of another document, such as a CAST analysis file. */
export function shareSourceContext(file: VFile, from: VFile): void {
  const values = documents.get(from);
  if (values) documents.set(file, values);
}

/**
 * Opens a scope for the trees of one run. Run `observe` as the first transformer of each
 * stage, or put the plugins of the stage through `observePlugins`, and call `close` when the
 * run ends.
 */
export function openTreeScope(resolve: TreeScope["resolve"]) {
  const scope: TreeScope = { trees: [], resolve };
  open.add(scope);

  function observe(tree: object): void {
    if (tree !== scope.trees.at(-1)) scope.trees.push(tree);
  }

  return {
    observe,
    observePlugins: (plugins: PluggableList | null | undefined): PluggableList => [
      () => observe,
      ...observeEach(plugins ?? [], observe),
    ],
    close: () => {
      open.delete(scope);
    },
  };
}

/**
 * Adds the observer after every plugin, because a plugin such as `rehype-raw` returns a new
 * tree. Each observer is a separate attacher, because unified merges repeated plugins.
 */
function observeEach(plugins: PluggableList, observe: (tree: object) => void): PluggableList {
  return plugins.flatMap<Pluggable>((entry) => {
    // Invalid entries are left for unified to report.
    if (
      entry &&
      typeof entry === "object" &&
      "plugins" in entry &&
      Array.isArray(entry.plugins)
    )
      return [{ ...entry, plugins: observeEach(entry.plugins, observe) }];

    return [entry, () => observe];
  });
}

function contextOf(file: VFile): Readonly<Record<string, unknown>> | undefined {
  const values = documents.get(file);
  if (!values) return undefined;

  // The runtime passes the scope after frontmatter, so a "frontmatter" key in scope wins.
  values.merged ??= { frontmatter: values.frontmatter, ...values.scope };
  return values.merged;
}

function index(scope: TreeScope): void {
  const pending: object[] = [...scope.trees];
  for (let node = pending.pop(); node; node = pending.pop()) {
    owners.set(node, scope);
    const { children } = node as { children?: unknown };
    if (Array.isArray(children)) pending.push(...(children as object[]));
  }
}

/**
 * taken from @mdx-js/mdx/lib/util/resolve-file-and-options.js
 */
function looksLikeAVFile(value: object): value is VFile {
  return "message" in value && "messages" in value;
}
