/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { ModuleNamespace, Modules, RunMdxOptions } from "./types.js";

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
