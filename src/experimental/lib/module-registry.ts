/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { ModuleNamespace, Modules, RunMdxOptions } from "./types.js";

// Recognize the compiler's declaration only after leading comments and string
// directives. The same line inside an authored template literal is ordinary code.
export function readModuleBinding(compiledSource: string, scope: object): string | undefined {
  const prologue =
    /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?:"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*');/y;
  let start = 0;
  while (prologue.test(compiledSource)) start = prologue.lastIndex;

  const declaration = /^const (_nmrcModules\d*) = arguments\[0\]\.moduleResolution;/.exec(
    compiledSource.slice(start),
  );
  const trimmed = compiledSource.trimEnd();
  const trailer = /^\/\* nmrc:experimental:modules:([^\n]*) \*\/$/.exec(
    trimmed.slice(trimmed.lastIndexOf("\n") + 1),
  );
  if (declaration || trailer) {
    const binding = declaration?.[1];
    if (!binding || trailer?.[1] !== `v1 binding=${binding}`) {
      throw new Error("[experimental modules] Incompatible compiled MDX module artifact");
    }
    const conflict = [binding, "runMdxOptions"].find((key) => Object.hasOwn(scope, key));
    if (conflict) {
      throw new Error(
        `[experimental modules] Scope conflicts with a generated module resolver binding: ${JSON.stringify(conflict)}`,
      );
    }
    return binding;
  }

  // Unmarked function bodies produced by the old MDX import lowering lack the
  // registry adapter contract. Imports-free artifacts remain interoperable.
  if (
    compiledSource.includes("import(_resolveDynamicMdxSpecifier(") &&
    /^function _resolveDynamicMdxSpecifier\(d\) \{/m.test(compiledSource)
  ) {
    throw new Error("[experimental modules] Recompile MDX with the experimental serializer");
  }
  return undefined;
}

export function createModuleResolution(modules: Modules | undefined) {
  function resolveStatic(key: string): ModuleNamespace {
    if (modules !== undefined && !isNamespaceObject(modules)) {
      throw new TypeError("[experimental modules] Expected a registry of preloaded namespaces");
    }
    if (modules === undefined || !Object.hasOwn(modules, key)) {
      throw new Error(`[experimental modules] No preloaded module for ${JSON.stringify(key)}`);
    }
    const namespace = modules[key];
    if (!isNamespaceObject(namespace)) {
      throw new TypeError(
        `[experimental modules] Expected a preloaded namespace for ${JSON.stringify(key)}`,
      );
    }
    return namespace;
  }

  async function resolveDynamic(value: unknown, baseUrl: RunMdxOptions["baseUrl"]) {
    // Template substitution uses ToString, including rejection for a Symbol.
    let key = `${value}`;
    if (
      !URL.canParse(key) &&
      (key.startsWith("/") || key.startsWith("./") || key.startsWith("../"))
    ) {
      if (!URL.canParse(key, baseUrl ?? undefined)) {
        throw new TypeError(
          `[experimental modules] A valid mdxOptions.baseUrl is required for module specifier ${JSON.stringify(key)}`,
        );
      }
      key = new URL(key, baseUrl ?? undefined).href;
    }
    // Promise resolution assimilates a callable then export, as import() does.
    return resolveStatic(key);
  }

  return { resolveStatic, resolveDynamic };
}

export function isNamespaceObject(value: unknown): value is ModuleNamespace {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Promise)
  );
}
