/// <reference types="node" />

/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { isDeepStrictEqual } from "node:util";
import type { CompileOptions } from "@mdx-js/mdx";
import type {
  AssignmentProperty,
  AwaitExpression,
  CallExpression,
  Identifier,
  ImportDeclaration,
  ImportExpression,
  Literal,
  Node,
  Program,
  VariableDeclarator,
} from "estree-jsx";
import type { Root } from "hast";
import type { Plugin } from "unified";

import {
  captureProvenance,
  metaUrl,
  positionless,
  specifierHelper,
  topLevelAwaits,
  unsupported,
  visit,
  type AwaitSlot,
  type Provenance,
} from "./module-provenance.js";
import { resolveStaticSpecifier } from "./module-specifier.js";

const identifier = (name: string): Identifier => ({ type: "Identifier", name });
const literal = (value: string | number | null): Literal => ({ type: "Literal", value });

function isDirective(node: Node): boolean {
  return (
    node.type === "ExpressionStatement" &&
    node.expression.type === "Literal" &&
    typeof node.expression.value === "string"
  );
}

function resolutionCall(
  binding: string,
  method: "resolveStatic" | "resolveDynamic",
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

function lowerLateImport(
  node: ImportDeclaration,
  lookup: CallExpression,
): Program["body"][number] {
  const { loc, range } = node;
  if (!node.specifiers.length)
    return { type: "ExpressionStatement", expression: lookup, loc, range };

  const declarations: VariableDeclarator[] = [];
  const properties: AssignmentProperty[] = [];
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
    declarations.push({
      type: "VariableDeclarator",
      id: { type: "ObjectPattern", properties },
      init: namespace ? identifier(namespace.name) : lookup,
    });
  }
  return { type: "VariableDeclaration", kind: "const", declarations, loc, range };
}

