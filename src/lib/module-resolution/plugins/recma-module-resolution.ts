/// <reference types="node" />

/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { isDeepStrictEqual } from "node:util";
import type {
  AssignmentProperty,
  AwaitExpression,
  CallExpression,
  Expression,
  Identifier,
  ImportDeclaration,
  ImportExpression,
  Literal,
  MemberExpression,
  Node,
  Program,
  VariableDeclarator,
} from "estree-jsx";
import type { Transformer } from "unified";

import type { ModuleCompilation } from "../compile-with-module-resolution.js";
import { resolveStaticSpecifier } from "../module-specifier.js";
import {
  exportName,
  metaUrl,
  specifierHelper,
  topLevelAwaits,
  unsupported,
  visit,
} from "./mdx-module-ast.js";
import { loweredSpecifier } from "./recma-module-provenance.js";

function identifier(name: string): Identifier {
  return { type: "Identifier", name };
}

function literal(value: string | number): Literal {
  return { type: "Literal", value };
}

function isDirective(node: Node): boolean {
  return (
    node.type === "ExpressionStatement" &&
    node.expression.type === "Literal" &&
    typeof node.expression.value === "string"
  );
}

function runtimeOption(name: "moduleResolution" | "missingModuleRegistry"): MemberExpression {
  return {
    type: "MemberExpression",
    object: {
      type: "MemberExpression",
      object: identifier("arguments"),
      property: literal(0),
      computed: true,
      optional: false,
    },
    property: identifier(name),
    computed: false,
    optional: false,
  };
}

function resolutionCall(
  binding: string,
  method: "resolveStatic" | "resolveDynamic" | "importNative",
  args: CallExpression["arguments"],
): CallExpression {
  return {
    type: "CallExpression",
    callee: {
      type: "MemberExpression",
      object: identifier(binding),
      property: identifier(method),
      computed: false,
      optional: false,
    },
    arguments: args,
    optional: false,
  };
}

function staticResolution(
  binding: string,
  args: [Literal, ...CallExpression["arguments"]],
  nativeFallback: boolean,
): Expression {
  const lookup = resolutionCall(binding, "resolveStatic", args);
  if (!nativeFallback) return lookup;
  return {
    type: "LogicalExpression",
    operator: "??",
    left: lookup,
    right: {
      type: "AwaitExpression",
      argument: resolutionCall(binding, "importNative", [{ ...args[0] }]),
    },
  };
}

function lowerLateImport(
  node: ImportDeclaration,
  binding: string,
  key: string,
  nativeFallback: boolean,
): Program["body"][number] {
  const { loc, range } = node;
  const args: [Literal, ...CallExpression["arguments"]] = [
    { ...literal(key), loc: node.source.loc, range: node.source.range },
  ];
  const lookup = staticResolution(binding, args, nativeFallback);
  if (!node.specifiers.length)
    return { type: "ExpressionStatement", expression: lookup, loc, range };

  const declarations: VariableDeclarator[] = [];
  const properties: (AssignmentProperty & { key: Identifier | Literal })[] = [];
  let namespace: Identifier | undefined;
  for (const specifier of node.specifiers) {
    const { local } = specifier;
    if (specifier.type === "ImportNamespaceSpecifier") {
      if (namespace) unsupported("multiple namespace bindings in a late import");
      namespace = local;
      declarations.push({ type: "VariableDeclarator", id: local, init: lookup });
      continue;
    }
    const key =
      specifier.type === "ImportSpecifier" ? specifier.imported : identifier("default");
    properties.push({
      type: "Property",
      kind: "init",
      key,
      value: local,
      computed: false,
      method: false,
      shorthand: key.type === "Identifier" && key.name === local.name,
    });
  }
  if (properties.length) {
    args.push({
      type: "ArrayExpression",
      elements: properties.map(({ key }) => literal(exportName(key))),
    });
    declarations.push({
      type: "VariableDeclarator",
      id: { type: "ObjectPattern", properties },
      init: namespace ? identifier(namespace.name) : lookup,
    });
  }
  return { type: "VariableDeclaration", kind: "const", declarations, loc, range };
}

type ResolutionState = Pick<
  ModuleCompilation,
  "proof" | "staticDependencies" | "nativeFallback" | "defaultBinding"
