/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Literal, Node, SourceLocation } from "estree-jsx";
import type { Root } from "hast";
import type { Transformer } from "unified";

import type { ModuleCompilation } from "../compile.js";
import { unsupported, visit } from "./module-ast.js";

type StaticSource = { value: Literal["value"]; remaining: number };

function captureProvenance(tree: Root) {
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

export function rehypeModuleProvenance(
  state: Pick<ModuleCompilation, "provenance">,
): Transformer<Root> {
  return (tree) => {
    state.provenance = captureProvenance(tree);
  };
}
