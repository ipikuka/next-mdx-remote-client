/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { RunMdxOptions } from "../types.js";

/** An already-loaded module namespace, typically supplied by a namespace import. */
export type ModuleNamespace = object;

/** Maps exact or canonical URL keys to preloaded namespaces. */
export type Modules = Readonly<Record<string, ModuleNamespace>>;

export function createModuleResolution(modules: Modules) {
  function resolveStatic(key: string, bindings?: readonly string[]): ModuleNamespace {
    if (!isNamespaceObject(modules)) {
      throw new TypeError(
        "[module resolution in mdx] Expected a registry of preloaded namespaces",
      );
    }

    if (!Object.hasOwn(modules, key)) {
      throw new Error(
        `[module resolution in mdx] Module ${JSON.stringify(key)} is not registered`,
      );
    }

    const namespace = modules[key];
    if (!isNamespaceObject(namespace)) {
      throw new TypeError(
        `[module resolution in mdx] Expected a preloaded namespace for ${JSON.stringify(key)}`,
      );
    }

    if (bindings) {
      for (const name of bindings) {
        if (!Object.hasOwn(namespace, name)) {
          throw new Error(
            `[module resolution in mdx] ${JSON.stringify(name)} is not registered for module ${JSON.stringify(key)}`,
          );
        }
      }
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
      if (baseUrl == null || !URL.canParse(key, baseUrl)) {
        throw new TypeError(
          `[module resolution in mdx] A valid mdxOptions.baseUrl is required for module specifier ${JSON.stringify(key)}`,
        );
      }

      key = new URL(key, baseUrl).href;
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
