/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type {
  AwaitExpression,
  Expression,
  Identifier,
  Literal,
  Node,
  Program,
  VariableDeclarator,
} from "estree-jsx";

// MDX adds a number to a generated name that the document already uses.
export const specifierHelper = /^_resolveDynamicMdxSpecifier\d*$/;
export const metaUrl = /^_importMetaUrl\d*$/;

export function exportName(name: Identifier | Literal): string {
  return name.type === "Identifier" ? name.name : String(name.value);
}

export function unsupported(reason: string): never {
  throw new Error(`[module resolution in mdx] Unsupported MDX compiler shape: ${reason}`);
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

    for (const name of Object.keys(child)) {
      const item = (child as Record<string, unknown>)[name];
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
