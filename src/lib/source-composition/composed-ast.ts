/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { isDeepStrictEqual } from "node:util";
import type { FunctionDeclaration, Node as EstreeNode, Program } from "estree-jsx";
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
type Use = { name: string; key: string };
type UseSites<T> = Map<string, T | undefined>;
type Document = {
  source: string;
  tree: Root;
  error?: Error;
  layout?: boolean;
  uses: Map<string, Use>;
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

function site(start: number | undefined, end: number | undefined) {
  return start !== undefined && end !== undefined ? `${start}:${end}` : undefined;
}

function addUse<T>(sites: UseSites<T>, span: string, use: T): void {
  sites.set(span, sites.has(span) ? undefined : use);
}

function documentUses(tree: Root | HastRoot, baseUrl: string | URL | undefined) {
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
  const uses: UseSites<Use> = new Map();
  function visit(node: SyntaxNode): void {
    if (!("children" in node)) return;
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      const name = node.name;
      if (node.type === "mdxJsxFlowElement" && name && node.children.length === 0) {
        const key = defaults.get(name);
        const span = site(node.position?.start.offset, node.position?.end.offset);
        if (key !== undefined && span !== undefined) addUse(uses, span, { name, key });
      }
      if (!hosts.has(name)) return;
    }
    for (const child of node.children) visit(child);
  }
  if (!layout) visit(tree);
  return { uses, layout };
}

/** Read only direct children of the generated content expression, never authored expressions. */
function loweredUses(content: FunctionDeclaration | undefined) {
  const uses: UseSites<{ name: string; node: EstreeNode }> = new Map();
  if (!content) return uses;
  const returned = content.body.body.at(-1);
  if (returned?.type !== "ReturnStatement" || !returned.argument) return uses;

  function visit(node: EstreeNode): void {
    if (
      node.type !== "CallExpression" ||
      node.callee.type !== "Identifier" ||
      !["_jsx", "_jsxs", "_jsxDEV"].includes(node.callee.name)
    )
      return;

    const [tag, props] = node.arguments;
    if (props?.type !== "ObjectExpression") return;
    const children = props.properties.findLast(
      (property) =>
        property.type === "Property" &&
        !property.computed &&
        ((property.key.type === "Identifier" && property.key.name === "children") ||
          (property.key.type === "Literal" && property.key.value === "children")),
    );
    if (tag?.type === "Identifier") add(node, tag.name);
    if (
      children?.type === "Property" &&
      ((tag?.type === "Identifier" && tag.name === "_Fragment") ||
        (tag?.type === "Literal" && typeof tag.value === "string" && hosts.has(tag.value)) ||
        (tag?.type === "MemberExpression" &&
          tag.object.type === "Identifier" &&
          tag.object.name === "_components" &&
          tag.property.type === "Identifier"))
    ) {
      const value = children.value;
      if (value.type === "ArrayExpression") {
        for (const child of value.elements) if (child) visit(child);
      } else visit(value);
    }
  }

  function add(node: EstreeNode, name: string) {
    const span = site(node.range?.[0], node.range?.[1]);
    if (span !== undefined) addUse(uses, span, { name, node });
  }

  visit(returned.argument);
  return uses;
}

function renderFunction(tree: Program) {
  const functions = tree.body.filter(
    (node): node is FunctionDeclaration =>
      node.type === "FunctionDeclaration" && node.id.name === "_createMdxContent",
  );
  return functions.length === 1 ? functions[0] : undefined;
}

function renderPrelude(content: FunctionDeclaration | undefined) {
  return content && [content.params, content.body.body.slice(0, -1)];
}

function defaultComponent(tree: Program) {
  const returned = tree.body.find((node) => node.type === "ReturnStatement");
  if (returned?.argument?.type !== "ObjectExpression") return;
  for (const property of returned.argument.properties) {
    if (
      property.type === "Property" &&
      property.key.type === "Identifier" &&
      property.key.name === "default" &&
      property.value.type === "Identifier"
    ) {
      const name = property.value.name;
      return tree.body.find(
        (node) => node.type === "FunctionDeclaration" && node.id.name === name,
      );
    }
  }
  return;
}

function filterReordered(uses: Map<string, Use>, ordered: Map<string, unknown>): void {
  const actual = [...ordered.keys()].filter((span) => uses.has(span));
  for (const [index, span] of [...uses.keys()].entries()) {
    if (actual[index] !== span) uses.delete(span);
  }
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
        const span = site(node.position?.start.offset, node.position?.end.offset);
        const use = span === undefined ? undefined : document.uses.get(span);
        const child =
          use && node.type === "mdxJsxFlowElement" ? documents.get(use.key) : undefined;
        if (use && child && !child.layout) {
          if (child.error) throw child.error;
          return use.key;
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
      uses: new Map(),
    };
    if (isRoot) root = document;
    else if (sourceKey !== undefined) documents.set(sourceKey, document);
    let candidates: UseSites<Use>;
    let hast: UseSites<Use>;
    let lowered: ReturnType<typeof loweredUses>;
    let prelude: ReturnType<typeof renderPrelude>;
    let component: ReturnType<typeof defaultComponent>;
    const bindings = new Map<string, string>();
    return {
      beforeRemark: () => (tree) => associate(tree, id),
      afterRemark: () => (tree) => {
        try {
          document.tree = cloneMdast(tree);
          const captured = documentUses(tree, baseUrl ?? undefined);
          document.layout = captured.layout;
          candidates = captured.uses;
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
      afterRehype: () => (tree) => {
        const observed = documentUses(tree, baseUrl ?? undefined);
        hast = observed.uses;
        document.layout ||= observed.layout;
      },
      beforeRecma: () => (tree) => {
        component = structuredClone(defaultComponent(tree));
        if (!candidates?.size) return;
        const content = renderFunction(tree);
        lowered = loweredUses(content);
        prelude = structuredClone(renderPrelude(content));
      },
      afterRecma: () => (tree) => {
        if (!isDeepStrictEqual(component, defaultComponent(tree))) {
          document.layout = true;
          return;
        }
        if (!candidates?.size) return;
        const content = renderFunction(tree);
        const final = loweredUses(content);
        if (!isDeepStrictEqual(prelude, renderPrelude(content))) return;
        for (const [span, use] of candidates) {
          if (!use) continue;
          const html = hast.get(span);
          const before = lowered.get(span);
          const after = final.get(span);
          if (
            html?.key === use.key &&
            html.name === use.name &&
            before?.name === use.name &&
            after?.name === use.name &&
            before.node === after.node &&
            bindings.get(use.name) === use.key
          )
            document.uses.set(span, use);
        }
        filterReordered(document.uses, hast);
        filterReordered(document.uses, final);
      },
      defaultBinding: (name, key) => {
        bindings.set(name, key);
      },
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
