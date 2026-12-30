/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { ModuleNamespace, Modules } from "../mrf/module-registry.js";
import { assertNoSimilarSource } from "../scf/suggest-source.js";
import type { Sources } from "../types.js";
import { instanceError } from "./plan-instances.js";

type Registries = {
  modules: Modules;
  sources: Sources;
  nativeFallback: boolean;
};

/**
 * Creates the registry that one document sees: its own MDX documents and the given "modules".
 * It preserves lazy external lookup, but never selects a different parent's raw instance.
 *
 * @param prepared the executed MDX documents that this document imports
 * @param preloaded the values already read from "modules", each used by the first lookup
 */
export function createDocumentModules(
  prepared: Record<string, ModuleNamespace>,
  preloaded: Map<PropertyKey, unknown>,
  { modules, sources, nativeFallback }: Registries,
): Modules {
  return new Proxy(prepared, {
    getOwnPropertyDescriptor(target, key) {
      const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
      if (descriptor) return descriptor;

      if (Object.hasOwn(modules, key) || Object.hasOwn(sources, key)) {
        return { configurable: true };
      }

      // With the fallback, the native loader reports the missing module.
      if (!nativeFallback) assertNoSimilarSource(String(key), sources);
      return undefined;
    },
    get(target, key): unknown {
      if (Object.hasOwn(target, key)) return Reflect.get(target, key) as unknown;
      if (preloaded.has(key)) {
        const namespace = preloaded.get(key);
        preloaded.delete(key);
        return namespace;
      }

      if (Object.hasOwn(sources, key)) {
        throw new Error(
          `${instanceError} Module ${JSON.stringify(key)} is not registered in this document instance.`,
        );
      }

      return Reflect.get(modules, key) as unknown;
    },
  });
}
