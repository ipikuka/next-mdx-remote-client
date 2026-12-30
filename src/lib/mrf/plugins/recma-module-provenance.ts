/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { CompileOptions } from "@mdx-js/mdx";
import type {
  AwaitExpression,
  Identifier,
  ImportExpression,
  Literal,
  NewExpression,
  Program,
} from "estree-jsx";
import type { Transformer } from "unified-ast-transform";

import type { ModuleCompilation } from "../compile-with-mrf.js";
import {
  metaUrl,
  positionless,
  specifierHelper,
  topLevelAwaits,
  unsupported,
  visit,
  type AwaitSlot,
} from "./mdx-module-ast.js";
import type { Provenance } from "./rehype-module-provenance.js";

export function loweredSpecifier(node: ImportExpression) {
  const call = node.source;
  if (
    call.type !== "CallExpression" ||
    call.callee.type !== "Identifier" ||
    !specifierHelper.test(call.callee.name) ||
    call.arguments.length !== 1 ||
    call.arguments[0].type === "SpreadElement" ||
    call.optional ||
    !positionless(call) ||
    node.options != null ||
    ("attributes" in node && node.attributes != null)
  ) {
    unsupported("expected MDX's lowered import expression");
  }

  return { call, source: call.arguments[0], callee: call.callee };
}

type StaticImportProof = {
  awaitNode: AwaitExpression;
  slot: AwaitSlot;
  key: string;
  bindings?: readonly string[];
};

type ImportProof = ReturnType<typeof loweredSpecifier> & { staticImport?: StaticImportProof };

function isClassicImport(owner: AwaitSlot["owner"], source: Literal, options: CompileOptions) {
  if (
    options.jsxRuntime !== "classic" ||
    options.pragma === "" ||
    source.value !== (options.pragmaImportSource || "react") ||
    !positionless(source) ||
    owner.type !== "VariableDeclarator" ||
    owner.id.type !== "ObjectPattern" ||
    owner.id.properties.length !== 1
  )
    return false;

  const [property] = owner.id.properties;
  return (
    property.type === "Property" &&
    !property.computed &&
    property.key.type === "Identifier" &&
    property.key.name === "default" &&
    property.value.type === "Identifier" &&
    property.value.name === (options.pragma ?? "React.createElement").split(".")[0]
  );
}

// MDX writes "globalThis.Error" when the document declares "Error".
function isGlobalError(callee: NewExpression["callee"]) {
  const name =
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.object.name === "globalThis"
      ? callee.property
      : callee;

  return name.type === "Identifier" && name.name === "Error";
}