>;

function resolveModules(
  tree: Program,
  { proof, staticDependencies, nativeFallback = false, defaultBinding }: ResolutionState,
  baseUrl: string | undefined,
) {
  const slots = proof && topLevelAwaits(tree);
  const seenImports = proof && new Set<ImportExpression>();
  const seenAwaits = proof && new Set<AwaitExpression>();
  const edits: ((binding: string) => void)[] = [];
  let needsRuntimeBase = false;

  let lateImports: Set<ImportDeclaration> | undefined;
  for (const node of tree.body) {
    if (node.type === "ReturnStatement") break;
    if (node.type === "ImportDeclaration") (lateImports ??= new Set()).add(node);
  }
  if (lateImports) {
    // Plugins can prepend ESM declarations. Retain MDX's directive prologue
    // when those declarations become executable statements.
    const firstStatement = tree.body.findIndex(
      (node) => node.type !== "ImportDeclaration" && !isDirective(node),
    );
    const head = tree.body.slice(0, firstStatement < 0 ? undefined : firstStatement);
    if (head.some((node) => node.type === "ImportDeclaration")) {
      tree.body = [
        ...head.filter(isDirective),
        ...head.filter((node) => node.type === "ImportDeclaration"),
        ...tree.body.slice(head.length),
      ];
    }
  }

  const names = proof || lateImports ? new Set<string>() : undefined;
  visit(tree, (node, replace) => {
    if (names && (node.type === "Identifier" || node.type === "JSXIdentifier")) {
      names.add(node.name);
    }
    if (node.type === "ImportDeclaration") {
      if (!lateImports?.delete(node)) {
        unsupported(
          "late imports must be unique top-level declarations before the function-body return",
        );
      }
      if (
        typeof node.source.value !== "string" ||
        node.attributes?.length ||
        ("assertions" in node && node.assertions != null) ||
        ("phase" in node && node.phase != null) ||
        ("importKind" in node && node.importKind != null && node.importKind !== "value")
      ) {
        unsupported("expected a late value import with a string specifier and no attributes");
      }
      const key = resolveStaticSpecifier(node.source.value, baseUrl, node.source);
      edits.push((binding) => {
        replace(lowerLateImport(node, binding, key, nativeFallback));
        staticDependencies.add(key);
      });
      return;
    }
    if (
      node.type === "ExportDefaultDeclaration" ||
      node.type === "ExportNamedDeclaration" ||
      node.type === "ExportAllDeclaration"
    ) {
      unsupported("a recma plugin introduced a raw module declaration");
    }
    if (node.type === "AwaitExpression") seenAwaits?.add(node);
    if (node.type !== "ImportExpression") return;

    const evidence = proof?.imports.get(node);
    if (!evidence || seenImports?.has(node)) unsupported("unproven import after recma plugins");
    seenImports?.add(node);
    const { call, source, callee } = loweredSpecifier(node);
    if (call !== evidence.call || source !== evidence.source || callee !== evidence.callee) {
      unsupported("recma plugin replaced the lowered import source");
    }
    const original = evidence.staticImport;
    const { loc, range } = node;
    if (!original) {
      if (baseUrl === undefined) needsRuntimeBase = true;
      edits.push((binding) => {
        replace({
          ...resolutionCall(binding, "resolveDynamic", [
            // Read the argument after replacing nested imports.
            call.arguments[0],
            baseUrl === undefined ? identifier(metaUrl) : literal(baseUrl),
          ]),
          loc,
          range,
        });
      });
      return;
    }

    const slot = slots?.get(original.awaitNode);
    if (
      !slot ||
      slot.owner !== original.slot.owner ||
      slot.statement !== original.slot.statement ||
      original.awaitNode.argument !== node ||
      source.type !== "Literal" ||
      source.value !== original.key
    ) {
      unsupported("recma plugin changed a compiler-generated static await");
    }

    const key = resolveStaticSpecifier(original.key, baseUrl, source);
    if (
      defaultBinding &&
      original.bindings?.includes("default") &&
      slot.owner.type === "VariableDeclarator"
    ) {
      // MDX may destructure the default directly or from the namespace in the same declaration.
      let pattern = slot.owner.id;
      if (pattern.type === "Identifier" && slot.statement.type === "VariableDeclaration") {
        const namespace = pattern.name;
        const index = slot.statement.declarations.indexOf(slot.owner);
        const next = slot.statement.declarations[index + 1];
        if (next?.init?.type === "Identifier" && next.init.name === namespace)
          pattern = next.id;
      }
      for (const property of pattern.type === "ObjectPattern" ? pattern.properties : []) {
        if (
          property.type === "Property" &&
          !property.computed &&
          ((property.key.type === "Identifier" && property.key.name === "default") ||
            (property.key.type === "Literal" && property.key.value === "default")) &&
          property.value.type === "Identifier"
        ) {
          defaultBinding(property.value.name, key);
        }
      }
    }
    edits.push((binding) => {
      const args: [Literal, ...CallExpression["arguments"]] = [
        { ...literal(key), loc: source.loc, range: source.range },
      ];
      if (original.bindings) {
        args.push({ type: "ArrayExpression", elements: original.bindings.map(literal) });
      }
      slot.replace({ ...staticResolution(binding, args, nativeFallback), loc, range });
      staticDependencies.add(key);
    });
  });

  if (!proof && !edits.length) return;

  for (const [node, { staticImport }] of proof?.imports ?? []) {
    // A plugin may eliminate an entire import (for example, an asset replaced
    // with a literal URL). A surviving generated await must still be proven.
    if (!seenImports?.has(node) && staticImport && seenAwaits?.has(staticImport.awaitNode)) {
      unsupported("recma plugin left a partially replaced static import");
    }
  }
  for (const { node, snapshot } of proof?.owned ?? []) {
    if (!tree.body.includes(node) || !isDeepStrictEqual(node, snapshot)) {
      unsupported("recma plugin changed an MDX-owned helper");
    }
  }
  let binding = "_nmrcModules";
  for (let suffix = 1; names?.has(binding); suffix++) binding = `_nmrcModules${suffix}`;
  const discard = new Set<Node>();
  if (proof) discard.add(proof.helper);
  if (needsRuntimeBase && !proof?.basePair.length)
    unsupported("missing MDX runtime baseUrl binding");
  if (proof?.basePair.length) {
    const remaining = tree.body.filter(
      (node) => node !== proof.helper && !proof.basePair.includes(node),
    );
    let usesMetaUrl = false;
    visit({ body: remaining }, (node) => {
      if (node.type === "Identifier" && node.name === metaUrl) {
        if (!proof.metaReferences.has(node))
          unsupported("unexpected reference to MDX's import.meta.url binding");
        usesMetaUrl = true;
      }
    });
    // Dynamic resolution needs the base value, but only authored import.meta.url
    // still needs MDX's eager missing-base check.
    if (!usesMetaUrl) {
      if (!needsRuntimeBase) discard.add(proof.basePair[0]);
      discard.add(proof.basePair[1]);
    }
  }
  for (const edit of edits) edit(binding);
  if (discard.size) tree.body = tree.body.filter((node) => !discard.has(node));
  visit(tree, (node) => {
    if (node.type === "ImportExpression" || node.type === "ImportDeclaration")
      unsupported("a native import survived transformation");
    if (proof && node.type === "Identifier" && node.name === specifierHelper) {
      unsupported("unexpected reference to MDX's specifier helper");
    }
  });
  if (!edits.length) return;

  // Retain the directive prologue even if a user plugin inserted directives.
  let index = 0;
  for (const statement of tree.body) {
    if (!isDirective(statement)) break;
    index++;
  }
  tree.body.splice(index, 0, {
    type: "VariableDeclaration",
    kind: "const",
    declarations: [
      {
        type: "VariableDeclarator",
        id: identifier(binding),
        init: {
          type: "LogicalExpression",
          operator: "??",
          left: runtimeOption("moduleResolution"),
          // Delay the missing-registry error until an import is actually executed.
          right: runtimeOption("missingModuleRegistry"),
        },
      },
    ],
  });
}

export function recmaModuleResolution(
  state: ResolutionState,
  baseUrl: string | undefined,
): Transformer<Program> {
  return (tree) => {
    resolveModules(tree, state, baseUrl);
  };
}
