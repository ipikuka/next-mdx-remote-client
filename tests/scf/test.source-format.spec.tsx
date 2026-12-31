/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root } from "hast";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MDXClient } from "../../src/csr/index.js";
import { serialize } from "../../src/csr/serialize.js";
import {
  evaluate,
  getSourceId,
  operateOnlyInComposedAst,
  type EvaluateOptions,
} from "../../src/rsc/index.js";

type MdxOptions = NonNullable<EvaluateOptions["mdxOptions"]>;

const base = "https://example.com/";
const markdown = `---
title: News
---
<!-- a comment -->

## Subscribe

**Bold** {curly}

import text from "nowhere"
`;
const rendered =
  "<h2>Subscribe</h2><p><strong>Bold</strong> {curly}</p><p>import text from &quot;nowhere&quot;</p>";

async function evaluated(source: string, options: EvaluateOptions) {
  const { content, error } = await evaluate({ source, options });
  if (error) throw error;
  return renderToStaticMarkup(content);
}

async function serialized(source: string, options: EvaluateOptions) {
  const result = await serialize({ source, options });
  if ("error" in result) throw new Error(result.error.message);
  return renderToStaticMarkup(<MDXClient {...result} />);
}

describe.each([
  ["evaluate", evaluated],
  ["serialize", serialized],
])("the format of an imported document in %s", (_, renderWith) => {
  describe.each(["compile-once", "compile-per-occurrence"] as const)(
    "with %s",
    (sourcesCompilation) => {
      const run = async (
        path: string,
        document: string,
        mdxOptions: MdxOptions,
        sources: Record<string, string> = {},
      ) => {
        const html = await renderWith(`import News from "${path}"\n\n<News />`, {
          sources: { [new URL(path, base).href]: document, ...sources },
          sourcesCompilation,
          parseFrontmatter: true,
          mdxOptions: { baseUrl: `${base}article.mdx`, ...mdxOptions },
        });
        return html.replaceAll("\n", "");
      };

      it.each(["./news.md", "./news.markdown", "./v1.2/news.md", "./news.md?v=1.mdx"])(
        'is Markdown for %s with "detect"',
        async (path) => {
          expect(await run(path, markdown, { format: "detect" })).toBe(rendered);
        },
      );

      it.each(["./news.mdx", "./news", "./news.md/note.mdx"])(
        'is MDX for %s with "detect"',
        async (path) => {
          expect(await run(path, "Sum: {1 + 1}", { format: "detect" })).toBe("<p>Sum: 2</p>");
        },
      );

      it.each([{}, { format: undefined }, { format: null }])(
        'is the same with %o as with "detect"',
        async (mdxOptions) => {
          expect(await run("./news.md", markdown, mdxOptions)).toBe(rendered);
          expect(await run("./news.mdx", "Sum: {1 + 1}", mdxOptions)).toBe("<p>Sum: 2</p>");
        },
      );

      it('is MDX for .md with "mdx"', async () => {
        const options: MdxOptions = { format: "mdx" };

        expect(await run("./news.md", "Sum: {1 + 1}", options)).toBe("<p>Sum: 2</p>");
        await expect(run("./news.md", markdown, options)).rejects.toThrow("news.md");
      });

      it('uses "mdExtensions"', async () => {
        const options: MdxOptions = { format: "detect", mdExtensions: [".txt"] };

        expect(await run("./news.txt", markdown, options)).toBe(rendered);
        expect(await run("./news.md", "Sum: {1 + 1}", options)).toBe("<p>Sum: 2</p>");
      });

      it("is chosen for each document, also in an imported one", async () => {
        const intro = 'import News from "./news.md"\n\nSum: {1 + 1}\n\n<News />';
        const html = await run(
          "./intro.mdx",
          intro,
          { format: "detect" },
          { [`${base}news.md`]: markdown },
        );

        expect(html).toBe(`<p>Sum: 2</p>${rendered}`);
      });

      it("adds the headings of a Markdown document to the composed AST", async () => {
        const headings: unknown[] = [];
        const collect = () => (tree: Root) => {
          for (const node of tree.children) {
            if (node.type === "element" && node.tagName === "h2") {
              headings.push([node.children[0], getSourceId(node)]);
            }
          }
        };

        await run("./news.md", markdown, {
          format: "detect",
          rehypePlugins: [operateOnlyInComposedAst(collect)],
        });

        expect(headings).toEqual([
          [expect.objectContaining({ value: "Subscribe" }), `${base}news.md`],
        ]);
      });
    },
  );
});
