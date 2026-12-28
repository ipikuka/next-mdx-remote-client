/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { getConstructedFunction } from "../function-cache.js";
import type { MDXModule } from "../mdx-types.js";
import {
  assertRuntimeScope,
  constructDocument,
  prepareConstruction,
  toRunResult,
} from "../run.js";
import type { RunMdxOptions, RunOptions, RunResult } from "../types.js";

import { isNamespaceObject, type Modules } from "./module-registry.js";
import { canonicalizeSpecifier } from "./module-specifier.js";
import { assertNativeBindings } from "./native-bindings.js";
import type { NativeImportLog } from "./native-import-log.js";

// Keep the missing-key continuation and its validation out of the CSR resolver.
function resolveRegisteredModule(modules: Modules, key: string, bindings?: readonly string[]) {
  if (!isNamespaceObject(modules)) {
    throw new TypeError(
      "[module resolution in mdx] Expected a registry of preloaded namespaces",
    );
  }

  if (!Object.hasOwn(modules, key)) return;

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

export async function runWithNativeModuleResolution(
  compiledSource: string,
  { modules, disableRuntimeCache, ...options }: RunOptions & { modules: Modules },
  explainError?: (key: string, error: unknown) => unknown,
  logNativeImport?: NativeImportLog,
): Promise<RunResult> {
  assertRuntimeScope(options.scope);
  const { keys, values } = prepareConstruction(options);

  let load: ReturnType<typeof getConstructedFunction> | undefined;
  async function importNative(key: string, bindings?: readonly string[]) {
    logNativeImport?.(key);
    // Construct in the same module as the standard compiled MDX function.
    load ??= getConstructedFunction(
      "sync",
      ["specifier"],
      "return import(specifier);",
      disableRuntimeCache,
    );
    const loaded = await (load(key) as Promise<unknown>).catch((error: unknown) => {
      throw explainError ? explainError(key, error) : error;
    });
    if (bindings) assertNativeBindings(key, loaded, bindings);
    return loaded;
  }

  Object.defineProperty(values[keys.indexOf("runMdxOptions")], "moduleResolution", {
    enumerable: true,
    value: {
      resolveStatic(key: string, bindings?: readonly string[]) {
        return resolveRegisteredModule(modules, key, bindings);
      },
      async resolveDynamic(value: unknown, baseUrl: RunMdxOptions["baseUrl"]) {
        const specifier = `${value}`;
        let key: string;

        try {
          key = canonicalizeSpecifier(specifier, baseUrl ?? undefined);
        } catch {
          throw new TypeError(
            `[module resolution in mdx] A valid mdxOptions.baseUrl is required for module specifier ${JSON.stringify(specifier)}`,
          );
        }

        return resolveRegisteredModule(modules, key) ?? importNative(key);
      },
      importNative,
    },
  });

  const execute = constructDocument("async", keys, compiledSource, {
    scope: options.scope,
    disableRuntimeCache,
  });
  const mod = await (execute(...values) as Promise<MDXModule>);
  return toRunResult(mod);
}
