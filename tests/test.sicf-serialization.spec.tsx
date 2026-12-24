/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Program } from "estree-jsx";
import type { Root as HastRoot } from "hast";
import type { Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { expect, expectTypeOf, it, vi } from "vitest";

import { hydrate, MDXClient, MDXClientLazy } from "../src/csr/index.js";
import {
  getSourceInstance,
  operateInComposedAst,
  operateOnlyInComposedAst,
  serialize,
  type SerializeOptions,
  type SourceInstance,
} from "../src/csr/serialize.js";
import * as rsc from "../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ scf: 0, sicf: 0, cast: 0, mdast: 0, hast: 0 }));
vi.mock("../src/csr/serialize-with-scf.js", async (original) => {
  loaded.scf++;
  return original();
});
vi.mock("../src/csr/serialize-with-sicf.js", async (original) => {
  loaded.sicf++;
  return original();
});
vi.mock("../src/lib/cast/cast-with-sicf.js", async (original) => {
  loaded.cast++;
  return original();
});
vi.mock("mdast-util-compose", async (original) => {
  loaded.mdast++;
  return original();
});
vi.mock("hast-util-compose", async (original) => {
  loaded.hast++;
  return original();
});

const base = "https://content.example/";
const baseUrl = `${base}article.mdx`;
const note = `${base}note.mdx`;
const leaf = `${base}leaf.mdx`;

function walk<T extends { type: string }>(node: T, visitor: (node: T) => void): void {
  visitor(node);
  if ("children" in node) for (const child of node.children as T[]) walk(child, visitor);
}

const slug: Plugin<[], HastRoot> = () => (tree) => {
  walk<HastRoot | HastRoot["children"][number]>(tree, (node) => {
    if (node.type !== "element" || !/^h[1-6]$/.test(node.tagName)) return;
    const zone = getSourceInstance(node);
    const parent = zone?.parent && `${zone.parent.instanceId}.`;
    node.properties.id = `${parent ?? ""}${zone?.instanceId ?? "root"}`;
  });
};

const hastToc: Plugin<[], HastRoot> = () => (tree, file) => {
  const toc: unknown[] = [];
  walk<HastRoot | HastRoot["children"][number]>(tree, (node) => {
    if (node.type === "element" && node.properties.id) toc.push(node.properties.id);
  });
  file.data.hastToc = toc;
};

const mdastToc: Plugin<[], Root> = () => (tree, file) => {
  const toc: string[] = [];
  walk<Root | Root["children"][number]>(tree, (node) => {
    if (node.type === "heading") toc.push(getSourceInstance(node)?.instanceId ?? "root");
  });
  file.data.toc = toc;
};

/** Serializes and crosses the JSON boundary, as page props do. */
async function serializeJson(source: string, options: SerializeOptions) {
  const result = await serialize({
    source,
    options: {
      sources: {},
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: { baseUrl, rehypePlugins: [slug] },
      ...options,
    },
  });
  if ("error" in result) throw new Error(result.error.message);
  return JSON.parse(JSON.stringify(result)) as typeof result;
}

async function errorOf(source: string, options: SerializeOptions) {
  const result = await serialize({
    source,
    options: {
      sources: {},
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: { baseUrl },
      ...options,
    },
  });
  return "error" in result ? result.error.message : undefined;
}

function run(props: Parameters<typeof hydrate>[0]) {
  const { content, error, mod } = hydrate(props);
  if (error) throw error;
  return { html: renderToStaticMarkup(content), mod };
}

it("loads only the selected serializer and activates CAST with a wrapper alone", async () => {
  expect(getSourceInstance).toBe(rsc.getSourceInstance);
  expectTypeOf<SourceInstance>().toEqualTypeOf<rsc.SourceInstance>();

  const source = "# Root";
  const plain = await serialize({ source });
  const remarkPlugins = [operateInComposedAst(mdastToc)];
  expect(await errorOf(source, { sources: undefined })).toBe(
    '[source composition in mdx] The "sourcesCompilation" option requires the "sources" option.',
  );
  const noSources = await serialize({ source, options: { mdxOptions: { remarkPlugins } } });
  expect("error" in noSources && noSources.error.message).toBe(
    '[composed ast in mdx] Using "operateInComposedAst" or "operateOnlyInComposedAst" requires the "sources" option.',
  );
  expect(loaded).toEqual({ scf: 0, sicf: 0, cast: 0, mdast: 0, hast: 0 });

  // A document without lookups carries no runner.
  const options = { sources: {}, sourcesCompilation: "compile-per-occurrence" } as const;
  expect(await serialize({ source, options })).toEqual(plain);
  expect(loaded).toEqual({ scf: 0, sicf: 1, cast: 0, mdast: 0, hast: 0 });

  const mdxOptions = {
    remarkPlugins: [[operateInComposedAst(mdastToc), false]],
    rehypePlugins: [[operateInComposedAst(hastToc), false]],
  } satisfies SerializeOptions["mdxOptions"];
  expect(await errorOf(source, { mdxOptions })).toBeUndefined();
  expect(loaded.cast).toBe(0);

  // Root-only analysis needs no runner and loads only its own stage.
  const analyzed = await serialize({
    source,
    options: {
      sources: {},
      sourcesCompilation: "compile-per-occurrence",
      vfileDataIntoScope: "toc",
      mdxOptions: { remarkPlugins: [operateOnlyInComposedAst(mdastToc)] },
    },
  });
  expect(analyzed).toEqual({ ...plain, scope: { toc: ["root"] } });
  expect(loaded).toEqual({ scf: 0, sicf: 1, cast: 1, mdast: 1, hast: 0 });
});

const article = `---
title: Root
---
import Leaf from "./leaf.mdx"
import Note, { label } from "./note.mdx"
export * as leafNamespace from "./leaf.mdx"

# {frontmatter.title} {who} {label}

<Note extra="1" />

<Leaf />

<Note />

toc: {String(toc)}`;

const articleSources = {
  [note]: `---
title: Note
---
import Leaf, { id } from "./leaf.mdx"
import { only } from "only"

export const label = "note:" + id + only

## {frontmatter.title} {who} {props.extra}

<Box>**bold**</Box>

<Leaf />

toc: {String(toc)}`,
  [leaf]: "export const id = 'leaf'\nexport const token = {}\n\n### Leaf *{who}*",
  only: "export const only = '!'\n\n# unzoned",
  [`${base}unused.mdx`]: "<Broken",
};

it.each([undefined, operateInComposedAst, operateOnlyInComposedAst])(
  "matches evaluate() in every sync client API (%o)",
  async (wrap) => {
    const options = () => ({
      sourcesCompilation: "compile-per-occurrence" as const,
      parseFrontmatter: true,
      scope: { who: "me", toc: wrap ? undefined : "none" },
      sources: articleSources,
      vfileDataIntoScope: wrap && ["toc", "hastToc"],
      mdxOptions: {
        baseUrl,
        remarkPlugins: wrap && [wrap(mdastToc)],
        rehypePlugins: [slug, ...(wrap ? [wrap(hastToc)] : [])],
      },
    });
    const components = { Box: (props: object) => <section {...props} /> };
    const expected = await rsc.evaluate({ source: article, options: options(), components });
    expect(expected.error).toBeUndefined();

    const props = { ...(await serializeJson(article, options())), components };
    const html = renderToStaticMarkup(expected.content);
    expect(run(props).html).toBe(html);
    expect(renderToStaticMarkup(<MDXClient {...props} />)).toBe(html);
    expect(renderToStaticMarkup(<MDXClientLazy {...props} />)).toBe(`<div>${html}</div>`);
    expect([...html.matchAll(/id="(.*?)"/g)].map(([, id]) => id)).toEqual([
      "root",
      "note",
      "note.leaf",
      "leaf-1",
      "note-1",
      "note-1.leaf-2",
    ]);
    if (!wrap) return;

    expect(props.scope).toEqual(JSON.parse(JSON.stringify(expected.scope)));
    const composed = ["root", "note", "leaf", "leaf-1", "note-1", "leaf-2"];
    expect(props.scope).toMatchObject({ toc: composed });
    const earlier = wrap === operateInComposedAst ? "root" : "undefined";
    expect(html.split("toc: ").slice(1)).toEqual([
      expect.stringMatching(`^${earlier}</p>`),
      expect.stringMatching(`^${earlier}</p>`),
      expect.stringMatching(`^${composed.join()}</p>`),
    ]);

    // Replacing a composed value on the client affects only the root.
    const replaced = run({ ...props, scope: { ...props.scope, toc: "client", who: "you" } });
    expect(replaced.html.match(/toc: client/g)).toHaveLength(1);
    expect(replaced.html).not.toContain("<em>me</em>");
  },
);

it("executes every occurrence and parent-local dependency independently", async () => {
  const source = `import A from "./a.mdx"
import B from "./b.mdx"
export { token } from "./leaf.mdx"
export { token as a } from "./a.mdx"
export { token as b } from "./b.mdx"
export const dynamic = () => import("./a.mdx")
export const hidden = (key) => import(key)

<A />

<A />

<B />`;
  const child = (name: string) =>
    `import { token } from "./leaf.mdx"\nexport { token }\nexport const run = log("${name}")\n\n${name}`;
  const options = () => ({
    sourcesCompilation: "compile-per-occurrence" as const,
    sources: {
      [`${base}a.mdx`]: child("a"),
      [`${base}b.mdx`]: child("b"),
      [leaf]: "export const token = {}\nexport const run = log('leaf')",
    },
    mdxOptions: { baseUrl },
  });
  const order: string[] = [];
  const log = (name: string) => void order.push(name);
  const expected = await rsc.evaluate({ source, options: { ...options(), scope: { log } } });
  expect(expected.error).toBeUndefined();
  const expectedOrder = order.splice(0);

  const props = await serializeJson(source, options());
  // A function reaches the program through the scope supplied on the client.
  const { mod } = run({ ...props, scope: { log } });
  expect(order).toEqual(expectedOrder);
  expect(order.filter((name) => name === "a")).toHaveLength(2);
  expect(new Set([mod.token, mod.a, mod.b]).size).toBe(3);

  // Dynamic import finds the authored key, but never a generated one or another document's child.
  const dynamic = mod.dynamic as () => Promise<Record<string, unknown>>;
  const hidden = mod.hidden as (key: string) => Promise<unknown>;
  expect((await dynamic()).token).toBe(mod.a);
  await expect(hidden("nmrc-instance:1")).rejects.toThrow(
    '[source instance composition in mdx] Internal instance key "nmrc-instance:1" is not importable.',
  );
  await expect(hidden("./missing.mdx")).rejects.toThrow(
    `[source instance composition in mdx] Module "./missing.mdx" is not registered`,
  );
  const onlyA = await serializeJson(
    'import A from "./a.mdx"\nexport const other = () => import("./leaf.mdx")\n\n<A />',
    options(),
  );
  const other = run({ ...onlyA, scope: { log } }).mod.other as () => Promise<unknown>;
  await expect(other()).rejects.toThrow('Module "./leaf.mdx" is not registered');
});

it("uses client modules with MRF and reports imports that nothing supplies", async () => {
  const source = 'import Note from "./note.mdx"\n\n<Note />\n\n<Note />';
  const sources = { [note]: 'import { value } from "library"\n\n{value}' };
  expect(await errorOf(source, { sources })).toBe(
    '[source instance composition in mdx] Module "library" is not registered in "sources". If it is an MDX document, add its text to "sources". Otherwise, set "enableModuleResolution" to true and supply it through "modules" at execution.',
  );
  const props = await serializeJson(source, { sources, enableModuleResolution: true });
  const library = { value: "client" };
  expect(run({ ...props, modules: { library } }).html).toBe("client\nclient");
  expect(hydrate(props).error?.message).toContain("No module registry supplied");
  expect(hydrate({ ...props, modules: { library: {} } }).error?.message).toBe(
    '[module resolution in mdx] "value" is not registered for module "library"',
  );
  expect(hydrate({ ...props, modules: { library, [note]: {} } }).error?.message).toBe(
    `[source instance composition in mdx] The specifier "${note}" cannot be defined in both "modules" and "sources".`,
  );

  const missing = 'import Note, { absent } from "./note.mdx"\n\n<Note />\n\n{absent}';
  const unbound = await serializeJson(missing, { sources: { [note]: "# Note" } });
  expect(hydrate(unbound).error?.message).toBe(
    `[module resolution in mdx] "absent" is not registered for module "${note}"`,
  );
});

it("matches evaluate() configuration errors", async () => {
  const source = 'import Note from "./note.mdx"\n\n<Note />\n\n<Note />';
  const a = `${base}a.mdx`;
  const lateImport = () => (tree: { body: unknown[] }) => {
    tree.body.unshift({
      type: "ImportDeclaration",
      attributes: [],
      specifiers: [],
      source: { type: "Literal", value: "nmrc-instance:1" },
    });
  };

  const composedBinding: Plugin<[], Root> = () => (_tree, file) => {
    file.data.SicfSourceInstance1 = 1;
  };

  const chain = Object.fromEntries(
    Array.from({ length: 102 }, (_, index) => [
      `chain-${index}`,
      `import Next from "chain-${index + 1}"`,
    ]),
  );
  const many = `import Note from "./note.mdx"\n\n${"<Note />\n\n".repeat(257)}`;
  const cases: [string, SerializeOptions, string][] = [
    [source, { sources: [] as never }, "Expected a registry of raw MDX sources"],
    [source, { sources: { [note]: 1 as never } }, "Expected a raw MDX source string"],
    [source, { sources: { [note]: 'import A from "./note.mdx"' } }, "Circular MDX dependency"],
    [
      'import A from "./a.mdx"',
      { sources: { [a]: 'import B from "./article.mdx"', [baseUrl]: "# Root" } },
      `Circular MDX dependency: ${baseUrl} -> ${a} -> ${baseUrl}`,
    ],
    [
      'import A from "bare"',
      { sources: { bare: "# A" }, mdxOptions: {} },
      "A valid mdxOptions",
    ],
    [
      'import A from "https://content.example"',
      { sources: { "https://content.example": "# A" } },
      "Expected a canonical URL",
    ],
    ['import A from "chain-0"', { sources: chain }, "Maximum source instance depth (100)"],
    [many, { sources: { [note]: "x" } }, "Maximum source compilations (256)"],
    [
      source,
      {
        sources: { [note]: "# Note" },
        mdxOptions: { baseUrl, recmaPlugins: [lateImport as never] },
      },
      "A late import conflicts with private instance key",
    ],
    [
      source,
      {
        sources: { [note]: "# Note" },
        vfileDataIntoScope: true,
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(composedBinding)] },
      },
      'Scope conflicts with generated instance binding "SicfSourceInstance1"',
    ],
  ];
  for (const [input, options, message] of cases) {
    const actual = await errorOf(input, options);
    expect(actual, input).toContain(message);
    const { error } = await rsc.evaluate({
      source: input,
      options: {
        sources: {},
        sourcesCompilation: "compile-per-occurrence",
        mdxOptions: { baseUrl },
        ...options,
      } as rsc.EvaluateOptions,
    });
    expect(actual).toBe(error?.message);
  }
});

it("does not compile an occurrence whose import a recma plugin removed", async () => {
  const removeImports: Plugin<[], Program> = () => (tree) => {
    // The compiler has already lowered imports to awaited import() declarations.
    tree.body = tree.body.filter(
      (node) =>
        node.type !== "VariableDeclaration" ||
        node.declarations[0].init?.type !== "AwaitExpression",
    );
  };

  const source = 'import Note from "./note.mdx"\n\n<Note />';
  const options = {
    sourcesCompilation: "compile-per-occurrence" as const,
    sources: { [note]: "<Broken" },
    mdxOptions: { baseUrl, recmaPlugins: [removeImports] },
  };
  const scope = { Note: () => "from scope" };
  const expected = await rsc.evaluate({ source, options: { ...options, scope } });
  expect(expected.error).toBeUndefined();
  const { html } = run({ ...(await serializeJson(source, options)), scope });
  expect(html).toBe("from scope");
  expect(html).toBe(renderToStaticMarkup(expected.content));
});
