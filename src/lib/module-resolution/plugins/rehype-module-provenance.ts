/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Literal, Node, SourceLocation } from "estree-jsx";
import type { Root } from "hast-util-compose";
import type { Transformer } from "unified-ast-transform";

import type { ModuleCompilation } from "../compile-with-module-resolution.js";
import { exportName, unsupported, visit } from "./mdx-module-ast.js";

type StaticSource = { value: Literal["value"]; remaining: number; bindings?: string[] };

function captureProvenance(tree: Root) {
  const statics = new Map<Literal, StaticSource>();
  const layouts = new Map<SourceLocation, { entry: StaticSource; binding: string }>();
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
      let bindings: string[] | undefined;
      let layout: string | undefined;
      if (node.type === "ImportDeclaration") {
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") continue;
          (bindings ??= []).push(
            specifier.type === "ImportDefaultSpecifier"
              ? "default"
              : exportName(specifier.imported),
          );
        }
      } else if (node.type === "ExportNamedDeclaration") {
        for (const { local, exported } of node.specifiers) {
          const binding = exportName(local);
          if (exported.type === "Identifier" && exported.name === "default") layout = binding;
          else (bindings ??= []).push(binding);
        }
      }
      const entry = {
        value: node.source.value,
        remaining: layout !== undefined && bindings ? 2 : 1,
        bindings,
      };
      if (statics.has(node.source)) unsupported("shared static source node");
      statics.set(node.source, entry);
      // MDX copies the layout re-export's literal, retaining its loc object.
      if (layout !== undefined && node.source.loc) {
        if (layouts.has(node.source.loc)) unsupported("ambiguous layout source location");
        layouts.set(node.source.loc, { entry, binding: layout });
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
