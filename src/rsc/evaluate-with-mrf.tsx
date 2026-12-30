/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { compile } from "../lib/mrf/compile-with-mrf.js";
import { createNativeImportLog } from "../lib/mrf/native-import-log.js";
import { runWithNativeModuleResolution } from "../lib/mrf/run-with-native-fallback.js";
import { prepare } from "../lib/prepare.js";
import { registerSourceContext } from "../lib/source-context.js";
import { assertRuntimeScope, runSync, runAsync } from "../lib/run.js";
import { passVfileDataIntoScope } from "../lib/util.js";

import { isNamespaceObject } from "../lib/mrf/module-registry.js";
import type { EvaluateOptions, EvaluateProps, EvaluateResult, Modules } from "./types.js";

/** Evaluates MDX with preloaded module namespaces, without source composition. */
export async function evaluateWithModuleResolution<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>(
  {
    source,
    options,
    components = {},
  }: EvaluateProps<TScope> & { options: EvaluateOptions<TScope> },
  registry: Modules,
): Promise<EvaluateResult<TFrontmatter, TScope>> {
  const nativeFallback =
    !options.disableImports && options.disableNativeImportFallback !== true;
  const {
    mdxOptions = {},
    disableExports,
    disableImports,
    disableRuntimeCache,
    scope = {} as TScope,
    parseFrontmatter,
    vfileDataIntoScope,
    debug,
    debugNativeImports,
  } = options;

  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  registerSourceContext(vfile, frontmatter, scope);

  const { baseUrl } = mdxOptions;

  try {
    const { compiledSource, staticDependencies } = await compile(vfile, {
      mdxOptions: { ...mdxOptions, providerImportSource: "#" },
      disableExports,
      disableImports,
      debugCompiledSource: debug?.compiledSource,
      nativeFallback,
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    const code = String(compiledSource);
    if (staticDependencies.length > 0) assertRuntimeScope(scope);

    // Preserve pre-execution static lookups and their ordering, without loading SCF.
    // Each prefetched value is consumed once; later/dynamic lookups read the registry.
    let modules = registry;
    if (staticDependencies.length && isNamespaceObject(registry)) {
      // Preserve the existing pre-lookup scope getter ordering.
      void { ...scope };
      const preloaded = new Map<PropertyKey, unknown>();
      for (const key of staticDependencies) {
        if (Object.hasOwn(registry, key)) preloaded.set(key, registry[key]);
      }

      modules = new Proxy(Object.create(null) as Record<string, object>, {
        getOwnPropertyDescriptor(_target, key) {
          return Object.hasOwn(registry, key) ? { configurable: true } : undefined;
        },
        get(_target, key): unknown {
          if (preloaded.has(key)) {
            const value = preloaded.get(key);
            preloaded.delete(key);
            return value;
          }

          return Reflect.get(registry, key) as unknown;
        },
      });
    }

    const useMDXComponents = () => components;
    // This check is necessary otherwise "await" expression in the compiledSource throws a syntax error
    const { Content, mod } = disableImports
      ? runSync(code, {
          modules,
          mdxOptions: { useMDXComponents },
          frontmatter,
          scope,
          disableRuntimeCache,
        })
      : await (nativeFallback ? runWithNativeModuleResolution : runAsync)(
          code,
          {
            modules,
            mdxOptions: { baseUrl, useMDXComponents },
            frontmatter,
            scope,
            disableRuntimeCache,
          },
          undefined,
          createNativeImportLog(debugNativeImports),
        );

    return {
      content: <Content components={components} />,
      mod,
      frontmatter,
      scope,
    };
  } catch (error: unknown) {
    return {
      content: <div className="mdx-empty" />,
      mod: {},
      frontmatter,
      scope,
      error: error as Error,
    };
  }
}
