/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import process from "node:process";
import type { Program } from "estree-jsx";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { evaluate, MDXRemote, type EvaluateOptions } from "../../src/rsc/index.js";

const calls = vi.hoisted(() => ({ constructions: 0, loads: [] as string[] }));
const noteSymbol = Symbol.for("nmrc.tests.hybrid.note");

vi.mock("../../src/lib/function-cache.js", async (load) => {
  const original = await load<typeof import("../../src/lib/function-cache.js")>();
  // Vitest's transformed functions lack a native import callback in this project.
  const { importFromHost } = createRequire(import.meta.url)(
    "../context/hybrid-host-loader.mjs",
  ) as {
    importFromHost: (key: string) => Promise<unknown>;
  };

  return {
    ...original,
    getConstructedFunction(...args: Parameters<typeof original.getConstructedFunction>) {
      const fn = original.getConstructedFunction(...args);
      if (args[2] !== "return import(specifier);") return fn;
      calls.constructions++;
      return (key: unknown) => {
        calls.loads.push(String(key));
        return importFromHost(String(key));
      };
    },
  };
});

afterEach(() => {
  calls.constructions = 0;
  calls.loads.length = 0;
  Reflect.deleteProperty(process, noteSymbol);
});

const baseUrl = new URL("./page.mdx", import.meta.url);
const native = "../context/hybrid-native.mjs";
const fixture = (tag: string) => `${native}?${tag}`;
const key = (specifier: string) => new URL(specifier, baseUrl).href;
const deferred = (specifier: string) =>
  `export const load = () => import(${JSON.stringify(specifier)});`;
const load = (mod: Record<string, unknown>) => (mod.load as () => Promise<unknown>)();

function evaluateMdx(source: string, options: EvaluateOptions = {}) {
  return evaluate({
    source,
    options: { modules: {}, mdxOptions: { baseUrl }, ...options },
  });
}

it("uses native built-ins without a base for default and explicit fallback", async () => {
  const source = 'import { basename } from "node:path";\n\n{basename("/a/b")}';
  const result = await evaluate({
    source,
    options: { modules: {} },
  });
  expect(result.error).toBeUndefined();
  expect(renderToStaticMarkup(result.content)).toBe("b");
  const content = await MDXRemote({
    source,
    options: { modules: {}, disableNativeImportFallback: false },
  });
  expect(renderToStaticMarkup(content)).toBe("b");
  const strict = await evaluate({
    source,
    options: { modules: {}, disableNativeImportFallback: true },
  });
  expect(strict.error?.message).toBe(
    '[module resolution in mdx] Module "node:path" is not registered',
  );
  expect(calls.loads).toEqual(["node:path", "node:path"]);
});

it.each([
  ['import { basename as unused } from "node:path";', {}, '"basename" is not registered'],
  ['import unused from "node:path";', {}, '"default" is not registered'],
  [
    'export { basename as alias } from "node:path";',
    Object.create({ basename: () => "inherited" }) as object,
    '"basename" is not registered',
  ],
  ['import * as path from "node:path";', null, "Expected a preloaded namespace"],
])("preserves registry authority for %s", async (source, entry, message) => {
  const result = await evaluateMdx(source, { modules: { "node:path": entry as object } });
  expect(result.error?.message).toContain(message);
  expect(calls.loads).toEqual([]);
});

it("uses own undefined bindings and the original namespace, with no await on a registry hit", async () => {
  const namespace = Object.freeze({ basename: undefined });
  const modules = Object.freeze({ "node:path": namespace });
  const trace: string[] = [];
  const result = await evaluateMdx(
    'export const before = note();\nimport { basename as bound } from "node:path";\nimport * as ns from "node:path";\nexport { bound, ns };\nexport const after = finish();',
    {
      modules,
      scope: {
        note() {
          trace.push("before");
          queueMicrotask(() => trace.push("microtask"));
        },
        finish: () => trace.push("after"),
      },
    },
  );
  expect(result.error).toBeUndefined();
  expect(result.mod.ns).toBe(namespace);
  expect(result.mod).toHaveProperty("bound", undefined);
  expect(trace).toEqual(["before", "after", "microtask"]);
  expect(Object.keys(modules)).toEqual(["node:path"]);
  expect(calls.constructions).toBe(0);
  const inherited = Object.create({ "node:path": {} }) as Record<string, object>;
  const fallback = await evaluateMdx('export { basename } from "node:path";', {
    modules: inherited,
  });
  expect(fallback.mod.basename).toBeTypeOf("function");
});

