/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { evaluateDocument } from "./evaluate.js";
import type { ModuleNamespace } from "../lib/types.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult } from "./types.js";

type MdxSource =
  | string
  | {
      source: string;
      options?: Pick<EvaluateOptions, "parseFrontmatter" | "scope" | "vfileDataIntoScope">;
    };

/** Evaluates a root document using the supplied, canonical MDX document URLs. */
export function evaluateWithMdxModules(
  root: EvaluateProps,
  rootUrl: URL,
  sources: Readonly<Record<string, MdxSource>>,
): Promise<EvaluateResult> {
  const {
    mdxOptions,
    modules: preloaded = {},
    parseFrontmatter,
    disableRuntimeCache,
  } = root.options ?? {};
  const modules = Object.create(null) as Record<string, ModuleNamespace>;
  for (const key of Object.getOwnPropertyNames(preloaded)) {
    // Keep lookup lazy and read accessors on their original registry.
    Object.defineProperty(modules, key, { get: () => preloaded[key] });
  }

  const active = [rootUrl.href];
  async function prepareDependencies(dependencies: readonly string[]): Promise<void> {
    for (const key of dependencies) {
      if (Object.hasOwn(modules, key)) continue;

      const cycleStart = active.indexOf(key);
      if (cycleStart !== -1) {
        const cycle = [...active.slice(cycleStart), key].join(" -> ");
        throw new Error(`[experimental modules] Circular MDX dependency: ${cycle}`);
      }
      if (!Object.hasOwn(sources, key)) continue;

      const entry = sources[key];
      const { source, options } = typeof entry === "string" ? { source: entry } : entry;
      active.push(key);
      try {
        const result = await evaluateDocument(
          {
            source,
            options: {
              parseFrontmatter,
              disableRuntimeCache,
              ...options,
              modules,
              scope: { ...options?.scope },
              mdxOptions: { ...mdxOptions, baseUrl: key },
            },
          },
          prepareDependencies,
        );
        if ("error" in result) throw result.error;
        modules[key] = result.mod;
      } finally {
        active.pop();
      }
    }
  }

  return evaluateDocument(
    {
      ...root,
      options: { ...root.options, modules, mdxOptions: { ...mdxOptions, baseUrl: rootUrl } },
    },
    prepareDependencies,
  );
}
