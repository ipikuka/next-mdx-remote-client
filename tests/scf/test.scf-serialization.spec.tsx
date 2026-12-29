/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, expectTypeOf, it, vi } from "vitest";

import { hydrate, MDXClient, MDXClientLazy, type Modules } from "../../src/csr/index.js";
import { serialize, type SerializeOptions, type Sources } from "../../src/csr/serialize.js";
import { evaluate } from "../../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ mrf: 0, scf: 0, compiler: 0 }));
vi.mock("../../src/csr/serialize-with-mrf.js", async (original) => {
  loaded.mrf++;
  return original();
});
vi.mock("../../src/csr/serialize-with-scf.js", async (original) => {
  loaded.scf++;
  return original();
});
const compiledKeys = vi.hoisted(() => [] as string[]);
vi.mock("../../src/lib/mrf/compile-with-mrf.js", async (original) => {
  loaded.compiler++;
  const module = await original<typeof import("../../src/lib/mrf/compile-with-mrf.js")>();

  return {
    ...module,
    compile(...args: Parameters<typeof module.compile>) {
      compiledKeys.push(String(args[1]?.mdxOptions?.baseUrl));
      return module.compile(...args);
    },
  };
});

const baseUrl = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const leaf = "https://content.example/leaf.mdx";

/** Serializes and crosses the JSON boundary, as page props do. */
async function serializeJson(source: string, options: SerializeOptions) {
  const result = await serialize({
    source,
    options: { sources: {}, mdxOptions: { baseUrl }, ...options },
  });
  if ("error" in result) throw new Error(result.error.message);
  return JSON.parse(JSON.stringify(result)) as typeof result;
}

function render(props: Parameters<typeof hydrate>[0]) {
  const { content, error } = hydrate(props);
  if (error) throw error;
  return renderToStaticMarkup(content);
}

it("loads only the selected serializer, and sources alone select SCF", async () => {
  const source = "# Root";
  const plain = await serialize({ source });
  expect(loaded).toEqual({ mrf: 0, scf: 0, compiler: 0 });

  const sourcesCompilation = "compile-per-occurrence";
  const error = await serialize({
    source: "---\ntitle: T\n---\n# Root",
    options: { sourcesCompilation, parseFrontmatter: true, enableModuleResolution: true },
  });
  expect("error" in error && error.error.message).toBe(
    '[source composition in mdx] The "sourcesCompilation" option requires the "sources" option.',
  );
  expect(error).toMatchObject({ frontmatter: { title: "T" }, scope: {} });
  expect(
    await serialize({ source, options: { sourcesCompilation, scope: { a: 1 } } }),
  ).toMatchObject({ scope: { a: 1 } });
  const misspelled = await serialize({
    source,
    options: { sources: {}, sourcesCompilation: "compile-per-occurence" as never },
  });
  expect("error" in misspelled && misspelled.error.message).toBe(
    '[source composition in mdx] The "sourcesCompilation" option must be "compile-once" or "compile-per-occurrence".',
  );
  expect(await serialize({ source, options: { sources: undefined } })).toEqual(plain);
  expect(loaded).toEqual({ mrf: 0, scf: 0, compiler: 0 });

  // A document without lookups carries no runner.
  for (const sourcesCompilation of [undefined, "compile-once"] as const) {
    const result = await serialize({
      source,
      options: { sources: {}, sourcesCompilation },
    });
    expect(result).toEqual(plain);
  }

  expect(loaded).toEqual({ mrf: 0, scf: 1, compiler: 1 });
  expectTypeOf<SerializeOptions["sources"]>().toEqualTypeOf<Sources | undefined>();
});

it("matches evaluate() for nested, shared and repeated sources in every sync client API", async () => {
  const source = `---
title: Root
---
import Note, { label } from "./note.mdx"
import Leaf from "./leaf.mdx"
export * from "./leaf.mdx"

# {frontmatter.title} {who} {label} {toc}

<Note extra="1" />

<Leaf />

<Note />`;
  const options = {
    parseFrontmatter: true,
    scope: { who: "me" },
    vfileDataIntoScope: "toc",
    sources: {
      [note]: `---
title: Note
---
import Leaf, { id } from "/leaf.mdx"

export const label = "note:" + id

## {frontmatter.title} {who} {toc} {props.extra}

<Box>**bold**</Box>

<Leaf />`,
      [leaf]: "export const id = 'leaf'\n\n{String(frontmatter.title)} *{who}*",
      "https://content.example/unused.mdx": "<Broken",
    },
    mdxOptions: {
      baseUrl,
      remarkPlugins: [
        () => (_: unknown, file: { data: Record<string, unknown> }) => {
          file.data.toc = file.data.matter ? "toc" : "none";
        },
      ],
    },
  };
  const components = {
    Box: ({ children }: { children?: React.ReactNode }) => <section>{children}</section>,
    em: "i" as const,
  };

  const expected = await evaluate({
    source,
    options: { ...options, scope: { who: "me" } },
    components,
  });
  expect(expected.error).toBeUndefined();
  const html = renderToStaticMarkup(expected.content);
  expect(html).toContain("<h2>Note me toc 1</h2>");

  compiledKeys.length = 0;
  const serialized = await serializeJson(source, { ...options, scope: { who: "me" } });
  expect(compiledKeys).toEqual([baseUrl, note, leaf]);
  expect(Object.keys(serialized)).toEqual(["compiledSource", "frontmatter", "scope"]);
  expect(serialized.scope).toEqual({ who: "me", toc: "toc" });

  const props = { ...serialized, components };
  expect(render(props)).toBe(html);
  expect(renderToStaticMarkup(<MDXClient {...props} />)).toBe(html);
  expect(renderToStaticMarkup(<MDXClientLazy {...props} />)).toBe(`<div>${html}</div>`);
  const { mod } = hydrate(props);
  expect(mod).toMatchObject({ id: "leaf" });
  expect(mod.default).toBeTypeOf("function");
});

