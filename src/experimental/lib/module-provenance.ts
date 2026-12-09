/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type {
  AwaitExpression,
  Expression,
  Literal,
  Node,
  Program,
  SourceLocation,
  VariableDeclarator,
} from "estree-jsx";
import type { Root } from "hast";

export const specifierHelper = "_resolveDynamicMdxSpecifier";
export const metaUrl = "_importMetaUrl";

export function unsupported(reason: string): never {
  throw new Error(`[experimental modules] Unsupported MDX compiler shape: ${reason}`);
}

const metadata = new Set([
  "loc",
  "range",
  "position",
  "comments",
  "leadingComments",
  "trailingComments",
  "tokens",
  "raw",
]);

// Walk through HAST data.estree as well as ordinary ESTree children. Visiting
// children first lets a nested dynamic import be replaced before its parent.
export function visit(
  value: unknown,
  visitor: (node: Node, replace: (node: Node) => void) => void,
) {
  function walk(parent: object, key: string | number, child: unknown) {
    if (!child || typeof child !== "object") return;
    if (Array.isArray(child)) {
      (child as unknown[]).forEach((item, index) => walk(child, index, item));
      return;
    }

    for (const [name, item] of Object.entries(child as Record<string, unknown>)) {
      if (name === "data") {
        if (item && typeof item === "object" && "estree" in item)
          walk(item, "estree", item.estree);
      } else if (!metadata.has(name)) {
        walk(child, name, item);
      }
    }
    if ("type" in child && typeof child.type === "string") {
      visitor(child as Node, (replacement) => {
        if (!Reflect.set(parent, key, replacement))
          unsupported("a plugin made an AST slot immutable");
      });
    }
  }

  walk({ value }, "value", value);
}

export function positionless(node: Node): boolean {
  return (
    node.loc == null &&
    node.range == null &&
    !("start" in node) &&
    !("end" in node) &&
    !("position" in node)
  );
}

type StaticSource = { value: Literal["value"]; remaining: number };

export function captureProvenance(tree: Root) {
  const statics = new Map<Literal, StaticSource>();
  const layouts = new Map<SourceLocation, StaticSource>();
  const dynamics = new WeakSet<Node>();
  const identifiers = new Set<string>();

  visit(tree, (node) => {
    if (node.type === "Identifier") identifiers.add(node.name);
    if (node.type === "ImportExpression") dynamics.add(node);
    if (
      (node.type === "ImportDeclaration" ||
        node.type === "ExportAllDeclaration" ||
        node.type === "ExportNamedDeclaration") &&
      node.source
    ) {
      const layout =
        node.type === "ExportNamedDeclaration" &&
        node.specifiers.some(
          ({ exported }) => exported.type === "Identifier" && exported.name === "default",
        );
      const entry = {
        value: node.source.value,
        remaining: layout && node.specifiers.length > 1 ? 2 : 1,
      };
      if (statics.has(node.source)) unsupported("shared static source node");
      statics.set(node.source, entry);
      // MDX copies the layout re-export's literal, retaining its loc object.
      if (layout && node.source.loc) {
        if (layouts.has(node.source.loc)) unsupported("ambiguous layout source location");
        layouts.set(node.source.loc, entry);
      }
    }
  });

  return { statics, layouts, dynamics, identifiers };
}

export type Provenance = ReturnType<typeof captureProvenance>;

export type AwaitSlot = {
  statement: Program["body"][number];
  owner: Program["body"][number] | VariableDeclarator;
  replace: (expression: Expression) => void;
};

export function topLevelAwaits(tree: Program) {
  const slots = new Map<AwaitExpression, AwaitSlot>();

  for (const statement of tree.body) {
    if (
      statement.type === "ExpressionStatement" &&
      statement.expression.type === "AwaitExpression"
    ) {
      slots.set(statement.expression, {
        statement,
        owner: statement,
        replace: (expression) => {
          statement.expression = expression;
        },
      });
    }
    if (statement.type === "VariableDeclaration") {
      for (const declarator of statement.declarations) {
        if (declarator.init?.type === "AwaitExpression") {
          slots.set(declarator.init, {
            statement,
            owner: declarator,
            replace: (expression) => {
              declarator.init = expression;
            },
          });
        }
      }
    }
  }
  return slots;
}
