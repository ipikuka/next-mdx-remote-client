/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Root as HastRoot } from "hast-util-compose";
import type { Root } from "mdast-util-compose";
import type {} from "mdast-util-mdx";
import { transform, type Transformer } from "unified-ast-transform";
import { VFile } from "vfile";

import { canonicalizeSpecifier } from "../mrf/module-specifier.js";
import { exportName } from "../mrf/plugins/mdx-module-ast.js";
import {
  openTreeScope,
  registerSourceDeclarations,
  shareSourceContext,
} from "../source-context.js";
import type { CompileOptions } from "../types.js";
import { passVfileDataIntoScope, type VfileDataIntoScope } from "../util.js";
import {
  recordedSourceId,
  registerComposedSourceId,
  registerComposedSourceLookup,
  registerSourceId,
} from "../scf/source-id.js";
import { isChildrenSlot } from "./children-slot.js";
import type { ComposedRegistration } from "./operate-in-cast.js";

type RootContent = Root["children"][number];
type HastContent = HastRoot["children"][number];
type SyntaxNode = Root | RootContent | HastRoot | HastContent;
type Document<T extends Root | HastRoot> = {
  tree: T;
  error?: Error;
  defaults: Map<string, string>;
};
/** A use of a document, `undefined` for the article, and the source of the tag's children. */
type Use = { key: string | undefined; children?: string };

const prefix = "[composed ast in mdx]";

function associate(tree: SyntaxNode, id: string | undefined): void {
  if (id === undefined) return;
  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    registerSourceId(node, id);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}

function documentImports(tree: Root | HastRoot, baseUrl: string | URL | undefined) {
  const defaults = new Map<string, string>();
  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") continue;
    for (const statement of node.data?.estree?.body ?? []) {
      if (statement.type !== "ImportDeclaration" || typeof statement.source.value !== "string")
        continue;
      for (const specifier of statement.specifiers) {
        if (
          specifier.type !== "ImportDefaultSpecifier" &&
          !(
            specifier.type === "ImportSpecifier" && exportName(specifier.imported) === "default"
          )
        )
          continue;

        try {
          defaults.set(
            specifier.local.name,
            canonicalizeSpecifier(statement.source.value, baseUrl),
          );
        } catch {
          // An invalid specifier stays the responsibility of the ordinary compiler.
        }
      }
    }
  }

  return defaults;
}

/** Remove ESM from detached analysis snapshots. */
function stripEsm(tree: Root | HastRoot): void {
  const pending: SyntaxNode[] = [tree];
  const seen = new WeakSet<object>();
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (seen.has(node)) continue;
    seen.add(node);
    if (!("children" in node)) continue;
    const parent: { children: (RootContent | HastContent)[] } = node;
    parent.children = parent.children.filter((child) => child.type !== "mdxjsEsm");
    for (const child of parent.children) pending.push(child);
  }
}

/** Replaces the IDs of temporary sources with the `sources` key of the document. */
function restoreSourceIds(tree: SyntaxNode, uses: ReadonlyMap<string, Use>): void {
  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const id = recordedSourceId(node);
    const use = id === undefined ? undefined : uses.get(id);
    if (use) registerComposedSourceId(node, use.key);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}