it("awaits native top-level effects in document order and reuses the native namespace", async () => {
  const path = fixture("ordered");
  const trace: string[] = [];
  Object.defineProperty(process, noteSymbol, {
    configurable: true,
    value: (item: string) => trace.push(item),
  });
  const result = await evaluateMdx(
    `export const before = note("root:before");\nimport * as a from ${JSON.stringify(path)};\nimport * as b from ${JSON.stringify(path)};\nexport { a, b };\nexport const after = note("root:after");`,
    { scope: { note: (item: string) => trace.push(item) } },
  );
  expect(result.error).toBeUndefined();
  expect(result.mod.a).toBe(result.mod.b);
  expect(result.mod.a).toHaveProperty("then", undefined);
  expect(trace).toEqual(["root:before", "native:start", "native:end", "root:after"]);
  expect(calls.constructions).toBe(1);
  expect(calls.loads).toEqual([key(path), key(path)]);
});

it("preserves authored and MR11 failures before later native misses", async () => {
  const failed = new Error("Authored failure");
  const authored = await evaluateMdx(
    `export const value = fail();\nimport ${JSON.stringify(fixture("unreached"))};`,
    {
      scope: {
        fail() {
          throw failed;
        },
      },
    },
  );
  expect(authored.error).toBe(failed);
  const missing = await evaluateMdx(
    'import { absent } from "node:path";\nimport "./unreachable.mjs";',
    {
      modules: { "node:path": {} },
    },
  );
  expect(missing.error?.message).toBe(
    '[module resolution in mdx] "absent" is not registered for module "node:path"',
  );
  expect(calls.loads).toEqual([]);
});

it("keeps native binding, wildcard, explicit and layout re-export behavior", async () => {
  const source = `export { default, double as twice } from ${JSON.stringify(fixture("layout"))};
export * from "data:text/javascript,export const star = 7;";

# Native layout`;
  const result = await evaluateMdx(source);
  expect(result.error).toBeUndefined();
  expect(result.mod.twice).toBeTypeOf("function");
  expect(result.mod.star).toBe(7);
  expect(renderToStaticMarkup(result.content)).toBe("<main><h1>Native layout</h1></main>");
});

