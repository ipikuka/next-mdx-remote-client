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
  function resolveStatic(key: string): ModuleNamespace {
    if (!isNamespaceObject(modules)) {
      throw new TypeError("[experimental modules] Expected a registry of preloaded namespaces");
    }
    if (!Object.hasOwn(modules, key)) {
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
      if (baseUrl == null || !URL.canParse(key, baseUrl)) {
        throw new TypeError(
          `[experimental modules] A valid mdxOptions.baseUrl is required for module specifier ${JSON.stringify(key)}`,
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
