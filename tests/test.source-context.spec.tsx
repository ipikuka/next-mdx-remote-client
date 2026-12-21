/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { compile } from "@mdx-js/mdx";
import type { Element, Root as HastRoot } from "hast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified-ast-transform";
import { describe, expect, it } from "vitest";

import { hydrate } from "../src/csr/index.js";
import {
  getSourceContext as getSerializeSourceContext,
  operateOnlyInComposedAst as operateOnlyInSerializedAst,
  serialize,
} from "../src/csr/serialize.js";
import { evaluate, getSourceContext, operateOnlyInComposedAst } from "../src/rsc/index.js";

type Context = Readonly<Record<string, unknown>> | undefined;
type Seen = { text: string; node: Context; file: Context };

const baseUrl = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const inner = "https://content.example/inner.mdx";

/** Records the context of each heading, by node and by file. */
function probe(seen: Seen[]): Plugin<[], HastRoot> {
  return () => (tree, file) => {
    const pending: (HastRoot | HastRoot["children"][number])[] = [tree];
    for (let node = pending.pop(); node; node = pending.pop()) {
      if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
        seen.push({
          text: textOf(node),
          node: getSourceContext(node),
          file: getSourceContext(file),
        });
      }

      if ("children" in node) pending.push(...[...node.children].reverse());
    }
  };
}

function textOf(node: Element): string {
  return node.children.map((child) => (child.type === "text" ? child.value : "")).join("");
}

const titles = (seen: Seen[]) =>
  seen.map(({ text, node }) => [text, (node?.frontmatter as { title?: string })?.title]);

describe("getSourceContext in ordinary compilation", () => {
  it("returns the frontmatter and scope of the document, without copying values", async () => {
    const seen: Seen[] = [];
    const meta = { section: "Setup" };
    const result = await evaluate({
      source: "---\ntitle: Getting Started\n---\n\n# Heading\n",
      options: {
        parseFrontmatter: true,
        scope: { version: "2.4.0", meta },
        mdxOptions: { rehypePlugins: [probe(seen)] },
      },
    });

    expect(seen).toHaveLength(1);
    const [{ node, file }] = seen;
    expect(node).toEqual({ frontmatter: { title: "Getting Started" }, version: "2.4.0", meta });
    expect(node).toBe(file);
    expect(node?.frontmatter).toBe(result.frontmatter);
    expect(node?.meta).toBe(meta);
  });

  it("lets a frontmatter key in scope win, as at run time", async () => {
    const seen: Seen[] = [];
    const result = await evaluate({
      source: "---\ntitle: From file\n---\n\n# {frontmatter.title}\n",
      options: {
        parseFrontmatter: true,
        scope: { frontmatter: { title: "From scope" } },
        mdxOptions: { rehypePlugins: [probe(seen)] },
      },
    });

    expect(seen[0].node?.frontmatter).toEqual({ title: "From scope" });
    expect(renderToStaticMarkup(result.content)).toBe("<h1>From scope</h1>");
  });

  it("returns an empty frontmatter without parseFrontmatter", async () => {
    const seen: Seen[] = [];
    await evaluate({
      source: "# Heading\n",
      options: { mdxOptions: { rehypePlugins: [probe(seen)] } },
    });

    expect(seen[0].node).toEqual({ frontmatter: {} });
  });

  it("works with module resolution and in remark plugins", async () => {
    const remark: Context[] = [];
    const seen: Seen[] = [];
    await evaluate({
      source: "# Heading\n",
      options: {
        enableModuleResolution: true,
        scope: { version: "1" },
        mdxOptions: {
          remarkPlugins: [() => (tree) => void remark.push(getSourceContext(tree))],
          rehypePlugins: [probe(seen)],
        },
      },
    });

    expect(remark).toEqual([{ frontmatter: {}, version: "1" }]);
    expect(seen[0].node).toEqual({ frontmatter: {}, version: "1" });
  });

  it("returns undefined outside NMRC and for unknown nodes", async () => {
    const seen: Seen[] = [];
    await compile("# Heading\n", { rehypePlugins: [probe(seen)] });

    expect(seen).toEqual([{ text: "Heading", node: undefined, file: undefined }]);
    expect(getSourceContext({ type: "text", value: "detached" })).toBeUndefined();
  });

  it("keeps concurrent evaluations apart", async () => {
    const seen = [[], [], []] as Seen[][];
    await Promise.all(
      seen.map((list, index) =>
        evaluate({
          source: `# Heading ${index}\n`,
          options: {
            scope: { index },
            mdxOptions: {
              rehypePlugins: [
                () => async () => {
                  await new Promise((resolve) => setTimeout(resolve, 3 - index));
                },
                probe(list),
              ],
            },
          },
        }),
      ),
    );

    expect(seen.map(([{ node }]) => node?.index)).toEqual([0, 1, 2]);
  });
});

