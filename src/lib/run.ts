/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as jsxDevRuntime from "react/jsx-dev-runtime";
import type { Fragment, Jsx, JsxDev } from "@mdx-js/mdx";

import { getConstructedFunction } from "./function-cache.js";
import { createModuleResolution } from "./module-resolution/module-registry.js";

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

export function assertRuntimeScope(scope: object): void {
  if (Object.hasOwn(scope, "runMdxOptions")) {
    throw new Error(
      '[experimental modules] Scope conflicts with the internal runtime argument: "runMdxOptions"',
    );
  }
}

/**
 * creates an object to be used for the function construction
 *
 * @param options RunOptions
 * @returns keys and values of the object
 */
function prepareConstruction(options: RunOptions) {
  const runMdxOptions = {
    useMDXComponents: options.mdxOptions?.useMDXComponents,
    baseUrl: options.mdxOptions?.baseUrl,
    jsx: (jsxRuntime as JsxRuntime).jsx,
    jsxs: (jsxRuntime as JsxRuntime).jsxs,
    jsxDEV: (jsxDevRuntime as JsxDevRuntime).jsxDEV,
    Fragment: (jsxRuntime as JsxRuntime).Fragment, // doesn't matter
    React,
  };

  const { modules, scope } = options;
  if (modules !== undefined) {
    assertRuntimeScope(scope);
    let moduleResolution: ReturnType<typeof createModuleResolution> | undefined;
    Object.defineProperty(runMdxOptions, "moduleResolution", {
      enumerable: true,
      get() {
        return (moduleResolution ??= createModuleResolution(modules));
      },
    });
  }

  const constructionScope = {
    runMdxOptions,
    frontmatter: options.frontmatter,
    ...scope,
  };

  return {
    keys: Object.keys(constructionScope),
    values: Object.values(constructionScope),
  };
}

/**
 * parses and runs the javascript code syncronously in the compiled MDX source.
 */
export function runSync(compiledSource: string, options: RunOptions): RunResult {
  const { keys, values } = prepareConstruction(options);

  const hydrateFn = getConstructedFunction(
    "sync",
    keys,
    compiledSource,
    options.disableRuntimeCache,
  );

  const result = hydrateFn(...values) as MDXModule;
  if (options.modules !== undefined) return { Content: result.default, mod: result };

  const { default: Content, ...mod } = result;
  return { Content, mod };
}

/**
 * parses and runs the javascript code asyncronously in the compiled MDX source.
 */
export async function runAsync(
  compiledSource: string,
  options: RunOptions,
): Promise<RunResult> {
  const { keys, values } = prepareConstruction(options);

  const hydrateFn = getConstructedFunction(
    "async",
    keys,
    compiledSource,
    options.disableRuntimeCache,
  );

  const result = await (hydrateFn(...values) as Promise<MDXModule>);
  if (options.modules !== undefined) return { Content: result.default, mod: result };

  const { default: Content, ...mod } = result;
  return { Content, mod };
}
