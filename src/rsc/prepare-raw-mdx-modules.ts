/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import {
  isNamespaceObject,
  type ModuleNamespace,
  type Modules as RuntimeModules,
} from "../lib/module-resolution/module-registry.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Modules } from "./types.js";

// Keep the registry nested so Promise resolution cannot read an entry named "then".
export type PrepareDependencies = (
  dependencies: readonly string[],
  scopeWithVfileData?: EvaluateOptions["scope"],
) => Promise<{ modules: RuntimeModules }>;

export function prepareRawMdxModules(
  entries: Modules,
  { mdxOptions, parseFrontmatter, disableRuntimeCache, scope }: EvaluateOptions,
  components: EvaluateProps["components"],
  evaluateDocument: (
    props: EvaluateProps & { options: EvaluateOptions },
    prepareDependencies: PrepareDependencies,
  ) => Promise<EvaluateResult>,
): PrepareDependencies {
  const prepared = Object.create(null) as Record<string, ModuleNamespace>;
  const active: string[] = [];
  let inheritedScope: EvaluateOptions["scope"];

  return async function prepareDependencies(dependencies, scopeWithVfileData) {
    // Leave invalid JavaScript inputs to the existing runtime registry validation.
    if (!isNamespaceObject(entries)) return { modules: entries as RuntimeModules };

    // Capture the root bindings before any registry getter can alter the scope.
    if (dependencies.length > 0) inheritedScope ??= { ...(scopeWithVfileData ?? scope) };

    const preloaded = new Map<PropertyKey, unknown>();
    for (const key of dependencies) {
      if (Object.hasOwn(prepared, key)) continue;

      const hasEntry = Object.hasOwn(entries, key);
      const entry = hasEntry ? entries[key] : undefined;
      if (hasEntry && typeof entry !== "string") {
        // Reuse the lookup during execution without invoking a registry getter twice.
        preloaded.set(key, entry);
        continue;
      }

      if (typeof entry === "string" && active.length === 0) {
        const baseUrl = mdxOptions?.baseUrl;
        if (!baseUrl || !URL.canParse(baseUrl)) {
          throw new Error(
            `[module resolution in mdx] A valid mdxOptions.baseUrl is required to prepare MDX source ${JSON.stringify(key)}`,
          );
        }
        active.push(new URL(baseUrl).href);
      }
      const cycleStart = active.indexOf(key);
      if (cycleStart !== -1) {
        const cycle = [...active.slice(cycleStart), key].join(" -> ");
        throw new Error(`[module resolution in mdx] Circular MDX dependency: ${cycle}`);
      }
      if (typeof entry !== "string") continue;
      if (!URL.canParse(key) || new URL(key).href !== key) {
        throw new Error(
          `[module resolution in mdx] Expected a canonical URL for MDX source key ${JSON.stringify(key)}`,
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
              mdxOptions: { ...mdxOptions, baseUrl: key },
            },
          },
          prepareDependencies,
        );
        if ("error" in result) throw result.error;
        prepared[key] = result.mod;
      } finally {
        active.pop();
      }
    }

    const modules = new Proxy(prepared, {
      getOwnPropertyDescriptor(target, key) {
        return (
          Reflect.getOwnPropertyDescriptor(target, key) ??
          (Object.hasOwn(entries, key) ? { configurable: true } : undefined)
        );
      },
      get(target, key): unknown {
        if (Object.hasOwn(target, key)) return Reflect.get(target, key) as unknown;
        if (preloaded.has(key)) {
          const namespace = preloaded.get(key);
          preloaded.delete(key);
          return namespace;
        }
        const entry: unknown = Reflect.get(entries, key);
        if (typeof entry === "string") {
          throw new Error(
            `[module resolution in mdx] Module ${JSON.stringify(key)} is not registered`,
          );
        }
        return entry;
      },
    });
    return { modules };
  };
}
