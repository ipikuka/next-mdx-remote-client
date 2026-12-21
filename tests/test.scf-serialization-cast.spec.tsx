/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root as HastRoot } from "hast";
import type { Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { expect, it, vi } from "vitest";

import { hydrate } from "../src/csr/index.js";
import {
  getSourceId,
  operateInComposedAst,
  operateOnlyInComposedAst,
  serialize,
  type SerializeOptions,
} from "../src/csr/serialize.js";
import * as rsc from "../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ cast: 0, mdast: 0, hast: 0 }));
vi.mock("../src/lib/scf/composed-ast.js", async (original) => {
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

const baseUrl = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const leaf = "https://content.example/leaf.mdx";

const nameOf = (node: Parameters<typeof getSourceId>[0]) =>
  getSourceId(node)?.split("/").pop()?.replace(".mdx", "");

function walk<T extends { type: string }>(node: T, visitor: (node: T) => void): void {
  visitor(node);
  if ("children" in node) for (const child of node.children as T[]) walk(child, visitor);
}

const slug: Plugin<[], HastRoot> = () => (tree) => {
  walk<HastRoot | HastRoot["children"][number]>(tree, (node) => {
    if (node.type !== "element" || !/^h[1-6]$/.test(node.tagName)) return;
    const [text] = node.children;
    const value = text.type === "text" ? text.value.trim().toLowerCase() : "";
    node.properties.id = [nameOf(node), value].filter(Boolean).join("-");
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
    if (node.type !== "heading") return;
    const [text] = node.children;
    toc.push(`${nameOf(node) ?? "root"}:${text.type === "text" ? text.value.trim() : ""}`);
  });
  file.data.toc = toc;
};

const sources = {
  [note]: 'import Leaf from "./leaf.mdx"\n\n## Note\n\nnote({String(toc)})\n\n<Leaf />',
  [leaf]: "### Leaf\n\nleaf({String(toc)})",
};
const source = `import Note from "./note.mdx"

# Root

root({String(toc)})

<Note />

<Note />`;

/** Serializes and crosses the JSON boundary, as page props do. */
async function serializeJson(input: string, options: SerializeOptions) {
  const result = await serialize({ source: input, options });
  if ("error" in result) throw new Error(result.error.message);
  return JSON.parse(JSON.stringify(result)) as typeof result;
}

function render(props: Parameters<typeof hydrate>[0]) {
  const { content, error } = hydrate(props);
  if (error) throw error;
  return renderToStaticMarkup(content);
}

it("reports inactive CAST configuration without loading the engine", async () => {
  const onlyFlag = await serialize({ source: "# a", options: { enableComposedAst: true } });
  expect("error" in onlyFlag && onlyFlag.error.message).toBe(
    '[composed ast in mdx] The "enableComposedAst" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
  );
  const message =
    "[composed ast in mdx] Using CAST wrappers requires enableComposedAst to be set to true.";
  for (const enableSourceComposition of [undefined, true]) {
    for (const mdxOptions of [
      { remarkPlugins: [operateInComposedAst(mdastToc)] },
      { rehypePlugins: [operateOnlyInComposedAst(hastToc)] },
    ]) {
      const result = await serialize({
        source: "# a",
        options: { enableSourceComposition, mdxOptions },
      });
      expect("error" in result && result.error.message).toBe(message);
    }
  }

  // A registration disabled with false is unwrapped for ordinary compilation.
  const plugin = vi.fn();
  for (const enableSourceComposition of [undefined, true]) {
    const result = await serialize({
      source: "# a",
      options: {
        enableSourceComposition,
        mdxOptions: {
          remarkPlugins: [[operateInComposedAst(plugin), false]],
          rehypePlugins: [[operateInComposedAst(plugin), false]],
        },
      },
    });
    expect("error" in result).toBe(false);
  }

  expect(plugin).not.toHaveBeenCalled();
  expect(loaded).toEqual({ cast: 0, mdast: 0, hast: 0 });
});

it("shares its wrappers and accessor with RSC and loads only active stages", async () => {
  expect(getSourceId).toBe(rsc.getSourceId);
  expect(operateInComposedAst).toBe(rsc.operateInComposedAst);
  expect(operateOnlyInComposedAst).toBe(rsc.operateOnlyInComposedAst);

  // Root-only analysis needs no runner.
  const plain = await serialize({ source: "# Root" });
  const result = await serialize({
    source: "# Root",
    options: {
      enableSourceComposition: true,
      enableComposedAst: true,
      vfileDataIntoScope: "toc",
      mdxOptions: { remarkPlugins: [rsc.operateOnlyInComposedAst(mdastToc)] },
    },
  });
  expect(result).toEqual({ ...plain, scope: { toc: ["root:Root"] } });
  expect(loaded).toEqual({ cast: 1, mdast: 1, hast: 0 });
});

it.each([
  ["operateInComposedAst", operateInComposedAst, "root:Root"],
  ["operateOnlyInComposedAst", operateOnlyInComposedAst, "undefined"],
] as const)("matches evaluate() with %s in both stages", async (_, wrap, earlier) => {
  const options = () => ({
    enableSourceComposition: true,
    enableComposedAst: true,
    sources,
    scope: { who: "me" },
    vfileDataIntoScope: ["toc", "hastToc"],
    mdxOptions: {
      baseUrl,
      remarkPlugins: [wrap(mdastToc)],
      rehypePlugins: [slug, wrap(hastToc)],
    },
  });
  const expected = await rsc.evaluate({ source, options: options() });
  expect(expected.error).toBeUndefined();

  const serialized = await serializeJson(source, options());
  expect(serialized.scope).toEqual(JSON.parse(JSON.stringify(expected.scope)));
  expect(serialized.scope).toEqual({
    who: "me",
    toc: ["root:Root", "note:Note", "leaf:Leaf", "note:Note", "leaf:Leaf"],
    hastToc: ["root", "note-note", "leaf-leaf", "note-note", "leaf-leaf"],
  });

  const html = render(serialized);
  expect(html).toBe(renderToStaticMarkup(expected.content));
  expect(html).toContain(`note(${earlier})`);
  expect(html).toContain(`leaf(${earlier})`);

  // Replacing a composed value on the client affects only the root.
  const replaced = render({ ...serialized, scope: { ...serialized.scope, toc: "client" } });
  expect(replaced).toContain("root(client)");
  expect(replaced).toContain(`note(${earlier})`);
});

it("passes a composed value to a child through props", async () => {
  const serialized = await serializeJson(
    'import Note from "./note.mdx"\n\n# Root\n\n<Note toc={toc} />',
    {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: { [note]: "## Note\n\ncount({props.toc.length})" },
      vfileDataIntoScope: "toc",
      mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(mdastToc)] },
    },
  );
  expect(render(serialized)).toContain("count(2)");
});

it.each([
  ["adds", undefined, "Child"],
  ["replaces", { frontmatter: { title: "Scope" } }, "Scope"],
])("keeps child frontmatter when CAST %s a scope frontmatter", async (_, scope, title) => {
  const matter: Plugin<[], Root> = () => (_tree, file) => {
    file.data.frontmatter = { title: "Composed" };
  };

  const input = 'import Note from "./note.mdx"\n\nroot({frontmatter.title})\n\n<Note />';
  const options = () => ({
    enableSourceComposition: true,
    enableComposedAst: true,
    parseFrontmatter: true,
    scope: { ...scope },
    sources: { [note]: "---\ntitle: Child\n---\nnote({frontmatter.title})" },
    vfileDataIntoScope: true as const,
    mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(matter)] },
  });
  const expected = await rsc.evaluate({ source: input, options: options() });
  expect(expected.error).toBeUndefined();
  const html = render(await serializeJson(input, options()));
  expect(html).toBe(renderToStaticMarkup(expected.content));
  expect(html).toContain("root(Composed)");
  expect(html).toContain(`note(${title})`);
});

it("reports CAST failures and reserved composed names during serialization", async () => {
  const options = (plugin: Plugin<[], Root>): SerializeOptions => ({
    enableSourceComposition: true,
    enableComposedAst: true,
    sources,
    vfileDataIntoScope: { name: "value", as: "runMdxOptions" },
    mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(plugin)] },
  });
  const failed = await serialize({
    source,
    options: {
      ...options(() => () => {
        throw new Error("analysis failed");
      }),
      vfileDataIntoScope: undefined,
    },
  });
  expect("error" in failed && failed.error.message).toBe("analysis failed");

  const reserved = await serialize({
    source,
    options: options(() => (_tree, file) => {
      file.data.value = 1;
    }),
  });
  expect("error" in reserved && reserved.error.message).toContain(
    'Scope conflicts with the internal runtime argument: "runMdxOptions"',
  );
});
