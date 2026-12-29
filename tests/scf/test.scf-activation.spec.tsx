/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import type { Root } from "mdast";
import type { Root as HastRoot } from "hast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { expect, expectTypeOf, it, vi } from "vitest";

import {
  evaluate,
  getSourceId,
  MDXRemote,
  operateInComposedAst,
  operateOnlyInComposedAst,
  type EvaluateOptions,
  type Modules,
  type Sources,
} from "../../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ mrf: 0, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 }));
vi.mock("../../src/rsc/evaluate-with-mrf.js", async (original) => {
  loaded.mrf++;
  return original();
});
vi.mock("../../src/rsc/evaluate-with-scf.js", async (original) => {
  loaded.scf++;
  return original();
});
vi.mock("../../src/rsc/prepare-raw-mdx-modules.js", async (original) => {
  loaded.prepare++;
  return original();
});
vi.mock("../../src/lib/cast/cast-with-scf.js", async (original) => {
  loaded.cast++;
  return original();
});
vi.mock("mdast-util-compose", async (original) => {
  loaded.compose++;
  return original();
});
vi.mock("hast-util-compose", async (original) => {
  loaded.hast++;
  return original();
});
vi.mock("../../src/lib/function-cache.js", async (original) => {
  const module = await original<typeof import("../../src/lib/function-cache.js")>();
  const { importFromHost } = createRequire(import.meta.url)(
    "../context/hybrid-host-loader.mjs",
  ) as {
    importFromHost: (key: string) => Promise<unknown>;
  };

  return {
    ...module,
    getConstructedFunction(...args: Parameters<typeof module.getConstructedFunction>) {
      if (args[2] === "return import(specifier);")
        return (key: unknown) => importFromHost(String(key));
      return module.getConstructedFunction(...args);
    },
  };
});

const baseUrl = "https://content.example/article.mdx";
const childUrl = "https://content.example/child.mdx";

it("dispatches on supplied registries, including empty ones, and loads only selected infrastructure", async () => {
  const source = "# Root";
  for (const options of [undefined, { modules: undefined, sources: undefined }]) {
    const plain = await evaluate({ source, options });
    expect(plain.error).toBeUndefined();
  }

  expect(loaded).toEqual({ mrf: 0, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 });

  const resolved = await evaluate({ source, options: { modules: {} } });
  expect(resolved.error).toBeUndefined();
  expect(renderToStaticMarkup(resolved.content)).toBe("<h1>Root</h1>");

  expect(loaded).toEqual({ mrf: 1, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 });

  for (const modules of [undefined, {}]) {
    for (const sourcesCompilation of [undefined, "compile-once"] as const) {
      const result = await evaluate({
        source,
        options: { modules, sources: {}, sourcesCompilation },
      });
      expect(result.error).toBeUndefined();
      expect(renderToStaticMarkup(result.content)).toBe("<h1>Root</h1>");
    }
  }

  expect(loaded).toEqual({ mrf: 1, scf: 1, prepare: 1, cast: 0, compose: 0, hast: 0 });
  const inspectHast: Plugin<[], HastRoot> = () => (tree, file) => {
    expect(getSourceId(tree)).toBeUndefined();
    file.data.summary = "hast analysis";
  };

  const hastAnalyzed = await evaluate({
    source,
    options: {
      sources: {},
      vfileDataIntoScope: "summary",
      mdxOptions: { baseUrl, rehypePlugins: [operateOnlyInComposedAst(inspectHast)] },
    },
  });
  expect(hastAnalyzed.error).toBeUndefined();
  expect(hastAnalyzed.scope.summary).toBe("hast analysis");
  expect(loaded.cast).toBe(1);
  expect(loaded.hast).toBe(1);
  expect(loaded.compose).toBe(0);
  const inspect: Plugin<[], Root> = () => (tree, file) => {
    expect(getSourceId(tree)).toBeUndefined();
    file.data.summary = "analysis";
  };

  const analyzed = await evaluate({
    source,
    options: {
      sources: {},
      vfileDataIntoScope: "summary",
      mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(inspect)] },
    },
  });
  expect(analyzed.error).toBeUndefined();
  expect(analyzed.scope.summary).toBe("analysis");
  expect(loaded.cast).toBe(1);
  expect(loaded.compose).toBe(1);
  expect(loaded.hast).toBe(1);
});

