/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root } from "hast";
import type { VFile } from "vfile";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { createFormattedMDXError } from "../src/lib/util.js";
import { evaluate, type EvaluateOptions } from "../src/rsc/index.js";

/** Returns the marked lines of the code frame, each followed by its marker. */
function marked(message: string): string[] {
  const lines = message.split("\n");
  return lines
    .filter((line, index) => line.startsWith(">") || lines[index - 1]?.startsWith(">"))
    .map((line) => line.replace(/^(?:> \d+| +) \| ?/, ""));
}

async function failure(source: string, options?: EvaluateOptions): Promise<Error> {
  const [evaluated, serialized] = await Promise.all([
    evaluate({ source, options }),
    serialize({ source, options }),
  ]);
  if (!("error" in evaluated) || !evaluated.error) throw new Error("evaluate did not fail");
  if (!("error" in serialized) || !serialized.error) throw new Error("serialize did not fail");
  expect(serialized.error.message).toBe(evaluated.error.message);
  return evaluated.error;
}

describe("the position of MDX syntax errors", () => {
  it.each<[name: string, source: string, reason: string, ...frame: string[]]>([
    // Tags
    [
      "a missing closing tag",
      "a\n\n<Toc toc={toc}>\n\n## H\n",
      "Expected a closing tag for `<Toc>`",
      "<Toc toc={toc}>",
      "^^^^^^^^^^^^^^^",
    ],
    [
      "a missing closing tag, over several lines",
      "a\n\n<Toc\n  toc={toc}\n>\n\nb\n",
      "Expected a closing tag for `<Toc>`",
      "<Toc",
      "^^^^",
      "  toc={toc}",
      "^^^^^^^^^^^",
      ">",
      "^",
    ],
    [
      "a missing closing tag inside a paragraph",
      "a\n\ntext <Toc toc={toc}> x\n",
      "before the end of `paragraph`",
      "text <Toc toc={toc}> x",
      "     ^^^^^^^^^^^^^^^",
    ],
    [
      "a missing closing tag at the end of the file",
      "<b>",
      "Expected a closing tag for `<b>`",
      "<b>",
      "^^^",
    ],
    [
      "an opening tag that does not end",
      "a\n\n<Toc toc={toc}\n\n## H\n",
      "Unexpected character `#`",
      "## H",
      "^",
    ],
    [
      "an opening tag at the end of the file",
      "a\n\n<b",
      "Unexpected end of file in name",
      "<b",
      "  ^",
    ],
    [
      "a wrong closing tag",
      "a\n\n<b>x</i>\n",
      "Unexpected closing tag `</i>`",
      "<b>x</i>",
      "    ^^^^",
    ],
    [
      "a wrong closing tag on another line",
      "<a>\n  <b>\n  </a>\n</b>\n",
      "Unexpected closing tag `</a>`",
      "  </a>",
      "  ^^^^",
    ],
    [
      "a closing tag without an opening tag",
      "a\n\n</b>\n",
      "Unexpected closing slash `/`",
      "</b>",
      " ^",
    ],
    [
      "a closing tag in text",
      "text </b> x\n",
      "Unexpected closing slash `/`",
      "text </b> x",
      "      ^",
    ],
    [
      "a closing tag in another block",
      "<div>\n\n*a</div>*\n",
      "Expected the closing tag `</div>`",
      "*a</div>*",
      "  ^^^^^^",
    ],
    ["a tag in a list item", "- <b>\n- x\n", "before the end of `listItem`", "- <b>", "  ^^^"],
    [
      "a tag in a block quote",
      "> <b>\n> x\n\nb\n",
      "before the end of `blockQuote`",
      "> <b>",
      "  ^^^",
    ],
    // Expressions and attributes
    [
      "an expression that does not end",
      "a } b {c",
      "Unexpected end of file in expression",
      "a } b {c",
      "        ^",
    ],
    [
      "an invalid expression",
      "a\n\n{1 + }\n",
      "Could not parse expression with acorn",
      "{1 + }",
      "     ^",
    ],
    [
      "an invalid expression in text",
      "text {a b} x\n",
      "Could not parse expression with acorn",
      "text {a b} x",
      "       ^",
    ],
    [
      "an invalid attribute value",
      "a\n\n<A b={1 +} />\n",
      "Could not parse expression with acorn",
      "<A b={1 +} />",
      "         ^",
    ],
    [
      "an invalid attribute",
      "a\n\n<A {b} />\n",
      "only spread elements are supported",
      "<A {b} />",
      "    ^",
    ],
    // Imports and exports
    [
      "an invalid export",
      "a\n\nexport const a = ;\n\nb\n",
      "Could not parse import/exports with acorn",
      "export const a = ;",
      "                 ^",
    ],
    [
      "an invalid export over several lines",
      "export const b = {\n  c: ,\n}\n\nb\n",
      "Could not parse import/exports with acorn",
      "  c: ,",
      "     ^",
    ],
    [
      "a statement that is not an import or export",
      "export const a = 1\nconst b = 2\n",
      "only import/exports are supported",
      "const b = 2",
      "^^^^^^^^^^^",
    ],
    // Markdown that MDX does not support
    ["an HTML comment", "a\n\n<!-- x -->\n", "to create a comment in MDX", "<!-- x -->", " ^"],
    [
      "an autolink",
      "a <https://x.com>\n",
      "to create a link in MDX",
      "a <https://x.com>",
      "         ^",
    ],
    [
      "a less than sign",
      "a < 5 and a <5\n",
      "Unexpected character `5`",
      "a < 5 and a <5",
      "             ^",
    ],
    // Columns
    ["a tab", "a\n\n-\ttext <b>\n", "Expected a closing tag", "-\ttext <b>", " \t     ^^^"],
    [
      "CRLF line ends",
      "a\r\n\r\ntext <b> x\r\n",
      "Expected a closing tag",
      "text <b> x",
      "     ^^^",
    ],
    // The columns count UTF-16 units, as MDX does.
    ["an emoji", "😀 <b> x\n", "Expected a closing tag", "😀 <b> x", "   ^^^"],
    [
      "a text that looks like a range",
      "see (1:1-1:5) <b> x\n",
      "Expected a closing tag",
      "see (1:1-1:5) <b> x",
      "              ^^^",
    ],
  ])("marks %s", async (_, source, reason, ...frame) => {
    const error = await failure(source);
    expect(error.message).toContain(reason);
    expect(marked(error.message)).toEqual(frame);
    expect(error.cause).toBeInstanceOf(Error);
  });

  it("marks an expression without an end on the last, empty line", async () => {
    const error = await failure("a\n\n{1 +\n\nb\n");
    expect(error.message).toContain("Unexpected end of file in expression");
    expect(error.message).toMatch(/\n> 6 \|\n {4}\| \^\n/);
  });

  it("shows two lines before and after the marked ones", async () => {
    const error = await failure("a\n\nb\n\n<b>\n\nc\n\nd\n");
    expect(error.message).toMatchInlineSnapshot(`
      "[next-mdx-remote-client] error compiling MDX:
      Expected a closing tag for \`<b>\` (5:1-5:4)

        3 | b
        4 |
      > 5 | <b>
          | ^^^
        6 |
        7 | c

      More information: https://mdxjs.com/docs/troubleshooting-mdx"
    `);
  });

  it("counts lines without the frontmatter, like the message of MDX", async () => {
    const error = await failure("---\ntitle: T\n---\na\n\n<b>\n", { parseFrontmatter: true });
    const [, line] = /\((\d+):1-/.exec(error.message)!;
    expect(error.message).toContain(`> ${line} | <b>`);
    expect(marked(error.message)).toEqual(["<b>", "^^^"]);
  });

  const baseUrl = "https://content.example/article.mdx";
  const sources = { "https://content.example/a.mdx": "x\n\n{1 + }\n" };
  const article = 'import A from "./a.mdx";\n\n<A />\n';

  it.each(["compile-once", "compile-per-occurrence"] as const)(
    "shows the lines of the article and of an imported document with %s",
    async (sourcesCompilation) => {
      const options = { sources, sourcesCompilation, mdxOptions: { baseUrl } };
      expect(marked((await failure(`${article}\n<Toc>\n`, options)).message)).toEqual([
        "<Toc>",
        "^^^^^",
      ]);

      const child = (await failure(article, options)).message;
      expect(marked(child)).toEqual(["{1 + }", "     ^"]);
      expect(child).toContain("> 3 |");
    },
  );

  it.each(["an ordinary plugin", "a plugin of a source"])(
    "marks the node that %s reports",
    async (name) => {
      const child = name !== "an ordinary plugin";
      const report = () => (tree: Root, file: VFile) => {
        const heading = tree.children.find(
          (node) => node.type === "element" && node.tagName === "h2",
        );
        if (heading) file.fail("Not allowed", heading);
      };
      const text = "a\n\n## Title\n\nb\n";
      const error = await failure(child ? article : text, {
        ...(child && { sources: { "https://content.example/a.mdx": text } }),
        mdxOptions: { baseUrl, rehypePlugins: [report] },
      });
      expect(error.message).toContain("Not allowed");
      expect(marked(error.message)).toEqual(["## Title", "^^^^^^^^"]);
    },
  );
});

describe("the position of other errors", () => {
  const source = "abc\n\ndef\n";
  const point = (line: unknown, column: unknown) => ({ line, column });
  const format = (fields: object, message = "Failed", text = source) => {
    const error = Object.assign(new Error(message), fields);
    const formatted = createFormattedMDXError(error, text);
    expect(formatted.message).toContain(message);
    expect(formatted.cause).toBe(error);
    return marked(formatted.message);
  };

  it("prefers a range in the message only inside the place", () => {
    const place = { start: point(1, 1), end: point(1, 4) };
    expect(format({ place }, "At (1:2-1:3)")).toEqual(["abc", " ^"]);
    expect(format({ place }, "At (1:1-1:4)")).toEqual(["abc", "^^^"]);
    expect(format({ place }, "At (3:1-3:2)")).toEqual(["abc", "^^^"]);
    expect(format({ place: { start: point(1, 2), end: point(1, 4) } }, "At (1:1-1:3)")).toEqual(
      ["abc", " ^^"],
    );
    expect(format({ place: point(3, 2) }, "At (1:1-1:4)")).toEqual(["def", " ^"]);
  });

  it("compares ranges over several lines and without a usable end", () => {
    const place = { start: point(1, 2), end: point(3, 2) };
    expect(format({ place }, "At (2:1-3:1)")).toEqual(["", "^", "def", "^"]);
    expect(format({ place }, "At (3:1-3:4)")).toEqual(["abc", " ^^", "", "^", "def", "^"]);
    expect(format({ place }, "At (3:1-9:1)")).toEqual(["def", "^"]);
  });

  it("prefers an explicit position", () => {
    const position = { start: point(3, 1), end: point(3, 3) };
    expect(format({ position, place: point(1, 1) }, "At (1:1-1:4)")).toEqual(["def", "^^"]);
  });

  it.each([
    ["no position", {}],
    ["a text", { place: "Berlin", position: "center" }],
    ["null", { place: null, position: null }],
    ["a line without a number", { place: { line: "1", column: 1 } }],
    ["a column without a line", { place: { column: 1 } }],
    ["empty points", { place: { start: point(null, null), end: point(null, null) } }],
    ["a start after the end of the source", { place: point(9, 1) }],
    ["a start before the first line", { place: point(0, 1) }],
    ["a fraction", { place: point(1.5, 1) }],
    ["a reversed range", { place: { start: point(3, 1), end: point(1, 1) } }],
    ["a reversed range on one line", { place: { start: point(1, 3), end: point(1, 1) } }],
  ])("shows no code frame for %s", (_, fields) => {
    expect(format(fields)).toEqual([]);
  });

  it("uses the next position when one is unusable", () => {
    expect(format({ position: { start: point(null, null) }, place: point(3, 1) })).toEqual([
      "def",
      "^",
    ]);
    expect(format({ place: point(9, 1) }, "At (3:1-3:3)")).toEqual(["def", "^^"]);
    expect(format({ place: point(3, 1) }, "Open 10:30-11:45")).toEqual(["def", "^"]);
    expect(format({}, "Open 10:30-11:45")).toEqual([]);
  });

  it("marks only the start when the end is unusable", () => {
    for (const end of [point(9, 3), point(null, null), undefined, "end"])
      expect(format({ place: { start: point(1, 2), end } })).toEqual(["abc", " ^"]);
  });

  it("keeps the marker on the line", () => {
    expect(format({ place: { start: point(1, 2), end: point(1, 50) } })).toEqual([
      "abc",
      " ^^",
    ]);
    expect(format({ place: point(1, 50) })).toEqual(["abc", "   ^"]);
    expect(format({ place: { line: 3 } })).toEqual(["def", "^"]);
    for (const column of [undefined, 0, NaN])
      expect(format({ place: point(3, column) })).toEqual(["def", "^"]);
  });

  it("marks only the start of a range over more than ten lines", () => {
    const text = "x\n".repeat(20);
    const place = (line: number) => ({ place: { start: point(1, 1), end: point(line, 2) } });
    expect(format(place(10), "Failed", text)).toHaveLength(20);
    expect(format(place(11), "Failed", text)).toEqual(["x", "^"]);
    // The range in the message still counts as inside the long place.
    expect(format(place(20), "At (15:1-15:2)", text)).toEqual(["x", "^"]);
  });

  it.each(["text", 42, null, undefined])("accepts %s as the thrown value", (value) => {
    const error = createFormattedMDXError(value, source);
    expect(error.message).toContain(String(value));
    expect(marked(error.message)).toEqual([]);
    expect(error.cause).toBe(value);
  });
});