const article = `---
title: Article
---

import Note from "./note.mdx";

# Root heading

<Note />

<Note />
`;

const sources = {
  [note]:
    '---\ntitle: Note\n---\n\nimport Inner from "./inner.mdx";\n\n## Note heading\n\n<Inner />\n',
  [inner]: "---\ntitle: Inner\n---\n\n### Inner heading\n",
};

const order = [
  ["Root heading", "Article"],
  ["Note heading", "Note"],
  ["Inner heading", "Inner"],
];

describe("getSourceContext with source composition in evaluate", () => {
  it("gives each SCF source its own frontmatter and the inherited scope", async () => {
    const seen: Seen[] = [];
    const result = await evaluate({
      source: article,
      options: {
        enableSourceComposition: true,
        sources,
        parseFrontmatter: true,
        scope: { version: "2.4.0" },
        vfileDataIntoScope: "label",
        mdxOptions: {
          baseUrl,
          rehypePlugins: [
            // Passed into the root scope after the root compiles, so only sources see it.
            () => (_, file) => {
              file.data.label = "set";
            },
            probe(seen),
          ],
        },
      },
    });

    expect("error" in result).toBe(false);
    expect(titles(seen)).toEqual(order);
    expect(seen.map(({ node }) => node?.version)).toEqual(["2.4.0", "2.4.0", "2.4.0"]);
    expect(seen[0].node).not.toHaveProperty("label");
    expect(seen[1].node?.label).toBe("set");
    expect(seen.every(({ node, file }) => node === file)).toBe(true);
  });

  it("gives each SICF occurrence its own context", async () => {
    const seen: Seen[] = [];
    await evaluate({
      source: article,
      options: {
        enableSourceInstanceComposition: true,
        sources,
        parseFrontmatter: true,
        scope: { version: "2.4.0" },
        mdxOptions: { baseUrl, rehypePlugins: [probe(seen)] },
      },
    });

    expect(titles(seen)).toEqual([order[0], order[1], order[2], order[1], order[2]]);
    expect(seen[1].node).not.toBe(seen[3].node);
    expect(seen[1].node).toEqual(seen[3].node);
  });

  it.each([
    ["SCF", { enableSourceComposition: true }],
    ["SICF", { enableSourceInstanceComposition: true }],
  ] as const)("resolves composed %s nodes to their document", async (_, flags) => {
    const composed: Seen[] = [];
    await evaluate({
      source: article,
      options: {
        ...flags,
        enableComposedAst: true,
        sources,
        parseFrontmatter: true,
        mdxOptions: {
          baseUrl,
          rehypePlugins: [operateOnlyInComposedAst(probe(composed))],
        },
      },
    });

    expect(titles(composed)).toEqual([order[0], order[1], order[2], order[1], order[2]]);
    // The analysis file belongs to the root.
    expect(
      composed.every(({ file }) => file?.frontmatter === composed[0].node?.frontmatter),
    ).toBe(true);
  });
});

describe("getSourceContext in serialize", () => {
  it("returns the context of a plain document", async () => {
    const seen: Seen[] = [];
    const result = await serialize({
      source: "---\ntitle: Page\n---\n\n# {frontmatter.title} {version}\n",
      options: {
        parseFrontmatter: true,
        scope: { version: "2.4.0" },
        mdxOptions: { rehypePlugins: [probe(seen)] },
      },
    });

    expect(seen[0].node).toEqual({ frontmatter: { title: "Page" }, version: "2.4.0" });
    expect(getSerializeSourceContext).toBe(getSourceContext);
    if ("error" in result) throw result.error;
    expect(renderToStaticMarkup(hydrate(result).content)).toBe("<h1>Page 2.4.0</h1>");
  });

  it.each([
    ["SCF", { enableSourceComposition: true }],
    ["SICF", { enableSourceInstanceComposition: true }],
  ] as const)("gives %s sources their frontmatter and the root scope", async (name, flags) => {
    const seen: Seen[] = [];
    const composed: Seen[] = [];
    const result = await serialize({
      source: article,
      options: {
        ...flags,
        enableComposedAst: true,
        sources,
        parseFrontmatter: true,
        scope: { version: "2.4.0" },
        mdxOptions: {
          baseUrl,
          rehypePlugins: [probe(seen), operateOnlyInSerializedAst(probe(composed))],
        },
      },
    });

    if ("error" in result) throw result.error;
    const expected =
      name === "SCF" ? order : [order[0], order[1], order[2], order[1], order[2]];
    expect(titles(seen)).toEqual(expected);
    expect(seen.map(({ node }) => node?.version)).toEqual(expected.map(() => "2.4.0"));
    expect(titles(composed)).toEqual([order[0], order[1], order[2], order[1], order[2]]);
  });
});
