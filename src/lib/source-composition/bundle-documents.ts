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

/** A compiled SICF document with the children that only it can resolve. */
export type InstanceDocument = {
  compiledSource: string;
  links: readonly InstanceLink[];
};

export type InstanceLink = {
  key: string;
  /** Generated keys are available to static imports only. */
  isPrivate: boolean;
  source: InstanceDocument & { sourceId: string; frontmatter: Record<string, unknown> };
};

export type BundleOptions = {
  /** Whether unmatched lookups use the registry supplied at execution. */
  useModules: boolean;
  /** Scope has its own "frontmatter" value, which takes precedence in every document. */
  inheritFrontmatter: boolean;
  /** Names changed by CAST, with the earlier values that raw sources keep. */
  shadowedScope: readonly (readonly [name: string, value: unknown])[];
};

// The program runs inside the root function, where scope names are parameters. The runner
// keeps its own names private and reads globals that a scope name could otherwise shadow.
const createRunner = (
  prefix: string,
  execution: string,
) => String.raw`((host, registry, sources, shadowed, root, links) => {
  const { Error, JSON, Map, Object, URL } = globalThis;
  const createResolution = (namespaces) => ({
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
  });
  // Like the runner of the root document, keep the component out of enumeration.
  const hideDefault = (mod) => Object.defineProperty(mod, "default", { enumerable: false });
  for (const [key] of sources) {
    try {
      registry.resolveStatic(key);
    } catch {
      continue;
    }
    throw new Error("${prefix} The specifier " + JSON.stringify(key) + " cannot be defined in both \"modules\" and \"sources\".");
  }
  const earlier = shadowed.map((value) => value && JSON.parse(value));
${execution}
})`;

const SCF = "[source composition in mdx]";
const SICF = "[source instance composition in mdx]";

// Every document resolves the same namespaces.
const SOURCE_RUNNER = createRunner(
  SCF,
  `  const namespaces = new Map();
  const moduleResolution = createResolution(namespaces);
  for (const [key, run, frontmatter] of sources) {
    namespaces.set(key, hideDefault(run({ ...host, moduleResolution }, ...earlier, JSON.parse(frontmatter))));
  }
  return root({ ...host, moduleResolution });`,
);

// Each document resolves only its own children, which are listed before it.
const INSTANCE_RUNNER = createRunner(
  SICF,
  `  const instances = [];
  const link = (links) => {
    const shared = new Map();
    const hidden = new Map();
    for (const [key, index, isPrivate] of links) (isPrivate ? hidden : shared).set(key, instances[index]);
    const ordinary = createResolution(shared);
    const generated = createResolution(hidden);
    return {
      resolveStatic: (key, bindings) => (hidden.has(key) ? generated : ordinary).resolveStatic(key, bindings),
      async resolveDynamic(value, baseUrl) {
        const specifier = \`\${value}\`;
        if (hidden.has(specifier)) {
          throw new Error("${SICF} Internal instance key " + JSON.stringify(specifier) + " is not importable.");
        }
        return ordinary.resolveDynamic(specifier, baseUrl);
      },
    };
  };
  for (const [, run, frontmatter, links] of sources) {
    instances.push(hideDefault(run({ ...host, moduleResolution: link(links) }, ...earlier, JSON.parse(frontmatter))));
  }
  return root({ ...host, moduleResolution: link(links) });`,
);

const MODULES = "arguments[0].moduleResolution ?? arguments[0].missingModuleRegistry";

const createMissingRegistry = (prefix: string) => `{
  resolveStatic(key) {
    throw new Error("${prefix} Module " + JSON.stringify(key) + " is not registered");
  },
  async resolveDynamic(key) {
    return this.resolveStatic(key);
  },
}`;

type ProgramEntry = CompiledDocument & { links?: string };

/** The documents are nested in the root function, so they read the scope supplied at execution. */
function writeProgram(
  runner: string,
  prefix: string,
  root: string,
  sources: readonly ProgramEntry[],
  { useModules, inheritFrontmatter, shadowedScope }: BundleOptions,
  rootLinks?: string,
): string {
  const earlier = inheritFrontmatter
    ? shadowedScope
    : shadowedScope.filter(([name]) => name !== "frontmatter");
  const parameters = ["runMdxOptions", ...earlier.map(([name]) => name)];
  // Without the last parameter, sources read the "frontmatter" of the scope.
  if (!inheritFrontmatter) parameters.push("frontmatter");
  const entries = sources.map(
    ({ key, compiledSource, frontmatter, links }) =>
      `[${JSON.stringify(key)}, function (${parameters.join(", ")}) {\n${compiledSource}\n}, ${JSON.stringify(JSON.stringify(frontmatter))}${links ? `, ${links}` : ""}]`,
  );

  const shadowed = earlier.map(([, value]) => {
    const json = JSON.stringify(value) as string | undefined;
    return json === undefined ? "void 0" : JSON.stringify(json);
  });

  return `"use strict";
return ${runner}(arguments[0], ${useModules ? MODULES : createMissingRegistry(prefix)}, [${entries.join(", ")}], [${shadowed.join(", ")}], function (runMdxOptions) {
${root}
}${rootLinks ? `, ${rootLinks}` : ""});`;
}

/** Combines a compiled root and its raw sources into one function body. */
export function bundleDocuments(
  root: string,
  sources: readonly CompiledDocument[],
  options: BundleOptions,
): string {
  return writeProgram(SOURCE_RUNNER, SCF, root, sources, options);
}

/** Combines a compiled root and every source instance into one function body. */
export function bundleInstances(root: InstanceDocument, options: BundleOptions): string {
  const entries: ProgramEntry[] = [];

  // Children execute before their parent, in its static dependency order.
  function writeLinks(document: InstanceDocument): string {
    const links = document.links.map(({ key, isPrivate, source }) => {
      const { sourceId, compiledSource, frontmatter } = source;
      const links = writeLinks(source);
      const index = entries.push({ key: sourceId, compiledSource, frontmatter, links }) - 1;
      return [key, index, isPrivate];
    });
    return JSON.stringify(links);
  }

  const rootLinks = writeLinks(root);
  return writeProgram(INSTANCE_RUNNER, SICF, root.compiledSource, entries, options, rootLinks);
}
