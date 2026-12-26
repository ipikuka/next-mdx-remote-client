/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Program } from "estree-jsx";
import type { Node } from "mdast-util-compose";
import type { Pluggable, PluggableList } from "unified-ast-transform";
import type { VFile } from "vfile";

type Values = {
  frontmatter: Record<string, unknown>;
  scope: Record<string, unknown>;
  merged?: Readonly<Record<string, unknown>>;
  /** The declarations of the detached copy that a composed AST uses. */
  declarations?: readonly SourceDeclaration[];
};

/** An `mdxjsEsm` node: the `import` and `export` statements of an MDX document. */
export type SourceDeclaration = Node & {
  type: "mdxjsEsm";
  value: string;
  data?: { estree?: Program | null };
};

/** The trees of one compilation or composed run, and the document each node belongs to. */
type TreeScope = {
  trees: object[];
  resolve: (node: object) => VFile | undefined;
  /** The declarations in the current tree, kept while one plugin runs. */
  declarations?: readonly SourceDeclaration[];
};

const documents = new WeakMap<object, Values>();
const owners = new WeakMap<object, TreeScope>();
const open = new Set<TreeScope>();
/** The documents in ordinary compilation, whose declarations are still in the tree. */
const compiling = new WeakMap<VFile, TreeScope>();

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

/**
 * Returns the `import` and `export` statements of a document in document order, also in a
 * composed AST, where they are not in the tree.
 */
export function getSourceDeclarations(
  target: Node | VFile,
): readonly SourceDeclaration[] | undefined {
  const file = getSourceFile(target);
  if (!file) return undefined;

  const scope = compiling.get(file);
  const tree = scope?.trees.at(-1);
  if (!scope || !tree) return documents.get(file)?.declarations;

  // A plugin may ask for every heading, so the tree is read once for each plugin.
  scope.declarations ??= declarationsOf(tree);
  return scope.declarations;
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

/** Records the declarations of a detached copy before they are removed from it. */
export function registerSourceDeclarations(file: VFile, copy: object): void {
  const values = documents.get(file);
  if (values) values.declarations = declarationsOf(copy);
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
    // The plugin that ran may have added or removed statements.
    scope.declarations = undefined;
  }

  return {
    scope,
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

/** Opens a tree scope for the ordinary compilation of one document. */
export function openDocumentScope(file: VFile) {
  const { scope, ...trees } = openTreeScope(() => file);
  compiling.set(file, scope);

  return {
    ...trees,
    close: () => {
      compiling.delete(file);
      trees.close();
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

/** Collects the statements at any depth, because a plugin may have wrapped them. */
function declarationsOf(tree: object): SourceDeclaration[] {
  const declarations: SourceDeclaration[] = [];
  const pending: object[] = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if ("type" in node && node.type === "mdxjsEsm")
      declarations.push(node as SourceDeclaration);
    const { children } = node as { children?: unknown };
    if (Array.isArray(children)) pending.push(...[...(children as object[])].reverse());
  }
  return declarations;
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
