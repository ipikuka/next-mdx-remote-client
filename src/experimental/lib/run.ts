/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as jsxDevRuntime from "react/jsx-dev-runtime";
import type { Fragment, Jsx, JsxDev } from "@mdx-js/mdx";

import { getConstructedFunction } from "./function-cache.js";
import { createModuleResolution, readModuleBinding } from "./module-registry.js";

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

/**
 * creates an object to be used for the function construction
 *
 * @param compiledSource compiled MDX function body
 * @param options RunOptions
 * @returns keys and values of the object
 */
function prepareConstruction(compiledSource: string, options: RunOptions) {
  const binding = readModuleBinding(compiledSource);
  if (binding) {
    const conflict = [binding, "runMdxOptions"].find((key) =>
      Object.hasOwn(options.scope, key),
    );
    if (conflict) {
      throw new Error(
        `[experimental modules] Scope conflicts with a generated module resolver binding: ${JSON.stringify(conflict)}`,
      );
    }
  }
  const constructionScope = {
    runMdxOptions: {
      useMDXComponents: options.mdxOptions?.useMDXComponents,
      baseUrl: options.mdxOptions?.baseUrl,
      jsx: (jsxRuntime as JsxRuntime).jsx,
      jsxs: (jsxRuntime as JsxRuntime).jsxs,
      jsxDEV: (jsxDevRuntime as JsxDevRuntime).jsxDEV,
      Fragment: (jsxRuntime as JsxRuntime).Fragment, // doesn't matter
      React,
      ...(binding && { moduleResolution: createModuleResolution(options.modules) }),
    },
    frontmatter: options.frontmatter,
    ...options.scope,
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
  const { keys, values } = prepareConstruction(compiledSource, options);

  const hydrateFn = getConstructedFunction(
    "sync",
    keys,
    compiledSource,
    options.disableRuntimeCache,
  );

  const { default: Content, ...mod } = hydrateFn(...values) as MDXModule;

  return { Content, mod };
}

/**
 * parses and runs the javascript code asyncronously in the compiled MDX source.
 */
export async function runAsync(
  compiledSource: string,
  options: RunOptions,
): Promise<RunResult> {
  const { keys, values } = prepareConstruction(compiledSource, options);

  const hydrateFn = getConstructedFunction(
    "async",
    keys,
    compiledSource,
    options.disableRuntimeCache,
  );

  const { default: Content, ...mod } = await (hydrateFn(...values) as Promise<MDXModule>);

  return { Content, mod };
}