it("uses the scope supplied at execution in the root and its children", async () => {
  const serialized = await serializeJson(
    'import Note from "./note.mdx"\n\n{who} {added}\n\n<Note />',
    { scope: { who: "server" }, sources: { [note]: "{who} {added}" } },
  );
  const html = render({ ...serialized, scope: { who: "client", added: "new" } });
  expect(html.match(/client/g)).toHaveLength(2);
  expect(html.match(/new/g)).toHaveLength(2);
  expect(() => render(serialized)).toThrow("added is not defined");
});

it("keeps scope names apart from the runner and gives a scope frontmatter precedence", async () => {
  const scope = {
    Map: "Map",
    Object: "Object",
    JSON: "JSON",
    URL: "URL",
    host: "host",
    namespaces: "namespaces",
    root: "root",
    frontmatter: { title: "Scope" },
  };
  const text = "{Map} {Object} {JSON} {URL} {host} {namespaces} {root} {frontmatter.title}";
  const source = `import Note from "./note.mdx"\n\n- ${text}\n\n<Note />`;
  const options = {
    parseFrontmatter: true,
    scope,
    sources: { [note]: `---\ntitle: Note\n---\n- ${text}` },
  };
  const expected = await evaluate({
    source,
    options: { ...options, mdxOptions: { baseUrl } },
  });
  expect(expected.error).toBeUndefined();
  const html = render(await serializeJson(source, options));
  expect(html).toBe(renderToStaticMarkup(expected.content));
  expect(
    html.match(/Map\s*Object\s*JSON\s*URL\s*host\s*namespaces\s*root\s*Scope/g),
  ).toHaveLength(2);
});

it("resolves client modules in every document only with MRF", async () => {
  const source =
    'import Note from "./note.mdx"\nimport { up } from "pkg"\n\n<Note /> {up("r")}';
  const sources = { [note]: 'import { up } from "pkg"\n\n{up("n")}' };
  const modules: Modules = { pkg: { up: (value: string) => value.toUpperCase() } };

  const missing = await serialize({
    source,
    options: { sources, mdxOptions: { baseUrl } },
  });
  expect("error" in missing && missing.error.message).toBe(
    '[source composition in mdx] Module "pkg" is not registered in "sources". If it is an MDX document, add its text to "sources". Otherwise, set "enableModuleResolution" to true and supply it through "modules" at execution.',
  );

  const serialized = await serializeJson(source, { enableModuleResolution: true, sources });
  const html = render({ ...serialized, modules });
  expect(html).toContain("N");
  expect(html).toContain("R");
  expect(hydrate(serialized).error?.message).toContain("No module registry supplied");
  expect(hydrate({ ...serialized, modules: {} }).error?.message).toContain(
    'Module "pkg" is not registered',
  );
  expect(hydrate({ ...serialized, modules: { pkg: {} } }).error?.message).toContain(
    '"up" is not registered for module "pkg"',
  );
  expect(hydrate({ ...serialized, modules: { ...modules, [note]: {} } }).error?.message).toBe(
    `[source composition in mdx] The specifier "${note}" cannot be defined in both "modules" and "sources".`,
  );
});

it("validates bindings of raw sources and creates namespaces per execution", async () => {
  const sources = { [note]: "export const state = {}" };
  const invalid = await serializeJson('import { nope } from "./note.mdx"', { sources });
  expect(hydrate(invalid).error?.message).toBe(
    `[module resolution in mdx] "nope" is not registered for module "${note}"`,
  );
  const valid = await serializeJson('export { state } from "./note.mdx"', { sources });
  const first = hydrate(valid).mod.state;
  expect(first).toEqual({});
  expect(hydrate(valid).mod.state).not.toBe(first);
});