/** Each active AST stage owns its snapshots and runs the same composition lifecycle. */
function createStage<T extends Root | HastRoot>(
  utility: {
    name: "mdast-util-compose" | "hast-util-compose";
    clone: (tree: T) => T;
    compose: (
      tree: T,
      options: {
        sources: Readonly<Record<string, T>>;
        resolve: (
          node: Readonly<SyntaxNode>,
          sourceId: string | undefined,
        ) => string | undefined;
      },
    ) => T;
  },
  plugins: readonly ComposedRegistration[],
) {
  const documents = new Map<string, Document<T>>();
  let root: Document<T>;

  function capture(
    file: VFile,
    baseUrl: string | URL | null | undefined,
    isRoot: boolean,
    id: string | undefined,
  ): (tree: T) => void {
    return (tree) => {
      // Record failures, but only report them if this stage actually uses the source.
      const document: Document<T> = { tree, defaults: new Map() };
      if (isRoot) root = document;
      else if (id !== undefined) documents.set(id, document);

      try {
        document.tree = utility.clone(tree);
        document.defaults = documentImports(document.tree, baseUrl ?? undefined);
        registerSourceDeclarations(file, document.tree);
        stripEsm(document.tree);
      } catch (cause) {
        const canonical = baseUrl && URL.canParse(baseUrl) ? new URL(baseUrl).href : undefined;
        const label = id ?? canonical ?? file.path ?? "the root document";
        document.error = new Error(
          `${prefix} Cannot capture ${JSON.stringify(label)}: ${String(cause)}`,
          { cause },
        );
      }
    };
  }

  function assemble(): T {
    if (root.error) throw root.error;
    const sourceDocuments = Object.fromEntries(documents);
    const sources = Object.fromEntries(
      Object.entries(sourceDocuments).map(([key, document]): [string, T] => [
        key,
        document.tree,
      ]),
    );

    // Each tag such as <Card>…</Card> adds two temporary sources: the document of the tag,
    // where {props.children} stands for the children of this tag, and the children, which
    // belong to the document that contains the tag.
    const uses = new Map<string, Use>();

    try {
      const tree = utility.compose(root.tree, {
        sources,
        resolve(node, sourceId) {
          const use = (sourceId !== undefined && uses.get(sourceId)) || { key: sourceId };
          if (use.children !== undefined && isChildrenSlot(node)) return use.children;

          const document = use.key === undefined ? root : sourceDocuments[use.key];
          if (node.type === "mdxJsxFlowElement" && node.name && !/^[a-z]/.test(node.name)) {
            const key = document.defaults.get(node.name);
            if (key !== undefined) {
              const child = documents.get(key);
              if (child) {
                if (child.error) throw child.error;
                if (node.children.length === 0) return key;

                // No key in "sources" starts with a null character.
                const children = `\0children:${uses.size}`;
                const id = `\0use:${uses.size}`;
                sources[children] = { type: "root", children: node.children } as Root as T;
                sources[id] = child.tree;
                uses.set(children, use);
                uses.set(id, { key, children });
                return id;
              }
            }
          }

          return undefined;
        },
      });
      if (uses.size > 0) restoreSourceIds(tree, uses);
      return tree;
    } catch (cause) {
      if (cause instanceof Error && cause.message.startsWith(`[${utility.name}]`)) {
        throw new Error(`${prefix} ${cause.message}`, { cause });
      }

      throw cause;
    }
  }

  async function run(analysis: VFile, observe: Transformer<T, T>): Promise<VFile> {
    const tree = assemble();
    const transformers: Transformer<T, T>[] = [observe];
    for (const [plugin, ...options] of plugins) {
      // CAST supports context-independent, same-type transformers only.
      const initialize = plugin as (...options: unknown[]) => Transformer<T, T> | void;
      const transformer = initialize(...options);
      if (typeof transformer === "function") transformers.push(transformer);
    }

    const { file } = await transform(tree, analysis, transformers);
    return file;
  }

  return { capture, run };
}

export type Composition = Awaited<ReturnType<typeof createComposition>>;

export async function createComposition(
  remarkPlugins: readonly ComposedRegistration[] | undefined,
  rehypePlugins: readonly ComposedRegistration[] | undefined,
) {
  // A stage that has no composed plugins must not load its composition utility.
  const remark = remarkPlugins
    ? await import("mdast-util-compose").then(({ cloneMdast, composeMdast, getSourceId }) => {
        registerComposedSourceLookup("mdast", getSourceId);
        return createStage<Root>(
          {
            name: "mdast-util-compose",
            clone: cloneMdast,
            compose: composeMdast,
          },
          remarkPlugins,
        );
      })
    : undefined;
  const rehype = rehypePlugins
    ? await import("hast-util-compose").then(({ cloneHast, composeHast, getSourceId }) => {
        registerComposedSourceLookup("hast", getSourceId);
        return createStage<HastRoot>(
          {
            name: "hast-util-compose",
            clone: cloneHast,
            compose: composeHast,
          },
          rehypePlugins,
        );
      })
    : undefined;
  let rootSource = "";
  const files = new Map<string, VFile>();

  function observe(
    file: VFile,
    baseUrl: string | URL | null | undefined,
    isRoot: boolean,
    sourceKey?: string,
  ): NonNullable<CompileOptions["observers"]> {
    const id = isRoot ? undefined : sourceKey;
    if (isRoot) rootSource = String(file);
    else if (id !== undefined) files.set(id, file);

    return {
      beforeRemark: () => (tree) => associate(tree, id),
      afterRemark: remark && (() => remark.capture(file, baseUrl, isRoot, id)),
      beforeRehype: () => (tree) => associate(tree, id),
      afterRehype: rehype && (() => rehype.capture(file, baseUrl, isRoot, id)),
    };
  }

  async function finish(
    file: VFile,
    scope: Record<string, unknown>,
    selection: VfileDataIntoScope | undefined,
  ): Promise<void> {
    // Composed nodes carry their source identity; root-origin nodes belong to the root.
    const trees = openTreeScope((node) => {
      const id = recordedSourceId(node);
      return id === undefined ? file : files.get(id);
    });

    let output = new VFile({ value: rootSource, cwd: file.cwd, path: file.path });
    try {
      shareSourceContext(output, file);
      if (remark) output = await remark.run(output, trees.observe);
      shareSourceContext(output, file);
      if (rehype) output = await rehype.run(output, trees.observe);
    } finally {
      trees.close();
    }

    const keys = Object.keys(output.data);
    for (const key of keys) file.data[key] = output.data[key];
    for (const message of output.messages) file.messages.push(message);
    if (selection && keys.length) {
      const fields =
        selection === true ? keys : Array.isArray(selection) ? selection : [selection];
      passVfileDataIntoScope(
        file.data,
        fields.filter((field) => keys.includes(typeof field === "string" ? field : field.name)),
        scope,
      );
    }
  }

  return { observe, finish };
}
