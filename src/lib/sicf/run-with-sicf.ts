/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { getConstructedFunction } from "../function-cache.js";
import type { MDXModule } from "../mdx-types.js";
import { createModuleResolution, type Modules } from "../mrf/module-registry.js";
import { canonicalizeSpecifier } from "../mrf/module-specifier.js";
import { assertNativeBindings } from "../mrf/native-bindings.js";
import { explainNativeImportError } from "../mrf/native-import-error.js";
import type { NativeImportLog } from "../mrf/native-import-log.js";
import {
  assertRuntimeScope,
  constructDocument,
  prepareConstruction,
  toRunResult,
} from "../run.js";
import type { RunMdxOptions, RunOptions, RunResult } from "../types.js";
import { instanceError } from "./plan-instances.js";

/** Execute SICF's static-only private bindings without exposing them to authored import(). */
export async function runWithSourceInstances(
  code: string,
  { modules, disableRuntimeCache, ...options }: RunOptions & { modules: Modules },
  instances: Modules,
  nativeFallback: boolean,
  disableImports: boolean | undefined,
  sources: object,
  logNativeImport?: NativeImportLog,
): Promise<RunResult> {
  assertRuntimeScope(options.scope);
  const { keys, values } = prepareConstruction(options);
  const canonical = createModuleResolution(modules);
  const privateResolver = createModuleResolution(instances);
  let load: ReturnType<typeof getConstructedFunction> | undefined;

  async function importNative(key: string, bindings?: readonly string[]) {
    logNativeImport?.(key);
    load ??= getConstructedFunction(
      "sync",
      ["specifier"],
      "return import(specifier);",
      disableRuntimeCache,
    );
    const loaded = await (load(key) as Promise<unknown>).catch((error: unknown) => {
      throw explainNativeImportError(instanceError, key, error, sources);
    });
    if (bindings) assertNativeBindings(key, loaded, bindings);
    return loaded;
  }

  Object.defineProperty(values[keys.indexOf("runMdxOptions")], "moduleResolution", {
    enumerable: true,
    value: {
      resolveStatic(key: string, bindings?: readonly string[]) {
        if (Object.hasOwn(instances, key)) return privateResolver.resolveStatic(key, bindings);
        if (!nativeFallback || Object.hasOwn(modules, key))
          return canonical.resolveStatic(key, bindings);
        return undefined;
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

        if (Object.hasOwn(instances, key)) {
          throw new Error(
            `${instanceError} Internal instance key ${JSON.stringify(key)} is not importable.`,
          );
        }

        if (!nativeFallback || Object.hasOwn(modules, key)) return canonical.resolveStatic(key);
        return importNative(key);
      },
      importNative,
    },
  });

  const execute = constructDocument(disableImports ? "sync" : "async", keys, code, {
    scope: options.scope,
    disableRuntimeCache,
  });
  const mod = disableImports
    ? (execute(...values) as MDXModule)
    : await (execute(...values) as Promise<MDXModule>);
  return toRunResult(mod);
}
