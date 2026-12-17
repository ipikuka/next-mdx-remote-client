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
  getNodeDocumentId,
  MDXRemote,
  operateInComposedAst,
  operateOnlyInComposedAst,
  type EvaluateOptions,
  type Modules,
  type Sources,
} from "../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ mrf: 0, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 }));
vi.mock("../src/rsc/evaluate-with-module-resolution.js", async (original) => {
  loaded.mrf++;
  return original();
});
vi.mock("../src/rsc/evaluate-with-source-composition.js", async (original) => {
  loaded.scf++;
  return original();
});
vi.mock("../src/rsc/prepare-raw-mdx-modules.js", async (original) => {
  loaded.prepare++;
  return original();
});
vi.mock("../src/lib/source-composition/composed-ast.js", async (original) => {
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
vi.mock("../src/lib/function-cache.js", async (original) => {
  const module = await original<typeof import("../src/lib/function-cache.js")>();
  const { importFromHost } = createRequire(import.meta.url)(
    "./context/hybrid-host-loader.mjs",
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

it("dispatches explicitly, loads only selected infrastructure and treats omitted registries as empty", async () => {
  const source = "# Root";
  const plain = await evaluate({ source });
  expect(plain.error).toBeUndefined();
  expect(loaded).toEqual({ mrf: 0, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 });

  for (const modules of [undefined, {}]) {
    const result = await evaluate({
      source,
      options: { enableModuleResolution: true, modules },
    });
    expect(result.error).toBeUndefined();
    expect(renderToStaticMarkup(result.content)).toBe("<h1>Root</h1>");
  }
  expect(loaded).toEqual({ mrf: 1, scf: 0, prepare: 0, cast: 0, compose: 0, hast: 0 });

  for (const sources of [undefined, {}]) {
    for (const enableModuleResolution of [false, true]) {
      const result = await evaluate({
        source,
        options: {
          enableModuleResolution,
          enableSourceComposition: true,
          sources,
          enableComposedAst: true,
        },
      });
      expect(result.error).toBeUndefined();
      expect(renderToStaticMarkup(result.content)).toBe("<h1>Root</h1>");
    }
  }
  expect(loaded).toEqual({ mrf: 1, scf: 1, prepare: 1, cast: 0, compose: 0, hast: 0 });
  const inspectHast: Plugin<[], HastRoot> = () => (tree, file) => {
    expect(getNodeDocumentId(tree)).toBeUndefined();
    file.data.summary = "hast analysis";
  };
  const hastAnalyzed = await evaluate({
    source,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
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
    expect(getNodeDocumentId(tree)).toBeUndefined();
    file.data.summary = "analysis";
  };
  const analyzed = await evaluate({
    source,
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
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
  [{ modules: {} }, '"modules" option requires "enableModuleResolution"'],
  [{ sources: {} }, '"sources" option requires "enableSourceComposition"'],
  [
    { enableComposedAst: true },
    '"enableComposedAst" option requires "enableSourceComposition"',
  ],
  [
    { enableModuleResolution: true, enableComposedAst: true },
    '"enableComposedAst" option requires "enableSourceComposition"',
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
    enableModuleResolution: true,
    enableSourceComposition: true,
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
          enableModuleResolution: true,
          enableSourceComposition: true,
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
    options: { enableModuleResolution: true, enableSourceComposition: true, modules, sources },
  });
  expect(result.error).toBeUndefined();
  expect(ownKeys).toHaveBeenCalledTimes(1);
});

it("does not enumerate modules when the sources registry is omitted", async () => {
  const modules: Modules = { unrelated: {} };
  const ownKeys = vi.spyOn(Object, "getOwnPropertyNames");
  try {
    const result = await evaluate({
      source: "# Root",
      options: { enableModuleResolution: true, enableSourceComposition: true, modules },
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
    enableModuleResolution: true,
    enableSourceComposition: true,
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

it("resolves SCF-only native imports without enabling the modules registry", async () => {
  const sources = { [childUrl]: "# Child\n\n{label}" };
  const options = {
    enableSourceComposition: true,
    sources,
    scope: { label: "inherited" },
    mdxOptions: { baseUrl },
    // This is an MRF option, not a SCF-only native-import switch.
    nativeModuleImportFallback: false,
  };
  const result = await evaluate({
    source:
      'import Child from "./child.mdx";\nimport { basename } from "node:path";\n\n{basename("/a/b")}\n\n<Child />',
    options,
  });
  expect(result.error).toBeUndefined();
  expect(renderToStaticMarkup(result.content)).toContain("<h1>Child</h1>");
  expect(renderToStaticMarkup(result.content)).toContain("inherited");
  expect(renderToStaticMarkup(result.content)).toContain("b");
  const missing = await evaluate({
    source: 'import "./absent.mjs";',
    options: { ...options, mdxOptions: { baseUrl: import.meta.url } },
  });
  expect(missing.error).toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
  const combined = await evaluate({
    source:
      'import Child from "./child.mdx";\nimport { value } from "application-module";\n\n{value}\n\n<Child />',
    options: {
      ...options,
      enableModuleResolution: true,
      modules: { "application-module": { value: "preloaded" } },
    },
  });
  expect(combined.error).toBeUndefined();
  expect(renderToStaticMarkup(combined.content)).toContain("preloaded");
});

it("accepts exact bare and alias source keys with separate document identities", async () => {
  const ids: (string | undefined)[] = [];
  const inspect: Plugin<[], Root> = () => (tree) => {
    ids.push(...tree.children.map(getNodeDocumentId));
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
      enableSourceComposition: true,
      enableComposedAst: true,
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
      enableSourceComposition: true,
      sources: { [childUrl]: {} as unknown as string },
      mdxOptions: { baseUrl },
    },
  });
  expect(invalid.error?.message).toContain("Expected a raw MDX source string");
  const invalidRegistry = await evaluate({
    source: "# Root",
    options: { enableSourceComposition: true, sources: null as unknown as Sources },
  });
  expect(invalidRegistry.error?.message).toContain("Expected a registry of raw MDX sources");
  const invalidModules = await evaluate({
    source: "# Root",
    options: {
      enableSourceComposition: true,
      enableModuleResolution: true,
      modules: null as unknown as Modules,
    },
  });
  expect(invalidModules.error?.message).toContain(
    "Expected a registry of preloaded namespaces",
  );
  const rawModule = await evaluate({
    source: 'import "raw";',
    options: { enableModuleResolution: true, modules: { raw: "# Child" as unknown as object } },
  });
  expect(rawModule.error?.message).toContain("Expected a preloaded namespace");
  const read = vi.fn(() => "# Unreached");
  const deferred = await evaluate({
    source: 'export const load = () => import("./child.mdx");',
    options: {
      enableSourceComposition: true,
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

it("routes disabled markers without CAST and rejects active markers in SCF without CAST", async () => {
  const plugin = vi.fn();
  const wrapped = operateInComposedAst(plugin);
  const disabled = await evaluate({
    source: "# Root",
    options: { mdxOptions: { remarkPlugins: [[wrapped, false]] } },
  });
  expect(disabled.error).toBeUndefined();
  const active = await evaluate({
    source: "# Root",
    options: { enableSourceComposition: true, mdxOptions: { remarkPlugins: [wrapped] } },
  });
  expect(active.error?.message).toContain("requires enableComposedAst");
  expect(plugin).not.toHaveBeenCalled();
});
