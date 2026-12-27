/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as jsxDevRuntime from "react/jsx-dev-runtime";
import type { Fragment, Jsx, JsxDev } from "@mdx-js/mdx";

import { getConstructedFunction } from "./function-cache.js";
import { createModuleResolution } from "./mrf/module-registry.js";

import type { RunOptions, RunResult } from "./types.js";
import type { MDXModule } from "./mdx-types.js";

type JsxRuntime = {
  Fragment: Fragment;
  jsx: Jsx;
  jsxs: Jsx;
};

type JsxDevRuntime = {
  Fragment: Fragment;
  jsxDEV: JsxDev;
};

// TODO: use run and runSync function from "@mdx-js/mdx"

const missingModuleRegistry = Object.freeze({
  resolveStatic(): never {
    throw new Error(
      "[module resolution in mdx] No module registry supplied. Pass modules to execute this import.",
    );
  },
  async resolveDynamic() {
    return missingModuleRegistry.resolveStatic();
  },
});

export function assertRuntimeScope(scope: object): void {
  if (Object.hasOwn(scope, "runMdxOptions")) {
    throw new Error(
      '[module resolution in mdx] Scope conflicts with the internal runtime argument: "runMdxOptions"',
    );
  }
}

/**
 * creates an object to be used for the function construction
 *
 * @param options RunOptions
 * @returns keys and values of the object
 */
export function prepareConstruction(options: RunOptions): {
  keys: string[];
  values: unknown[];
} {
  const runMdxOptions = {
    useMDXComponents: options.mdxOptions?.useMDXComponents,
    baseUrl: options.mdxOptions?.baseUrl,
    jsx: (jsxRuntime as JsxRuntime).jsx,
    jsxs: (jsxRuntime as JsxRuntime).jsxs,
    jsxDEV: (jsxDevRuntime as JsxDevRuntime).jsxDEV,
    Fragment: (jsxRuntime as JsxRuntime).Fragment, // doesn't matter
    React,
    missingModuleRegistry,
  };

  const { modules, scope } = options;

  if (modules !== undefined) {
    assertRuntimeScope(scope);
    let moduleResolution: ReturnType<typeof createModuleResolution> | undefined;
    Object.defineProperty(runMdxOptions, "moduleResolution", {
      enumerable: true,
      value: {
        resolveStatic(key, bindings) {
          return (moduleResolution ??= createModuleResolution(modules)).resolveStatic(
            key,
            bindings,
          );
        },
        resolveDynamic(value, baseUrl) {
          return (moduleResolution ??= createModuleResolution(modules)).resolveDynamic(
            value,
            baseUrl,
          );
        },
      } satisfies ReturnType<typeof createModuleResolution>,
    });
  }

  const constructionScope = {
    runMdxOptions,
    frontmatter: options.frontmatter,
    ...scope,
  };
  // The first argument belongs to the runner, even without a registry.
  constructionScope.runMdxOptions = runMdxOptions;

  return {
    keys: Object.keys(constructionScope),
    values: Object.values(constructionScope),
  };
}

/**
 * Nests the code of an imported document, so that the names it declares shadow the scope
 * instead of clashing with it, as in `serialize`. An arrow function keeps `arguments`.
 */
export function nestDocument(compiledSource: string): string {
  return `return (async () => {${compiledSource}\n})();`;
}

/** Adds the reason to the error for a name that is both in "scope" and declared in the MDX. */
export function explainScopeClash(error: unknown, scope: object): unknown {
  if (!(error instanceof SyntaxError) || !/declar/.test(error.message)) return error;

  // Chrome and Safari put the name in quotes, Firefox writes it at the end.
  const name = /'(.+)'|(\S+)$/.exec(error.message)?.slice(1).find(Boolean);
  if (name === undefined || !Object.hasOwn(scope, name)) return error;

  return new SyntaxError(
    `${error.message}\n${JSON.stringify(name)} is also in "scope". Rename one of them.`,
    { cause: error },
  );
}

/** Constructs the function of a document, whose parameters are the names of its scope. */
export function constructDocument(
  mode: Parameters<typeof getConstructedFunction>[0],
  keys: string[],
  compiledSource: string,
  { scope, disableRuntimeCache }: Pick<RunOptions, "scope" | "disableRuntimeCache">,
): ReturnType<typeof getConstructedFunction> {
  try {
    return getConstructedFunction(mode, keys, compiledSource, disableRuntimeCache);
  } catch (error) {
    throw explainScopeClash(error, scope);
  }
}

/**
 * Keeps `mod.default` readable but not enumerable, so spreading, listing, comparing or
 * serializing `mod` sees only the named exports, as in version 3.0.0.
 */
export function toRunResult(mod: MDXModule): RunResult {
  Object.defineProperty(mod, "default", { enumerable: false });
  return { Content: mod.default, mod };
}

/**
 * parses and runs the javascript code syncronously in the compiled MDX source.
 */
export function runSync(compiledSource: string, options: RunOptions): RunResult {
  const { keys, values } = prepareConstruction(options);

  const hydrateFn = constructDocument("sync", keys, compiledSource, options);

  const mod = hydrateFn(...values) as MDXModule;
  return toRunResult(mod);
}

/**
 * parses and runs the javascript code asyncronously in the compiled MDX source.
 */
export async function runAsync(
  compiledSource: string,
  options: RunOptions,
): Promise<RunResult> {
  const { keys, values } = prepareConstruction(options);

  const hydrateFn = constructDocument("async", keys, compiledSource, options);

  const mod = await (hydrateFn(...values) as Promise<MDXModule>);
  return toRunResult(mod);
}
