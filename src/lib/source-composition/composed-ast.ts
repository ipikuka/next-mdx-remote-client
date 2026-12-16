/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Root as HastRoot, RootContent as HastContent } from "hast";
import type { Root, RootContent } from "mdast";
import type {} from "mdast-util-mdx";
import { cloneMdast, composeMdast, getSourceId } from "mdast-util-compose";
import { unified, type PluggableList } from "unified";
import { VFile } from "vfile";

import { canonicalizeSpecifier } from "../module-resolution/module-specifier.js";
import { exportName } from "../module-resolution/plugins/mdx-module-ast.js";
import type { CompileOptions } from "../types.js";
import { passVfileDataIntoScope, type VfileDataIntoScope } from "../util.js";
import { registerNodeDocumentId } from "./node-document-id.js";

type SyntaxNode = Root | RootContent | HastRoot | HastContent;
type Document = {
  source: string;
  tree: Root;
  error?: Error;
  layout?: boolean;
  defaults: Map<string, string>;
};

const prefix = "[composed ast in mdx]";
const hosts = new Set([null, "article", "aside", "blockquote", "div", "main", "section"]);

function associate(tree: SyntaxNode, id: string | typeof getSourceId | undefined): void {
  if (id === undefined) return;
  const pending = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const sourceId = typeof id === "function" ? id(node) : id;
    if (sourceId !== undefined) registerNodeDocumentId(node, sourceId);
    if ("children" in node) for (const child of node.children) pending.push(child);
  }
}

function documentImports(tree: Root, baseUrl: string | URL | undefined) {
  const defaults = new Map<string, string>();
  let layout = false;
  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") continue;
    for (const statement of node.data?.estree?.body ?? []) {
      if (
        statement.type === "ExportDefaultDeclaration" ||
        (statement.type === "ExportNamedDeclaration" &&
          statement.specifiers.some(({ exported }) => exportName(exported) === "default"))
      )
        layout = true;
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
  return { defaults, layout };
}

/** Remove ESM from detached analysis snapshots, preserving opaque JSX subtrees. */
function stripEsm(tree: Root): void {
  const pending: (Root | RootContent)[] = [tree];
  const seen = new WeakSet<object>();
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (seen.has(node)) continue;
    seen.add(node);
    if (!("children" in node)) continue;
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      !hosts.has(node.name)
    )
      continue;
    const parent: { children: RootContent[] } = node;
    parent.children = parent.children.filter((child) => child.type !== "mdxjsEsm");
    for (const child of parent.children) pending.push(child);
  }
}

function assemble(root: Document, documents: Map<string, Document>): Root {
  if (root.error) throw root.error;
  const sourceDocuments = Object.fromEntries(documents);
  const sources = Object.fromEntries(
    Object.entries(sourceDocuments).map(([key, document]): [string, Root] => [
      key,
      document.tree,
    ]),
  );
  try {
    const tree = composeMdast(root.tree, {
      sources,
      resolve(node, sourceId) {
        // The utility supplies only root or registered source keys from this invocation.
        const document = sourceId === undefined ? root : sourceDocuments[sourceId];
        if (
          !document.layout &&
          node.type === "mdxJsxFlowElement" &&
          node.name &&
          node.children.length === 0
        ) {
          const key = document.defaults.get(node.name);
          if (key !== undefined) {
            const child = documents.get(key);
            if (child && !child.layout) {
              if (child.error) throw child.error;
              return key;
            }
          }
        }
        if (
          (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
          !hosts.has(node.name)
        )
          return false;
        return undefined;
      },
    });
    // Keep the public accessor synchronous without importing the utility on inactive paths.
    associate(tree, getSourceId);
    return tree;
  } catch (cause) {
    if (cause instanceof Error && cause.message.startsWith("[mdast-util-compose]")) {
      throw new Error(`${prefix} ${cause.message}`, { cause });
    }
    throw cause;
  }
}

export type Composition = ReturnType<typeof createComposition>;

export function createComposition(plugins: PluggableList) {
  const documents = new Map<string, Document>();
  let root: Document;

  function observe(
    file: VFile,
    baseUrl: string | URL | null | undefined,
    isRoot: boolean,
    sourceKey?: string,
  ): NonNullable<CompileOptions["observers"]> {
    const id = isRoot ? undefined : sourceKey;
    const document: Document = {
      source: String(file),
      tree: { type: "root", children: [] },
      defaults: new Map(),
    };
    if (isRoot) root = document;
    else if (sourceKey !== undefined) documents.set(sourceKey, document);
    return {
      beforeRemark: () => (tree) => associate(tree, id),
      afterRemark: () => (tree) => {
        try {
          document.tree = cloneMdast(tree);
          const captured = documentImports(document.tree, baseUrl ?? undefined);
          document.layout = captured.layout;
          document.defaults = captured.defaults;
          stripEsm(document.tree);
        } catch (cause) {
          const canonical =
            baseUrl && URL.canParse(baseUrl) ? new URL(baseUrl).href : undefined;
          const label = id ?? canonical ?? file.path ?? "the root document";
          document.error = new Error(
            `${prefix} Cannot capture ${JSON.stringify(label)}: ${String(cause)}`,
            { cause },
          );
        }
      },
      beforeRehype: () => (tree) => associate(tree, id),
    };
  }

  async function finish(
    file: VFile,
    scope: Record<string, unknown>,
    selection: VfileDataIntoScope | undefined,
  ): Promise<void> {
    const tree = assemble(root, documents);
    const analysis = new VFile({ value: root.source, cwd: file.cwd, path: file.path });
    const processor = unified().use(plugins);
    const output = await new Promise<VFile>((resolve, reject) => {
      processor.run(tree, analysis, (error, _tree, result) => {
        if (error) reject(error);
        // Unified supplies the final VFile on success, including callback replacements.
        else resolve(result as VFile);
      });
    });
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