function loweredSpecifier(node: ImportExpression) {
  const call = node.source;
  if (
    call.type !== "CallExpression" ||
    call.callee.type !== "Identifier" ||
    call.callee.name !== specifierHelper ||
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

type ImportProof = ReturnType<typeof loweredSpecifier> & {
  staticImport?: {
    awaitNode: AwaitExpression;
    slot: AwaitSlot;
    key: string;
  };
};

function isClassicImport(
  owner: NonNullable<ImportProof["staticImport"]>["slot"]["owner"],
  source: Literal,
  options: CompileOptions,
) {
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

function observeLowering(tree: Program, provenance: Provenance, options: CompileOptions) {
  const slots = topLevelAwaits(tree);
  const generated = new Map<ImportExpression, NonNullable<ImportProof["staticImport"]>>();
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
    const entry =
      provenance.statics.get(source) ??
      (source.loc ? provenance.layouts.get(source.loc) : undefined);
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
    generated.set(imported, { awaitNode, slot, key: source.value });
  }

  if ([...provenance.statics.values()].some(({ remaining }) => remaining !== 0)) {
    unsupported("a source declaration is missing its lowered static await");
  }

  const imports = new Map<ImportExpression, ImportProof>();
  const metaReferences = new Set<Node>();
  visit(tree, (node) => {
    if (node.type === "ImportDeclaration")
      unsupported("raw import survived MDX function-body lowering");
    if (node.type === "Identifier" && node.name === metaUrl) metaReferences.add(node);
    if (node.type !== "ImportExpression") return;
    const staticImport = generated.get(node);
    if (imports.has(node) || (!staticImport && !provenance.dynamics.has(node))) {
      unsupported("unrecognized lowered import");
    }
    imports.set(node, { ...loweredSpecifier(node), staticImport });
  });

  if (!imports.size) return;
  const helpers = tree.body.filter(
    (node) =>
      node.type === "FunctionDeclaration" &&
      node.id.name === specifierHelper &&
      positionless(node),
  );
  if (helpers.length !== 1 || provenance.identifiers.has(specifierHelper)) {
    unsupported("ambiguous MDX specifier helper");
  }
  const [helper] = helpers;

  // MDX emits this adjacent declaration and guard for import.meta.url or when
  // it needs a runtime base URL. Track their actual identities before recma.
  const index = tree.body.findIndex((node) => {
    if (
      node.type !== "VariableDeclaration" ||
      node.kind !== "const" ||
      node.declarations.length !== 1 ||
      !positionless(node)
    )
      return false;
    const [{ id, init }] = node.declarations;
    return (
      id.type === "Identifier" &&
      id.name === metaUrl &&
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
      provenance.identifiers.has(metaUrl) ||
      guard?.type !== "IfStatement" ||
      !positionless(guard) ||
      guard.alternate != null ||
      guard.test.type !== "UnaryExpression" ||
      guard.test.operator !== "!" ||
      guard.test.argument.type !== "Identifier" ||
      guard.test.argument.name !== metaUrl ||
      guard.consequent.type !== "ThrowStatement" ||
      guard.consequent.argument.type !== "NewExpression" ||
      guard.consequent.argument.callee.type !== "Identifier" ||
      guard.consequent.argument.callee.name !== "Error" ||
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
    basePair,
    metaReferences,
    owned: [helper, ...basePair].map((node) => ({ node, snapshot: structuredClone(node) })),
  };
}

function transform(
  tree: Program,
  proof: ReturnType<typeof observeLowering>,
  baseUrl: string | undefined,
  staticDependencies: Set<string>,
) {
  const names = new Set<string>();
  const slots = topLevelAwaits(tree);
  const seenImports = new Set<ImportExpression>();
  const seenAwaits = new Set<AwaitExpression>();
  const edits: ((binding: string) => void)[] = [];
  let needsRuntimeBase = false;

  const lateImports = new Set<ImportDeclaration>();
  for (const node of tree.body) {
    if (node.type === "ReturnStatement") break;
    if (node.type === "ImportDeclaration") lateImports.add(node);
  }
  if (lateImports.size) {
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

  visit(tree, (node, replace) => {
    if (node.type === "Identifier" || node.type === "JSXIdentifier") names.add(node.name);
    if (node.type === "ImportDeclaration") {
      if (!lateImports.delete(node)) {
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
        const lookup = resolutionCall(binding, "resolveStatic", [
          { ...literal(key), loc: node.source.loc, range: node.source.range },
        ]);
        replace(lowerLateImport(node, lookup));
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
    if (node.type === "AwaitExpression") seenAwaits.add(node);
    if (node.type !== "ImportExpression") return;

    const evidence = proof?.imports.get(node);
    if (!evidence || seenImports.has(node)) unsupported("unproven import after recma plugins");
    seenImports.add(node);
    const { call, source, callee } = loweredSpecifier(node);
    if (call !== evidence.call || source !== evidence.source || callee !== evidence.callee) {
      unsupported("recma plugin replaced the lowered import source");
    }
    const original = evidence.staticImport;
    const slot = original && slots.get(original.awaitNode);
    if (
      original &&
      (!slot ||
        slot.owner !== original.slot.owner ||
        slot.statement !== original.slot.statement ||
        original.awaitNode.argument !== node ||
        source.type !== "Literal" ||
        source.value !== original.key)
    ) {
      unsupported("recma plugin changed a compiler-generated static await");
    }

    const key = original && resolveStaticSpecifier(original.key, baseUrl, source);
    if (key === undefined && baseUrl === undefined) needsRuntimeBase = true;
    edits.push((binding) => {
      const replacement: CallExpression = {
        ...resolutionCall(
          binding,
          slot ? "resolveStatic" : "resolveDynamic",
          // Read the argument at edit time, after replacing nested imports.
          key === undefined
            ? [
                call.arguments[0],
                baseUrl === undefined ? identifier(metaUrl) : literal(baseUrl),
              ]
            : [{ ...literal(key), loc: source.loc, range: source.range }],
        ),
        loc: node.loc,
        range: node.range,
      };
      if (slot) slot.replace(replacement);
      else replace(replacement);
      if (key !== undefined) staticDependencies.add(key);
    });
  });

  if (!proof && !edits.length) return;

  for (const [node, { staticImport }] of proof?.imports ?? []) {
    // A plugin may eliminate an entire import (for example, an asset replaced
    // with a literal URL). A surviving generated await must still be proven.
    if (!seenImports.has(node) && staticImport && seenAwaits.has(staticImport.awaitNode)) {
      unsupported("recma plugin left a partially replaced static import");
    }
  }
  for (const { node, snapshot } of proof?.owned ?? []) {
    if (!tree.body.includes(node) || !isDeepStrictEqual(node, snapshot)) {
      unsupported("recma plugin changed an MDX-owned helper");
    }
  }
  let binding = "_nmrcModules";
  for (let suffix = 1; names.has(binding); suffix++) binding = `_nmrcModules${suffix}`;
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
  const index = tree.body.findIndex((node) => !isDirective(node));
  tree.body.splice(index < 0 ? tree.body.length : index, 0, {
    type: "VariableDeclaration",
    kind: "const",
    declarations: [
      {
        type: "VariableDeclarator",
        id: identifier(binding),
        init: {
          type: "MemberExpression",
          object: {
            type: "MemberExpression",
            object: identifier("arguments"),
            property: literal(0),
            computed: true,
            optional: false,
          },
          property: identifier("moduleResolution"),
          computed: false,
          optional: false,
        },
      },
    ],
  });
  return binding;
}

export function moduleResolutionPlugins(options: CompileOptions) {
  let provenance: Provenance | undefined;
  let proof: ReturnType<typeof observeLowering>;
  let binding: string | undefined;
  const staticDependencies = new Set<string>();
  const configuredBase = options.baseUrl || undefined;
  const baseUrl = typeof configuredBase === "object" ? configuredBase.href : configuredBase;

  const observeHast: Plugin<[], Root> = () => (tree) => {
    provenance = captureProvenance(tree);
  };
  const observeRecma: Plugin<[], Program> = () => (tree) => {
    if (!provenance) unsupported("missing pre-lowering module provenance");
    proof = observeLowering(tree, provenance, options);
  };
  const resolveRecma: Plugin<[], Program> = () => (tree) => {
    binding = transform(tree, proof, baseUrl ?? undefined, staticDependencies);
  };

  return {
    rehypePlugins: [...(options.rehypePlugins ?? []), observeHast],
    recmaPlugins: [observeRecma, ...(options.recmaPlugins ?? []), resolveRecma],
    staticDependencies,
    // A trailer preserves MDX's directive prologue and generated source offsets.
    artifactMarker: () => binding && `/* nmrc:experimental:modules:v1 binding=${binding} */\n`,
  };
}