it("resolves dynamic imports to prepared sources and client modules", async () => {
  const source = `import * as ns from "./note.mdx"

export const same = async () => (await import("./note.mdx")) === ns
export const load = (key) => import(key)`;
  const sources = { [note]: "hello", [leaf]: "never prepared" };

  const closed = hydrate({ ...(await serializeJson(source, { sources })), modules: { a: {} } });
  await expect((closed.mod.same as () => Promise<boolean>)()).resolves.toBe(true);
  const load = closed.mod.load as (key: unknown) => Promise<unknown>;
  for (const key of ["a", "./leaf.mdx"]) {
    await expect(load(key)).rejects.toThrow(
      `[source composition in mdx] Module ${JSON.stringify(key)} is not registered`,
    );
  }

  await expect(load(Symbol("key"))).rejects.toThrow(TypeError);

  const namespace = {};
  const open = hydrate({
    ...(await serializeJson(source, { enableModuleResolution: true, sources })),
    modules: { "https://content.example/b": namespace },
  });
  const loadOpen = open.mod.load as (key: unknown) => Promise<unknown>;
  await expect(loadOpen("./b")).resolves.toBe(namespace);
  await expect(loadOpen("./leaf.mdx")).rejects.toThrow(`"${leaf}" is not registered`);
  await expect(loadOpen(note)).resolves.toHaveProperty("default");
});

it("bundles a lookup without raw sources and leaves removed imports out", async () => {
  const dynamic = await serializeJson('export const load = () => import("pkg")', {});
  await expect((hydrate(dynamic).mod.load as () => Promise<unknown>)()).rejects.toThrow(
    '[source composition in mdx] Module "pkg" is not registered',
  );
  const removed = await serializeJson('import "pkg"\n\nexport const a = 1\n\nhello', {
    disableImports: true,
    disableExports: true,
  });
  expect(hydrate(removed).mod).not.toHaveProperty("a");
  expect(render(removed)).toBe("<p>hello</p>");
});

it("supports alias keys relative to the root base", async () => {
  const serialized = await serializeJson('import Note from "@/note"\n\n<Note />', {
    sources: { "@/note": 'import Leaf from "./leaf.mdx"\n\n<Leaf />', [leaf]: "leaf" },
  });
  expect(render(serialized)).toBe("<p>leaf</p>");
});

it.each<[string, string, SerializeOptions, string]>([
  [
    "invalid registry",
    "x",
    { sources: [] as unknown as Sources },
    "Expected a registry of raw",
  ],
  [
    "invalid entry",
    'import "./note.mdx"',
    { sources: { [note]: {} } as unknown as Sources },
    `Expected a raw MDX source string for "${note}"`,
  ],
  [
    "missing base",
    'import "note"',
    { sources: { note: "x" }, mdxOptions: {} },
    'A valid mdxOptions.baseUrl is required to prepare MDX source "note"',
  ],
  [
    "invalid base",
    'import "note"',
    { sources: { note: "x" }, mdxOptions: { baseUrl: "invalid" } },
    'A valid mdxOptions.baseUrl is required to prepare MDX source "note"',
  ],
  [
    "non-canonical key",
    'import "https://content.example"',
    { sources: { "https://content.example": "x" } },
    'Expected a canonical URL for MDX source key "https://content.example"',
  ],
  [
    "cycle",
    'import "./note.mdx"',
    { sources: { [note]: 'import "./leaf.mdx"', [leaf]: 'import "./note.mdx"' } },
    `Circular MDX dependency: ${note} -> ${leaf} -> ${note}`,
  ],
  [
    "cycle through the root",
    'import "./note.mdx"',
    { sources: { [note]: 'import "./article.mdx"' } },
    `Circular MDX dependency: ${baseUrl} -> ${note} -> ${baseUrl}`,
  ],
  [
    "compile error in a child",
    'import "./note.mdx"',
    { sources: { [note]: "<Broken" } },
    "error compiling MDX",
  ],
  [
    "reserved scope name",
    'import "./note.mdx"',
    { sources: { [note]: "x" }, scope: { runMdxOptions: 1 } },
    'Scope conflicts with the internal runtime argument: "runMdxOptions"',
  ],
])("reports during serialization: %s", async (_, source, options, message) => {
  const result = await serialize({
    source,
    options: { sources: {}, mdxOptions: { baseUrl }, ...options },
  });
  expect("error" in result && result.error.message).toContain(message);
});

it("reports child runtime errors and authored await during execution", async () => {
  const failing = await serializeJson('import "./note.mdx"', {
    sources: { [note]: "export const a = (() => { throw new Error('child failed') })()" },
  });
  expect(hydrate(failing).error?.message).toBe("child failed");
  const awaiting = await serializeJson('import "./note.mdx"', {
    sources: { [note]: "export const a = await 1" },
  });
  expect(hydrate(awaiting).error).toBeInstanceOf(SyntaxError);
});
