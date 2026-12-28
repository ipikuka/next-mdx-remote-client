/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Element, Root as HastRoot } from "hast";
import type { Heading, Root } from "mdast";
import { toString } from "mdast-util-to-string";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { describe, expect, it } from "vitest";

import { hydrate } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import {
  evaluate,
  getSourceContext,
  getSourceId,
  getSourceInstanceId,
  operateOnlyInComposedAst,
  type EvaluateOptions,
} from "../src/rsc/index.js";

const base = "https://content.example/";
const imports = 'import Card from "./card.mdx"\nimport Avatar from "./avatar.mdx"\n\n';
const card = "## Card Title\n\n{props.children}";

type Mode = NonNullable<EvaluateOptions["sourcesCompilation"]>;
type Result = { html: string; mdast: string[]; hast: string[]; origins: string[] };

async function viaEvaluate(source: string, options: EvaluateOptions) {
  const { content, error } = await evaluate({ source, options });
  if (error) throw error;
  return renderToStaticMarkup(content);
}

async function viaSerialize(source: string, options: EvaluateOptions) {
  const result = await serialize({ source, options });
  if ("error" in result) throw result.error;
  const { content, error } = hydrate(result);
  if (error) throw error;
  return renderToStaticMarkup(content as ReactElement);
}

/** Prefixes each heading ID with the instance of its document. */
const slug: Plugin<[], HastRoot> = () => (tree, file) => {
  const prefix = getSourceInstanceId(file);
  visit(tree, "element", (node) => {
    if (node.tagName !== "h2") return;
    const id = toString(node).toLowerCase().replaceAll(" ", "-");
    node.properties.id = prefix ? `${prefix}-${id}` : id;
  });
};