describe.each([
  ["MRF", { modules: {} }],
  ["SCF", { sources: {} }],
  ["SICF", { sources: {}, sourcesCompilation: "compile-per-occurrence" }],
] satisfies [string, EvaluateOptions][])("a missing native export in %s", (_, feature) => {
  const run = (source: string, options: EvaluateOptions = {}) =>
    evaluate({ source, options: { ...feature, mdxOptions: { baseUrl }, ...options } });
  const module = JSON.stringify(fixture("missing"));
  const missing = `[module resolution in mdx] Module ${JSON.stringify(key(fixture("missing")))} has no `;

  it.each([
    ["an import", `import { double, doubel } from ${module}`],
    ["an unused renamed import", `import { doubel as twice } from ${module}`],
    ["a re-export", `export { doubel } from ${module}`],
  ])("is an error for %s", async (_name, source) => {
    const { error } = await run(source);
    expect(error?.message).toBe(`${missing}export named "doubel"`);
  });

  it("names a missing default export", async () => {
    const { error } = await run('import value from "data:text/javascript,export const a = 1"');
    expect(error?.message).toBe(
      '[module resolution in mdx] Module "data:text/javascript,export const a = 1" has no default export',
    );
  });

  it("does not check a namespace or a dynamic import", async () => {
    const { error, mod } = await run(
      `import * as all from ${module}\n\nexport const value = all.doubel\n\n${deferred(fixture("missing"))}`,
    );
    expect(error).toBeUndefined();
    expect(mod.value).toBeUndefined();
    await expect(load(mod)).resolves.not.toHaveProperty("doubel");
  });

  it("accepts an export with the value undefined", async () => {
    const { error } = await run(
      'import { a } from "data:text/javascript,export const a = undefined"',
    );
    expect(error).toBeUndefined();
  });

  it("is an error for an import that a recma plugin adds", async () => {
    const addImport = () => (tree: Program) => {
      tree.body.unshift({
        type: "ImportDeclaration",
        source: { type: "Literal", value: fixture("missing") },
        specifiers: [
          {
            type: "ImportSpecifier",
            imported: { type: "Identifier", name: "doubel" },
            local: { type: "Identifier", name: "twice" },
          },
        ],
        attributes: [],
      });
    };
    const { error } = await run("text", {
      mdxOptions: { baseUrl, recmaPlugins: [addImport] },
    });
    expect(error?.message).toBe(`${missing}export named "doubel"`);
  });
});

it("preserves native callable then assimilation for static and dynamic requests", async () => {
  const specifier =
    "data:text/javascript,export function then(resolve){resolve('assimilated')}";
  const result = await evaluateMdx(
    `import * as transformed from ${JSON.stringify(specifier)};\nexport { transformed };\n${deferred(specifier)}`,
  );
  expect(result.error).toBeUndefined();
  expect(result.mod.transformed).toBe("assimilated");
  await expect(load(result.mod)).resolves.toBe("assimilated");
});

it("lowers late mixed and side-effect imports with ordered native fallback", async () => {
  const source = 'export const value = method("/a/b");\nexport const selected = namespace;';
  const result = await evaluateMdx(source, {
    mdxOptions: {
      baseUrl,
      recmaPlugins: [
        () => (tree: Program) => {
          tree.body.unshift(
            {
              type: "ImportDeclaration",
              source: { type: "Literal", value: "node:path" },
              attributes: [],
              specifiers: [
                {
                  type: "ImportDefaultSpecifier",
                  local: { type: "Identifier", name: "namespace" },
                },
                {
                  type: "ImportSpecifier",
                  local: { type: "Identifier", name: "method" },
                  imported: { type: "Identifier", name: "basename" },
                },
              ],
            },
            {
              type: "ImportDeclaration",
              source: { type: "Literal", value: fixture("side-effect") },
              attributes: [],
              specifiers: [],
            },
          );
        },
      ],
    },
  });
  expect(result.error).toBeUndefined();
  expect(result.mod.value).toBe("b");
  expect(calls.loads).toEqual(["node:path", key(fixture("side-effect"))]);
});

it("defers dynamic misses, shares native namespace identity and normalizes a value once", async () => {
  const path = fixture("deferred");
  const result = await evaluateMdx("export const load = key => import(key);");
  expect(result.error).toBeUndefined();
  expect(calls.constructions).toBe(0);
  const invoke = result.mod.load as (value: unknown) => Promise<unknown>;
  const coerce = vi.fn(() => path);
  const a = await invoke({ toString: coerce });
  expect(coerce).toHaveBeenCalledOnce();
  expect(await invoke(path)).toBe(a);
  expect(calls.constructions).toBe(1);
  const bad = invoke("./missing-native.mjs");
  expect(bad).toBeInstanceOf(Promise);
  await expect(bad).rejects.toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
  await expect(invoke("../context/hybrid-failure.mjs")).rejects.toThrow(
    "Native module initialization failed",
  );
});

