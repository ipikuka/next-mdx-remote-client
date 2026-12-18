/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Root } from "hast-util-compose";
import type { Program } from "estree-jsx";
import type {} from "mdast-util-mdx";
import type { VFile } from "vfile";

import { canonicalizeSpecifier } from "../module-resolution/module-specifier.js";
import { exportName, visit } from "../module-resolution/plugins/mdx-module-ast.js";
import type { Modules } from "../module-resolution/module-registry.js";
import type { VfileDataIntoScope } from "../util.js";
import type { SourceZone } from "./source-zone.js";
import type { Sources } from "../../rsc/types.js";

export const instanceError = "[source instance composition in mdx]";
type Content = Root["children"][number];
type UseSite = Extract<Content, { type: "mdxJsxFlowElement" }>;

type Instance = {
  sourceId: string;
  zone: SourceZone;
  /** Only additional instances have a generated binding. */
  binding?: string;
};
export type InstancePlan = Map<string, Instance>;

function getCanonicalKey(specifier: string, baseUrl: string | URL | undefined) {
  try {
    return canonicalizeSpecifier(specifier, baseUrl);
  } catch {
    // Let the existing MRF compiler produce its positioned diagnostic.
    return undefined;
  }
}

function defaultBindings(tree: Root, baseUrl: string | URL | undefined, sources: Sources) {
  const defaults = new Map<string, string>();
  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") continue;
    for (const statement of node.data?.estree?.body ?? []) {
      if (statement.type !== "ImportDeclaration" || typeof statement.source.value !== "string")
        continue;
      const key = getCanonicalKey(statement.source.value, baseUrl);
      if (key === undefined || !Object.hasOwn(sources, key)) continue;
      for (const specifier of statement.specifiers) {
        if (
          specifier.type === "ImportDefaultSpecifier" ||
          (specifier.type === "ImportSpecifier" && exportName(specifier.imported) === "default")
        ) {
          defaults.set(specifier.local.name, key);
        }
      }
    }
  }
  return defaults;
}

function aliasImport(name: string, key: string): Extract<Content, { type: "mdxjsEsm" }> {
  return {
    type: "mdxjsEsm",
    value: `import ${name} from ${JSON.stringify(key)};`,
    data: {
      estree: {
        type: "Program",
        sourceType: "module",
        body: [
          {
            type: "ImportDeclaration",
            attributes: [],
            specifiers: [
              { type: "ImportDefaultSpecifier", local: { type: "Identifier", name } },
            ],
            source: { type: "Literal", value: key },
          },
        ],
      },
    },
  };
}

function scopeNames(
  scope: object,
  file: VFile,
  selection: VfileDataIntoScope | undefined,
): Set<string> {
  const names = new Set(Object.keys(scope));
  if (selection === true) {
    for (const key of Object.keys(file.data)) names.add(key);
  } else if (selection !== undefined) {
    for (const field of Array.isArray(selection) ? selection : [selection])
      names.add(typeof field === "string" ? field : field.as);
  }
  return names;
}

/** Plan only verified static flow use-sites in the executable, final ordinary HAST. */
export function planInstances(
  tree: Root,
  file: VFile,
  baseUrl: string | URL | undefined,
  parent: SourceZone | undefined,
  sources: Sources,
  modules: Modules,
  scope: object,
  selection: VfileDataIntoScope | undefined,
): InstancePlan {
  const plan: InstancePlan = new Map();
  const defaults = defaultBindings(tree, baseUrl, sources);
  if (!defaults.size) return plan;

  // First discover occurrences in document order, without changing authored names.
  const sites: { node: UseSite; sourceId: string }[] = [];
  const names = scopeNames(scope, file, selection);
  const seen = new WeakSet<UseSite>();
  const pending: (Root | Content)[] = [tree];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if ((node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") && node.name) {
      names.add(node.name.split(".")[0]);
      if (
        node.type === "mdxJsxFlowElement" &&
        !/^[a-z]/.test(node.name) &&
        node.children.length === 0
      ) {
        const sourceId = defaults.get(node.name);
        if (sourceId !== undefined) {
          if (seen.has(node)) throw new Error(`${instanceError} Shared JSX use-site node.`);
          seen.add(node);
          sites.push({ node, sourceId });
        }
      }
    }
    if ("children" in node) {
      for (let index = node.children.length - 1; index >= 0; index--)
        pending.push(node.children[index]);
    }
  }
  if (!sites.length) return plan;

  // Only repeated occurrences require hygiene checks for generated bindings.
  let keys: Set<string> | undefined;
  let suffix = 0;
  for (const [index, { node, sourceId }] of sites.entries()) {
    const occurrenceId = parent ? `${parent.occurrenceId}.${index + 1}` : String(index + 1);
    const zone = Object.freeze({ sourceId, occurrenceId, ...(parent && { parent }) });
    if (!plan.has(sourceId)) {
      plan.set(sourceId, { sourceId, zone });
      continue;
    }
    if (!keys) {
      const usedKeys = new Set<string>();
      // The existing MRF walker includes authored ESTree expressions and ESM.
      visit(tree, (node) => {
        if (node.type === "Identifier" || node.type === "JSXIdentifier") names.add(node.name);
        if (node.type === "Literal" && typeof node.value === "string") usedKeys.add(node.value);
      });
      keys = usedKeys;
    }
    let key: string;
    let binding: string;
    do {
      suffix++;
      key = `nmrc-instance:${suffix}`;
      binding = `SicfSourceInstance${suffix}`;
    } while (
      names.has(binding) ||
      keys.has(key) ||
      Object.hasOwn(sources, key) ||
      Object.hasOwn(modules, key)
    );
    names.add(binding);
    keys.add(key);
    plan.set(key, { sourceId, zone, binding });
    tree.children.push(aliasImport(binding, key));
    node.name = binding;
  }
  return plan;
}

/** Late imports added by user recma plugins cannot claim a generated key. */
export function assertLateImports(
  tree: Program,
  plan: InstancePlan,
  baseUrl: string | URL | undefined,
): void {
  for (const node of tree.body) {
    if (node.type !== "ImportDeclaration" || typeof node.source.value !== "string") continue;
    const key = getCanonicalKey(node.source.value, baseUrl);
    if (key !== undefined && plan.get(key)?.binding)
      throw new Error(
        `${instanceError} A late import conflicts with private instance key ${JSON.stringify(key)}.`,
      );
  }
}

/** VFile data and late plugins can add scope names after the HAST planning step. */
export function assertInstanceScope(plan: InstancePlan, scope: object): void {
  for (const { binding } of plan.values()) {
    if (binding !== undefined && Object.hasOwn(scope, binding)) {
      throw new Error(
        `${instanceError} Scope conflicts with generated instance binding ${JSON.stringify(binding)}.`,
      );
    }
  }
}
