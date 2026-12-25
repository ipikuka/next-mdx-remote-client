/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root as HastRoot } from "hast";
import type { Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { describe, expect, it } from "vitest";

import { evaluate, MDXRemote, type EvaluateOptions } from "../src/rsc/index.js";
import { serialize, type SerializeOptions } from "../src/csr/serialize.js";

type MdxOptions = Pick<
  NonNullable<EvaluateOptions["mdxOptions"]> & NonNullable<SerializeOptions["mdxOptions"]>,
  "remarkPlugins" | "rehypePlugins" | "recmaPlugins"
>;

const thrown = new TypeError("Cannot read the value");

function brokenPlugin() {
  return () => {
    throw thrown;
  };
}

const lists: Array<[string, MdxOptions]> = [
  ["remark", { remarkPlugins: [brokenPlugin] }],
  ["rehype", { rehypePlugins: [brokenPlugin] }],
  ["recma", { recmaPlugins: [brokenPlugin] }],
];

/** Fails only in the imported document. */
const brokenInNote: Plugin<[], Root> = () => (_, file) => {
  if (String(file).includes("Note text")) throw thrown;
};

const baseUrl = "https://example.com/article.mdx";
const source = 'import Note from "./note.mdx"\n\n<Note />';
const sources = { "https://example.com/note.mdx": "Note text" };

const compositions = [
  ["SCF", "compile-once"],
  ["SICF", "compile-per-occurrence"],
] as const;

async function evaluateError(
  options: EvaluateOptions,
  text = "# Title",
): Promise<Error | undefined> {
  return (await evaluate({ source: text, options })).error;
}

async function serializeError(options: SerializeOptions, text = "# Title"): Promise<Error> {
  const result = await serialize({ source: text, options });
  if (!("error" in result)) throw new Error("An error was expected");

  // The same check as in Next.js: every field of a page prop must survive JSON.
  expect(JSON.parse(JSON.stringify(result.error))).toStrictEqual(result.error);
  return result.error;
}

describe("the cause of a compile error in evaluate", () => {
  it.each(lists)("is the error that a %s plugin threw", async (_, mdxOptions) => {
    const error = await evaluateError({ mdxOptions });

    expect(error?.message).toContain("error compiling MDX:\nCannot read the value\n");
    expect(error?.cause).toBe(thrown);
    expect(thrown.stack).toContain("test.error-cause.spec.tsx");
  });

  it("is the error of the plugin with modules", async () => {
    const error = await evaluateError({
      mdxOptions: { remarkPlugins: [brokenPlugin] },
      modules: {},
    });
    expect(error?.cause).toBe(thrown);
  });

  it.each(compositions)("is the error in an imported document in %s", async (_, mode) => {
    const error = await evaluateError(
      {
        mdxOptions: { baseUrl, remarkPlugins: [brokenInNote] },
        sources,
        sourcesCompilation: mode,
      },
      source,
    );
    expect(error?.cause).toBe(thrown);
  });

  it("keeps a thrown string in the message", async () => {
    const plugin = () => () => {
      throw "just a text";
    };
    const error = await evaluateError({ mdxOptions: { remarkPlugins: [plugin] } });

    expect(error?.message).toContain("error compiling MDX:\njust a text\n");
    expect(error?.cause).toBe("just a text");
  });

  it("is the parser error of a syntax error, with the same message and code frame", async () => {
    const error = await evaluateError({}, "Hi\n\n<Test>");

    expect(error?.message).toContain("Expected a closing tag for `<Test>` (3:1-3:7)");
    expect(error?.message).toContain("> 3 | <Test>");
    expect(error?.cause).toMatchObject({ source: "mdast-util-mdx-jsx" });
  });

  it("reaches onError of MDXRemote", async () => {
    const element = await MDXRemote({
      source: "# Title",
      options: { mdxOptions: { rehypePlugins: [brokenPlugin] } },
      onError: ({ error }) => <p>{(error.cause as Error).message}</p>,
    });
    expect(renderToStaticMarkup(element)).toBe("<p>Cannot read the value</p>");
  });
});

describe("the cause of a compile error in serialize", () => {
  const cause = {
    name: "TypeError",
    message: "Cannot read the value",
    stack: expect.stringContaining("test.error-cause.spec.tsx") as string,
  };

  it.each(lists)("is readable when a %s plugin threw", async (_, mdxOptions) => {
    const error = await serializeError({ mdxOptions });

    expect(error.message).toContain("error compiling MDX:\nCannot read the value\n");
    expect(error.cause).toEqual(cause);
  });

  it("is readable with enableModuleResolution", async () => {
    const error = await serializeError({
      enableModuleResolution: true,
      mdxOptions: { remarkPlugins: [brokenPlugin] },
    });
    expect(error.cause).toEqual(cause);
  });

  it.each(compositions)("is readable in an imported document in %s", async (_, mode) => {
    const error = await serializeError(
      {
        mdxOptions: { baseUrl, remarkPlugins: [brokenInNote] },
        sources,
        sourcesCompilation: mode,
      },
      source,
    );
    expect(error.cause).toEqual(cause);
  });

  it("has the parser error of a syntax error, without undefined fields", async () => {
    const error = await serializeError({}, "Hi\n\n<Test>");

    expect(error.message).toContain("> 3 | <Test>");
    expect(error.cause).toMatchObject({ source: "mdast-util-mdx-jsx" });
  });

  it("does not contain the tree of the document", async () => {
    const original = new Error("The original");
    const plugin: Plugin<[], HastRoot> = () => (tree, file) => {
      file.fail("A message", {
        ancestors: [tree],
        cause: original,
        ruleId: "rule",
        source: "rehype-test",
      });
    };
    const error = await serializeError({ mdxOptions: { rehypePlugins: [plugin] } });

    expect(error.cause).not.toHaveProperty("ancestors");
    expect(error.cause).toMatchObject({
      reason: "A message",
      ruleId: "rule",
      source: "rehype-test",
      cause: { message: "The original" },
    });
  });
});
