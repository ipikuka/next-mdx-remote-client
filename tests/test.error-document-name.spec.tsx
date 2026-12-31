/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { type Compatible, VFile } from "vfile";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { evaluate, type EvaluateOptions, MDXRemote } from "../src/rsc/index.js";

const syntaxError = "a <B> b";
const frontmatterError = "---\na: [1\n---\nHi";

const baseUrl = "https://example.com/article.mdx";

/** Returns the first line of the error message, which is the same in the three functions. */
async function firstLine(
  source: () => Compatible,
  options?: EvaluateOptions,
): Promise<string | undefined> {
  const [evaluated, serialized] = await Promise.all([
    evaluate({ source: source(), options: { parseFrontmatter: true, ...options } }),
    serialize({ source: source(), options: { parseFrontmatter: true, ...options } }),
  ]);

  const message = evaluated.error?.message;
  expect("error" in serialized && serialized.error?.message).toBe(message);
  // MDXRemote throws the error if it has no `onError`
  await expect(
    MDXRemote({ source: source(), options: { parseFrontmatter: true, ...options } }),
  ).rejects.toHaveProperty("message", message);

  return message?.split("\n")[0];
}

describe.each([
  ["a syntax error", syntaxError, "error compiling MDX"],
  ["an invalid frontmatter", frontmatterError, "error parsing the frontmatter"],
])("the name of the document in the message of %s", (_, value, text) => {
  it.each([
    ["a relative path", "data/x.mdx", "data/x.mdx"],
    ["an absolute path in the project", "/app/data/x.mdx", "data/x.mdx"],
    ["an absolute path in the project, on Windows", "C:\\app\\data\\x.mdx", "data\\x.mdx"],
    ["an absolute path outside the project", "/srv/content/blog/x.mdx", ".../blog/x.mdx"],
    ["an absolute path on another drive", "D:\\content\\blog\\x.mdx", "...\\blog\\x.mdx"],
    ["a file URL", "file:///srv/content/blog/x.mdx", ".../blog/x.mdx"],
    ["a file at the root of the disk", "/x.mdx", ".../x.mdx"],
    ["a folder that only starts like the project", "/app-2/blog/x.mdx", ".../blog/x.mdx"],
    ["a relative path outside the project", "../content/blog/x.mdx", "../content/blog/x.mdx"],
  ])("is the path of the article: %s", async (_, path, name) => {
    const cwd = path.startsWith("C:") ? "C:\\app" : "/app";

    expect(await firstLine(() => new VFile({ cwd, path, value }))).toBe(
      `[next-mdx-remote-client] ${text} in ${name}:`,
    );
  });

  it("is the path of the article if the source is an object with value and path", async () => {
    expect(await firstLine(() => ({ path: "data/x.mdx", value }))).toBe(
      `[next-mdx-remote-client] ${text} in data/x.mdx:`,
    );
  });

  it.each([
    ["a string", () => value],
    ["a vfile without a path", () => new VFile(value)],
  ])("is missing if the article is %s", async (_, source) => {
    expect(await firstLine(source)).toBe(`[next-mdx-remote-client] ${text}:`);
  });

  it.each([undefined, "compile-once", "compile-per-occurrence"] as const)(
    "is the imported document, not the article, with sourcesCompilation %s",
    async (sourcesCompilation) => {
      const article = 'import Note from "./note.mdx"\n\n<Note />';

      expect(
        await firstLine(() => new VFile({ path: "data/x.mdx", value: article }), {
          sources: { "https://example.com/note.mdx": value },
          sourcesCompilation,
          mdxOptions: { baseUrl },
        }),
      ).toBe(`[next-mdx-remote-client] ${text} in note.mdx:`);
    },
  );

  it("is the path of the article with modules and sources", async () => {
    const source = () => new VFile({ path: "data/x.mdx", value });
    const expected = `[next-mdx-remote-client] ${text} in data/x.mdx:`;

    expect(await firstLine(source, { modules: {} })).toBe(expected);
    expect(await firstLine(source, { sources: {} })).toBe(expected);
    expect(
      await firstLine(source, {
        sources: {},
        sourcesCompilation: "compile-per-occurrence",
      }),
    ).toBe(expected);
  });
});
