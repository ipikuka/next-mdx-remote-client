/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import {
  type ModuleNamespace,
  type Modules as RuntimeModules,
} from "../lib/mrf/module-registry.js";
import { assertNoSimilarSource } from "../lib/scf/suggest-source.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Sources } from "./types.js";

// Keep the registry nested so Promise resolution cannot read an entry named "then".
export type PrepareDependencies = (
  dependencies: readonly string[],
  scopeWithVfileData?: EvaluateOptions["scope"],
) => Promise<{ modules: RuntimeModules }>;

export function prepareRawMdxModules(
  sources: Sources,
  entries: RuntimeModules,
  {
    mdxOptions,
    parseFrontmatter,
    disableRuntimeCache,
    scope,
    disableImports,
    disableNativeImportFallback,
  }: EvaluateOptions,
  components: EvaluateProps["components"],
  evaluateDocument: (
    props: EvaluateProps & { options: EvaluateOptions },
    prepareDependencies: PrepareDependencies,
    sourceKey: string,
  ) => Promise<EvaluateResult>,
): PrepareDependencies {
  const nativeFallback = !disableImports && disableNativeImportFallback !== true;
  const prepared = Object.create(null) as Record<string, ModuleNamespace>;
  const active: string[] = [];
  let inheritedScope: EvaluateOptions["scope"];

  return async function prepareDependencies(dependencies, scopeWithVfileData) {
    // Capture the root bindings before any registry getter can alter the scope.
    if (dependencies.length > 0) inheritedScope ??= { ...(scopeWithVfileData ?? scope) };

    const preloaded = new Map<PropertyKey, unknown>();
    for (const key of dependencies) {
      if (Object.hasOwn(prepared, key)) continue;

      if (Object.hasOwn(entries, key)) {
        preloaded.set(key, entries[key]);
        continue;
      }

      const hasSource = Object.hasOwn(sources, key);
      const entry = hasSource ? sources[key] : undefined;
      if (hasSource && typeof entry !== "string") {
        throw new TypeError(
          `[source composition in mdx] Expected a raw MDX source string for ${JSON.stringify(key)}`,
        );
      }

      if (typeof entry === "string" && active.length === 0) {
        const baseUrl = mdxOptions?.baseUrl;
        if (!baseUrl || !URL.canParse(baseUrl)) {
          throw new Error(
            `[source composition in mdx] A valid mdxOptions.baseUrl is required to prepare MDX source ${JSON.stringify(key)}`,
          );
        }

        active.push(new URL(baseUrl).href);
      }

      const cycleStart = active.indexOf(key);
      if (cycleStart !== -1) {
        const cycle = [...active.slice(cycleStart), key].join(" -> ");
        throw new Error(`[source composition in mdx] Circular MDX dependency: ${cycle}`);
      }

      if (typeof entry !== "string") continue;
      if (URL.canParse(key) && new URL(key).href !== key) {
        throw new Error(
          `[source composition in mdx] Expected a canonical URL for MDX source key ${JSON.stringify(key)}`,
        );
      }

      active.push(key);

      try {
        const result = await evaluateDocument(
          {
            source: entry,
            components,
            options: {
              scope: { ...inheritedScope },
              parseFrontmatter,
              disableRuntimeCache,
              // Bare/alias keys have no document URL; use the configured root base.
              mdxOptions: {
                ...mdxOptions,
                baseUrl: URL.canParse(key) ? key : mdxOptions?.baseUrl,
              },
            },
          },
          prepareDependencies,
          key,
        );
        if ("error" in result) throw result.error;
        prepared[key] = result.mod;
      } finally {
        active.pop();
      }
    }

    const modules = new Proxy(prepared, {
      getOwnPropertyDescriptor(target, key) {
        const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
        if (descriptor) return descriptor;

        if (Object.hasOwn(entries, key) || Object.hasOwn(sources, key)) {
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
            `[source composition in mdx] Module ${JSON.stringify(key)} is not registered`,
          );
        }

        return Reflect.get(entries, key) as unknown;
      },
    });
    return { modules };
  };
}