it.each([
  [
    { sourcesCompilation: "compile-once" },
    '"sourcesCompilation" option requires the "sources" option',
  ],
  [
    { modules: {}, sourcesCompilation: "compile-per-occurrence" },
    '"sourcesCompilation" option requires the "sources" option',
  ],
  [
    { sources: {}, sourcesCompilation: "compile-per-occurence" as never },
    '"sourcesCompilation" option must be "compile-once" or "compile-per-occurrence"',
  ],
  [
    { disableNativeImportFallback: true },
    '"disableNativeImportFallback" option requires the "modules" or "sources" option',
  ],
] satisfies [EvaluateOptions, string][])(
  "rejects inconsistent options before compilation (%j)",
  async (options, message) => {
    const compile = vi.fn();
    const input = {
      source: "# Root",
      options: { ...options, mdxOptions: { remarkPlugins: [compile] } },
    };
    const result = await evaluate(input);
    expect(result.error?.message).toContain(message);
    expect(result.mod).toEqual({});
    await expect(MDXRemote(input)).rejects.toThrow(message);
    expect(compile).not.toHaveBeenCalled();
  },
);

it("checks conflicts without reading registry values and keeps own-key semantics", async () => {
  const read = vi.fn(() => {
    throw new Error("Registry value read");
  });
  const modules = Object.defineProperty({}, "shared", { get: read });
  const sources = Object.defineProperty({}, "shared", { get: read });
  const options = {
    modules,
    sources,
  };
  const result = await evaluate({ source: "# Root", options });
  expect(result.error?.message).toBe(
    '[source composition in mdx] The specifier "shared" cannot be defined in both "modules" and "sources".',
  );
  expect(read).not.toHaveBeenCalled();
  const inherited = Object.create({ shared: "not an own source" }) as Sources;
  const valid = await evaluate({
    source: "# Root",
    options: { ...options, sources: inherited },
  });
  expect(valid.error).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

const nonConflictingModules: (Modules | undefined)[] = [undefined, {}, { unrelated: {} }];
it.each(nonConflictingModules)(
  "does not enumerate raw sources when the modules registry has no conflicts (%j)",
  async (modules) => {
    const read = vi.fn(() => {
      throw new Error("Unused source read");
    });
    const sources: Sources = { [childUrl]: "# Child" };
    Object.defineProperty(sources, "unused", { get: read });
    const ownKeys = vi.spyOn(Object, "getOwnPropertyNames");

    try {
      const result = await evaluate({
        source: 'import Child from "./child.mdx";\n\n<Child />',
        options: {
          modules,
          sources,
          mdxOptions: { baseUrl },
        },
      });
      expect(result.error).toBeUndefined();
      expect(renderToStaticMarkup(result.content)).toBe("<h1>Child</h1>");
      expect(ownKeys.mock.calls.some(([registry]) => registry === sources)).toBe(false);
      expect(read).not.toHaveBeenCalled();
    } finally {
      ownKeys.mockRestore();
    }
  },
);

it("retains source-side key enumeration for proxy registries", async () => {
  const ownKeys = vi.fn(Reflect.ownKeys);
  const sources = new Proxy<Sources>({ unused: "# Unused" }, { ownKeys });
  const modules: Modules = { unrelated: {} };
  const result = await evaluate({
    source: "# Root",
    options: { modules, sources },
  });
  expect(result.error).toBeUndefined();
  expect(ownKeys).toHaveBeenCalledTimes(1);
});

it("does not enumerate modules without sources", async () => {
  const modules: Modules = { unrelated: {} };
  const ownKeys = vi.spyOn(Object, "getOwnPropertyNames");

  try {
    const result = await evaluate({
      source: "# Root",
      options: { modules },
    });
    expect(result.error).toBeUndefined();
    expect(ownKeys.mock.calls.some(([registry]) => registry === modules)).toBe(false);
  } finally {
    ownKeys.mockRestore();
  }
});

it("reports the first conflicting source key without reading either registry", async () => {
  const read = vi.fn(() => {
    throw new Error("Registry value read");
  });
  const modules = Object.defineProperties({}, { second: { get: read }, first: { get: read } });
  const sources = Object.defineProperties(
    { unrelated: "# Unused" },
    { first: { get: read }, second: { get: read } },
  );
  const options = {
    modules,
    sources,
  };
  const result = await evaluate({ source: "# Root", options });
  expect(result.error?.message).toBe(
    '[source composition in mdx] The specifier "first" cannot be defined in both "modules" and "sources".',
  );
  expect(read).not.toHaveBeenCalled();

  const inherited = Object.create(modules) as Modules;
  const valid = await evaluate({
    source: "# Root",
    options: { ...options, modules: inherited },
  });
  expect(valid.error).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

it("resolves native imports without modules unless the fallback is disabled", async () => {
  const sources = { [childUrl]: "# Child\n\n{label}" };
  const options = {
    sources,
    scope: { label: "inherited" },
    mdxOptions: { baseUrl },
  };
  const source =
    'import Child from "./child.mdx";\nimport { basename } from "node:path";\n\n{basename("/a/b")}\n\n<Child />';
  const result = await evaluate({ source, options });
  expect(result.error).toBeUndefined();
  expect(renderToStaticMarkup(result.content)).toContain("<h1>Child</h1>");
  expect(renderToStaticMarkup(result.content)).toContain("inherited");
  expect(renderToStaticMarkup(result.content)).toContain("b");

  const strictOptions = { ...options, disableNativeImportFallback: true };
  const strict = await evaluate({ source, options: strictOptions });
  expect(strict.error?.message).toBe(
    '[module resolution in mdx] Module "node:path" is not registered',
  );
  const nested = await evaluate({
    source: 'import Child from "./child.mdx";\n\n<Child />',
    options: { ...strictOptions, sources: { [childUrl]: 'import "node:path";' } },
  });
  expect(nested.error?.message).toContain('Module "node:path" is not registered');

  const missing = await evaluate({
    source: 'import "./absent.mjs";',
    options: { ...options, mdxOptions: { baseUrl: import.meta.url } },
  });
  expect(missing.error).toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
  const combined = await evaluate({
    source:
      'import Child from "./child.mdx";\nimport { value } from "application-module";\n\n{value}\n\n<Child />',
    options: {
      ...strictOptions,
      modules: { "application-module": { value: "preloaded" } },
    },
  });
  expect(combined.error).toBeUndefined();
  expect(renderToStaticMarkup(combined.content)).toContain("preloaded");
});

it("accepts exact bare and alias source keys with separate source identities", async () => {
  const ids: (string | undefined)[] = [];
  const inspect: Plugin<[], Root> = () => (tree) => {
    ids.push(...tree.children.map(getSourceId));
  };

  const sources = {
    "shared-note": "# Note",
    "@/Intro": 'import Note from "shared-note";\n\n# Intro\n\n<Note />',
  };
  expectTypeOf(sources).toMatchTypeOf<Sources>();
  expectTypeOf(sources).not.toMatchTypeOf<Modules>();
  const result = await evaluate({
    source: 'import Intro from "@/Intro";\n\n<Intro />',
    options: {
      sources,
      mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(inspect)] },
    },
  });
  expect(result.error).toBeUndefined();
  expect(ids).toEqual(["@/Intro", "shared-note"]);
  expect(renderToStaticMarkup(result.content)).toBe("<h1>Intro</h1>\n<h1>Note</h1>");
});

it("does not prepare invalid or dynamic-only raw sources and rejects raw strings as module namespaces", async () => {
  const invalid = await evaluate({
    source: 'import "./child.mdx";',
    options: {
      sources: { [childUrl]: {} as unknown as string },
      mdxOptions: { baseUrl },
    },
  });
  expect(invalid.error?.message).toContain("Expected a raw MDX source string");
  const invalidRegistry = await evaluate({
    source: "# Root",
    options: { sources: null as unknown as Sources },
  });
  expect(invalidRegistry.error?.message).toContain("Expected a registry of raw MDX sources");
  const invalidModules = await evaluate({
    source: "# Root",
    options: {
      sources: {},
      modules: null as unknown as Modules,
    },
  });
  expect(invalidModules.error?.message).toContain(
    "Expected a registry of preloaded namespaces",
  );
  const rawModule = await evaluate({
    source: 'import "raw";',
    options: { modules: { raw: "# Child" as unknown as object } },
  });
  expect(rawModule.error?.message).toContain("Expected a preloaded namespace");
  const read = vi.fn(() => "# Unreached");
  const deferred = await evaluate({
    source: 'export const load = () => import("./child.mdx");',
    options: {
      sources: Object.defineProperty({}, childUrl, { get: read }),
      mdxOptions: { baseUrl },
    },
  });
  expect(deferred.error).toBeUndefined();
  await expect((deferred.mod.load as () => Promise<unknown>)()).rejects.toThrow(
    "is not registered",
  );
  expect(read).not.toHaveBeenCalled();
});

it("routes disabled markers without CAST and runs active markers without and with sources", async () => {
  const transform = vi.fn();
  const plugin = vi.fn(() => transform);
  const wrapped = operateInComposedAst(plugin);
  const disabled = await evaluate({
    source: "# Root",
    options: { mdxOptions: { remarkPlugins: [[wrapped, false]] } },
  });
  expect(disabled.error).toBeUndefined();
  expect(plugin).not.toHaveBeenCalled();
  const mdxOptions = { remarkPlugins: [wrapped] };
  const active = await evaluate({ source: "# Root", options: { mdxOptions } });
  expect(active.error).toBeUndefined();
  expect(transform).toHaveBeenCalledTimes(1);
  transform.mockClear();
  const composed = await evaluate({ source: "# Root", options: { sources: {}, mdxOptions } });
  expect(composed.error).toBeUndefined();
  expect(transform).toHaveBeenCalledTimes(2);
});
