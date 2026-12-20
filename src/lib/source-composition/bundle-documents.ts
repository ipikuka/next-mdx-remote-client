/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

/** A compiled raw source, listed after its own dependencies. */
export type CompiledDocument = {
  key: string;
  compiledSource: string;
  frontmatter: Record<string, unknown>;
};

export type BundleOptions = {
  /** Whether unmatched lookups use the registry supplied at execution. */
  useModules: boolean;
  /** Scope has its own "frontmatter" value, which takes precedence in every document. */
  inheritFrontmatter: boolean;
};

// The program runs inside the root function, where scope names are parameters. The runner
// keeps its own names private and reads globals that a scope name could otherwise shadow.
const RUNNER = String.raw`((host, registry, sources, root) => {
  const { Error, JSON, Map, Object, URL } = globalThis;
  const namespaces = new Map();
  const moduleResolution = {
    resolveStatic(key, bindings = []) {
      if (!namespaces.has(key)) return registry.resolveStatic(key, bindings);
      const namespace = namespaces.get(key);
      for (const name of bindings) {
        if (!Object.hasOwn(namespace, name)) {
          throw new Error("[module resolution in mdx] " + JSON.stringify(name) + " is not registered for module " + JSON.stringify(key));
        }
      }
      return namespace;
    },
    async resolveDynamic(value, baseUrl) {
      const specifier = ${"`${value}`"};
      const key = /^\.{0,2}\//.test(specifier) && URL.canParse(specifier, baseUrl) ? new URL(specifier, baseUrl).href : specifier;
      return namespaces.has(key) ? namespaces.get(key) : registry.resolveDynamic(specifier, baseUrl);
    },
  };
  for (const [key] of sources) {
    try {
      registry.resolveStatic(key);
    } catch {
      continue;
    }
    throw new Error("[source composition in mdx] The specifier " + JSON.stringify(key) + " cannot be defined in both \"modules\" and \"sources\".");
  }
  for (const [key, run, frontmatter] of sources) {
    namespaces.set(key, run({ ...host, moduleResolution }, JSON.parse(frontmatter)));
  }
  return root({ ...host, moduleResolution });
})`;

const MODULES = "arguments[0].moduleResolution ?? arguments[0].missingModuleRegistry";

const NO_MODULES = `{
  resolveStatic(key) {
    throw new Error("[source composition in mdx] Module " + JSON.stringify(key) + " is not registered");
  },
  async resolveDynamic(key) {
    return this.resolveStatic(key);
  },
}`;

/**
 * Combines a compiled root and its raw sources into one function body.
 *
 * The documents are nested in the root function, so they read the scope supplied at execution.
 */
export function bundleDocuments(
  root: string,
  sources: readonly CompiledDocument[],
  { useModules, inheritFrontmatter }: BundleOptions,
): string {
  const parameters = inheritFrontmatter ? "runMdxOptions" : "runMdxOptions, frontmatter";
  const entries = sources.map(
    ({ key, compiledSource, frontmatter }) =>
      `[${JSON.stringify(key)}, function (${parameters}) {\n${compiledSource}\n}, ${JSON.stringify(JSON.stringify(frontmatter))}]`,
  );

  return `"use strict";
return ${RUNNER}(arguments[0], ${useModules ? MODULES : NO_MODULES}, [${entries.join(", ")}], function (runMdxOptions) {
${root}
});`;
}