function observeLowering(tree: Program, provenance: Provenance, options: CompileOptions) {
  const slots = topLevelAwaits(tree);
  const generated = new Map<ImportExpression, StaticImportProof>();
  let classicSeen = false;

  for (const [awaitNode, slot] of slots) {
    const imported = awaitNode.argument;
    if (imported.type !== "ImportExpression" || provenance.dynamics.has(imported)) continue;

    const { source } = loweredSpecifier(imported);
    if (
      !positionless(awaitNode) ||
      source.type !== "Literal" ||
      typeof source.value !== "string"
    ) {
      unsupported("cannot prove a compiler-generated static await");
    }

    const direct = provenance.statics.get(source);
    const layout = !direct && source.loc ? provenance.layouts.get(source.loc) : undefined;
    const entry = direct ?? layout?.entry;
    if (entry && entry.value === source.value && entry.remaining > 0) {
      entry.remaining--;
    } else if (
      !entry &&
      !classicSeen &&
      positionless(imported) &&
      isClassicImport(slot.owner, source, options)
    ) {
      classicSeen = true;
    } else {
      unsupported("cannot match a static await to its source declaration");
    }

    if (generated.has(imported)) unsupported("shared lowered import node");
    generated.set(imported, {
      awaitNode,
      slot,
      key: source.value,
      bindings: layout ? [layout.binding] : direct?.bindings,
    });
  }

  if ([...provenance.statics.values()].some(({ remaining }) => remaining !== 0)) {
    unsupported("a source declaration is missing its lowered static await");
  }

  const imports = new Map<ImportExpression, ImportProof>();
  const identifiers: Identifier[] = [];
  visit(tree, (node) => {
    if (node.type === "ImportDeclaration")
      unsupported("raw import survived MDX function-body lowering");
    if (node.type === "Identifier") identifiers.push(node);
    if (node.type !== "ImportExpression") return;
    const staticImport = generated.get(node);
    if (imports.has(node) || (!staticImport && !provenance.dynamics.has(node))) {
      unsupported("unrecognized lowered import");
    }

    imports.set(node, { ...loweredSpecifier(node), staticImport });
  });

  if (!imports.size) return;
  const [{ callee }] = imports.values();
  const helpers = tree.body.filter(
    (node) =>
      node.type === "FunctionDeclaration" && node.id.name === callee.name && positionless(node),
  );
  if (helpers.length !== 1 || provenance.identifiers.has(callee.name)) {
    unsupported("ambiguous MDX specifier helper");
  }

  const [helper] = helpers;

  // MDX emits this adjacent declaration and guard for import.meta.url or when
  // it needs a runtime base URL. Track their actual identities before recma.
  let metaUrlName = "";
  const index = tree.body.findIndex((node) => {
    if (
      node.type !== "VariableDeclaration" ||
      node.kind !== "const" ||
      node.declarations.length !== 1 ||
      !positionless(node)
    )
      return false;
    const [{ id, init }] = node.declarations;
    if (id.type !== "Identifier" || !metaUrl.test(id.name)) return false;
    metaUrlName = id.name;
    return (
      init?.type === "MemberExpression" &&
      !init.computed &&
      init.property.type === "Identifier" &&
      init.property.name === "baseUrl" &&
      init.object.type === "MemberExpression" &&
      init.object.computed &&
      init.object.object.type === "Identifier" &&
      init.object.object.name === "arguments" &&
      init.object.property.type === "Literal" &&
      init.object.property.value === 0
    );
  });
  const basePair = index === -1 ? [] : tree.body.slice(index, index + 2);
  if (index !== -1) {
    const guard = basePair[1];
    if (
      provenance.identifiers.has(metaUrlName) ||
      guard?.type !== "IfStatement" ||
      !positionless(guard) ||
      guard.alternate != null ||
      guard.test.type !== "UnaryExpression" ||
      guard.test.operator !== "!" ||
      guard.test.argument.type !== "Identifier" ||
      guard.test.argument.name !== metaUrlName ||
      guard.consequent.type !== "ThrowStatement" ||
      guard.consequent.argument.type !== "NewExpression" ||
      !isGlobalError(guard.consequent.argument.callee) ||
      guard.consequent.argument.arguments.length !== 1 ||
      guard.consequent.argument.arguments[0].type !== "Literal" ||
      guard.consequent.argument.arguments[0].value !==
        "Unexpected missing `options.baseUrl` needed to support `export … from`, `import`, or `import.meta.url` when generating `function-body`"
    ) {
      unsupported("ambiguous MDX baseUrl guard");
    }
  }

  return {
    imports,
    helper,
    helperName: callee.name,
    basePair,
    metaUrlName,
    metaReferences: new Set(identifiers.filter(({ name }) => name === metaUrlName)),
    owned: [helper, ...basePair].map((node) => ({ node, snapshot: structuredClone(node) })),
  };
}

export type LoweringProof = NonNullable<ReturnType<typeof observeLowering>>;

export function recmaModuleProvenance(
  state: Pick<ModuleCompilation, "provenance" | "proof">,
  options: CompileOptions,
): Transformer<Program> {
  return (tree) => {
    if (!state.provenance) unsupported("missing pre-lowering module provenance");
    state.proof = observeLowering(tree, state.provenance, options);
  };
}