describe.each([
  ["evaluate", viaEvaluate],
  ["serialize", viaSerialize],
])("a tag with children in SICF with %s", (_, render) => {
  async function run(
    article: string,
    documents: Record<string, string> = {},
    sourcesCompilation: Mode = "compile-per-occurrence",
  ): Promise<Result> {
    const mdast: string[] = [];
    const hast: string[] = [];
    const origins: string[] = [];

    const describeNode = (node: Heading | Element, file: VFile) => {
      expect(getSourceContext(node)).toBeDefined();
      const name = (getSourceContext(node)!.frontmatter as { name?: string }).name;
      const id = getSourceId(node);
      expect(getSourceId(file)).toBeUndefined();
      return `${toString(node)}: ${id}, ${getSourceInstanceId(node)}, ${name}`;
    };

    const collectMdast: Plugin<[], Root> = () => (tree, file) =>
      visit(tree, "heading", (node) => {
        mdast.push(toString(node));
        origins.push(describeNode(node, file));
      });
    const collectHast: Plugin<[], HastRoot> = () => (tree, file) =>
      visit(tree, "element", (node) => {
        if (node.tagName !== "h2") return;
        hast.push(String(node.properties.id));
        origins.push(describeNode(node, file));
      });

    const sources = { "card.mdx": card, "avatar.mdx": "## Avatar Title", ...documents };
    const html = await render(article, {
      parseFrontmatter: true,
      sources: Object.fromEntries(
        Object.entries(sources).map(([name, value]) => [base + name, value]),
      ),
      sourcesCompilation,
      mdxOptions: {
        baseUrl: `${base}article.mdx`,
        remarkPlugins: [operateOnlyInComposedAst(collectMdast)],
        rehypePlugins: [slug, operateOnlyInComposedAst(collectHast)],
      },
    });
    return { html, mdast, hast, origins };
  }

  const idsOf = (html: string) => [...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);

  it("is a use with its own IDs, in the order of the page", async () => {
    const { html, mdast, hast } = await run(
      `${imports}## Main\n\n<Avatar />\n\n<Card>\n  <Avatar />\n</Card>\n\n<Card />`,
    );

    expect(idsOf(html)).toEqual([
      "main",
      "avatar-avatar-title",
      "card-card-title",
      "avatar-1-avatar-title",
      "card-1-card-title",
    ]);
    expect(hast).toEqual(idsOf(html));
    expect(mdast).toEqual(["Main", "Avatar Title", "Card Title", "Avatar Title", "Card Title"]);
  });

  it("does not need another use of the document", async () => {
    const { html, hast } = await run(`${imports}<Avatar />\n\n<Card>\n  <Avatar />\n</Card>`);

    expect(idsOf(html)).toEqual([
      "avatar-avatar-title",
      "card-card-title",
      "avatar-1-avatar-title",
    ]);
    expect(hast).toEqual(idsOf(html));
  });

  it("gives each tag its own instance and children", async () => {
    const { html, mdast, hast } = await run(
      `${imports}<Card>\n  ## One\n</Card>\n\n<Card>\n  ## Two\n</Card>\n\n<Card>text</Card>`,
    );

    expect(idsOf(html)).toEqual([
      "card-card-title",
      "one",
      "card-1-card-title",
      "two",
      "card-2-card-title",
    ]);
    expect(hast).toEqual(idsOf(html));
    expect(mdast).toEqual(["Card Title", "One", "Card Title", "Two", "Card Title"]);
    expect(html).toContain("text");
  });

  it("leaves out children that the document does not render", async () => {
    const { html, mdast, hast } = await run(`${imports}<Card>\n  <Avatar />\n</Card>`, {
      "card.mdx": "## Card Title",
    });

    expect(idsOf(html)).toEqual(["card-card-title"]);
    expect(hast).toEqual(["card-card-title"]);
    expect(mdast).toEqual(["Card Title"]);
  });

  it("puts the children in every place where the document renders them", async () => {
    const { html, hast } = await run(`${imports}<Card>\n  <Avatar />\n</Card>`, {
      "card.mdx": "{props.children}\n\n## Card Title\n\n<div>{props.children}</div>",
    });

    expect(idsOf(html)).toEqual([
      "avatar-avatar-title",
      "card-card-title",
      "avatar-avatar-title",
    ]);
    expect(hast).toEqual(idsOf(html));
  });

  it("does not find children inside another expression", async () => {
    const { html, hast } = await run(`${imports}<Card>\n  ## Inside\n</Card>`, {
      "card.mdx":
        '## Card Title\n\n{true && props.children}\n\n{props["children"]}\n\n{props.title}\n\n{/* props.children */}',
    });

    expect(idsOf(html)).toEqual(["card-card-title", "inside", "inside"]);
    expect(hast).toEqual(["card-card-title"]);
  });

  it("keeps {props.children} of the article and of a tag without children", async () => {
    const { html, hast } = await run(
      `${imports}{props.children}\n\n<Card />\n\n<Card>\n  {props.children}\n</Card>`,
    );

    expect(idsOf(html)).toEqual(["card-card-title", "card-1-card-title"]);
    expect(hast).toEqual(idsOf(html));
  });

  it("passes children through nested documents", async () => {
    const { html, mdast, hast } = await run(
      `${imports}import Outer from "./outer.mdx"\n\n<Outer>\n  ## Inside\n\n  <Card>\n    ## Deep\n  </Card>\n</Outer>`,
      {
        "outer.mdx":
          'import Card from "./card.mdx"\n\n## Outer\n\n<Card>\n  ## Own\n\n  {props.children}\n</Card>',
      },
    );

    expect(mdast).toEqual(["Outer", "Card Title", "Own", "Inside", "Card Title", "Deep"]);
    expect(hast).toEqual(idsOf(html));
    expect(new Set(hast).size).toBe(6);
  });

  it("records that the children belong to the document with the tag", async () => {
    const article = `---\nname: article\n---\n${imports}import Outer from "./outer.mdx"\n\n<Card>\n  ## Inside\n</Card>\n\n<Outer />`;
    const documents = {
      "card.mdx": `---\nname: card\n---\n${card}`,
      "outer.mdx":
        '---\nname: outer\n---\nimport Card from "./card.mdx"\n\n<Card>\n  ## Own\n</Card>',
    };

    // The lookup of "compile-once" stays registered, and must not see the internal source ID.
    await run(article, documents, "compile-once");
    const { origins } = await run(article, documents);

    const expected = [
      `Card Title: ${base}card.mdx, card, card`,
      "Inside: undefined, undefined, article",
      `Card Title: ${base}card.mdx, card-1, card`,
      `Own: ${base}outer.mdx, outer, outer`,
    ];
    expect(origins).toEqual([...expected, ...expected]);
  });
});