it("does not fall back for present dynamic entries or initialize a loader for plain MDX", async () => {
  const plain = await evaluateMdx("# Plain");
  expect(plain.error).toBeUndefined();
  const first = await evaluateMdx(deferred("node:path"), { modules: { "node:path": [] } });
  await expect(load(first.mod)).rejects.toThrow("Expected a preloaded namespace");
  const absolute = key(native);
  const raw = await evaluateMdx(deferred(absolute), {
    sources: { [absolute]: "# Raw MDX" },
  });
  await expect(load(raw.mod)).rejects.toThrow(
    `Module ${JSON.stringify(absolute)} is not registered`,
  );
  const strict = await evaluateMdx(deferred("node:path"), {
    disableNativeImportFallback: true,
  });
  await expect(load(strict.mod)).rejects.toThrow('Module "node:path" is not registered');
  const invalidBase = await evaluateMdx(deferred("./relative.mjs"), { mdxOptions: undefined });
  expect(invalidBase.error).toBeUndefined();
  await expect(load(invalidBase.mod)).rejects.toThrow("A valid mdxOptions.baseUrl is required");
  expect(calls.constructions).toBe(0);
});

it("prepares nested raw MDX with its own base and shares the child namespace", async () => {
  const child = key("../context/partial.mdx");
  const leaf = key("../context/leaf.mdx");
  const namespace = { label: "registered" };
  const sources = Object.freeze({
    [child]: 'import * as next from "./leaf.mdx";\nexport { next };',
    [leaf]:
      'import { double } from "./hybrid-native.mjs?child";\nexport { label } from "local";\nexport const value = double(7);',
  });
  const modules = { local: namespace };
  const source =
    'import * as parent from "../context/partial.mdx";\nimport * as shared from "../context/leaf.mdx";\nexport { parent, shared };';
  const result = await evaluateMdx(source, { sources, modules });
  expect(result.error).toBeUndefined();
  expect(result.mod.parent).toHaveProperty("next", result.mod.shared);
  expect(result.mod.shared).toMatchObject({ label: "registered", value: 14 });
  expect(calls.loads).toEqual([key(fixture("child"))]);

  const broken = await evaluateMdx(source, {
    modules,
    sources: { ...sources, [leaf]: 'import "./unknown.mjs";' },
  });
  expect(broken.error).toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
  const cycle = await evaluateMdx(source, {
    modules,
    sources: { ...sources, [leaf]: 'import "./partial.mdx";' },
  });
  expect(cycle.error?.message).toContain("Circular MDX dependency");
});

it("keeps removed imports, surviving re-exports and dynamic lookups registry-only with disableImports", async () => {
  const options = { disableImports: true, disableNativeImportFallback: false };
  const source = 'import "missing-package";\nexport { value } from "node:path";';
  const registered = await evaluateMdx(source, {
    ...options,
    modules: { "node:path": { value: 7 } },
  });
  expect(registered.error).toBeUndefined();
  expect(registered.mod.value).toBe(7);
  const missing = await evaluateMdx(source, options);
  expect(missing.error?.message).toContain('Module "node:path" is not registered');
  const dynamic = await evaluateMdx(deferred("node:path"), options);
  await expect(load(dynamic.mod)).rejects.toThrow('Module "node:path" is not registered');
  const namespace = { value: 7 };
  const provided = await evaluateMdx(deferred("node:path"), {
    ...options,
    modules: { "node:path": namespace },
  });
  await expect(load(provided.mod)).resolves.toBe(namespace);
  const raw = key("../context/re-export.mdx");
  const child = await evaluateMdx('export { value } from "../context/re-export.mdx";', {
    ...options,
    sources: { [raw]: 'export { double as value } from "./hybrid-native.mjs";' },
  });
  expect(child.error?.message).toContain(
    `Module ${JSON.stringify(key(native))} is not registered`,
  );
  const authored = await evaluateMdx("export const value = await Promise.resolve(7);", options);
  expect(authored.error).toBeInstanceOf(SyntaxError);
  expect(calls.constructions).toBe(0);
});
