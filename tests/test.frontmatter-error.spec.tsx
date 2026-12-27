/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { evaluate, MDXRemote } from "../src/rsc/index.js";

const base = "https://content.example/";
const invalid = "---\nauthor: Alice\ntitle: Release: 2.0\n---\n\nHi";
const sources = { [`${base}note.mdx`]: invalid };
const perOccurrence = "compile-per-occurrence" as const;
const shared = { parseFrontmatter: true, mdxOptions: { baseUrl: `${base}article.mdx` } };

const message = (
  name: string,
) => `[next-mdx-remote-client] error parsing the frontmatter${name}:
Nested mappings are not allowed in compact mappings at line 2, column 8:

title: Release: 2.0
       ^

Line numbers do not count the opening "---": this is line 3 of the file.`;

describe.each([
  ["evaluate", evaluate, {}],
  ["evaluate with modules", evaluate, { modules: {} }],
  ["evaluate with SCF", evaluate, { sources }],
  ["evaluate with SICF", evaluate, { sources, sourcesCompilation: perOccurrence }],
  ["serialize", serialize, {}],
  ["serialize with modules", serialize, { enableModuleResolution: true }],
  ["serialize with SCF", serialize, { sources }],
  ["serialize with SICF", serialize, { sources, sourcesCompilation: perOccurrence }],
])("invalid frontmatter in %s", (_, run, extra) => {
  it("is returned as an error of the article", async () => {
    const scope = { site: "Blog" };
    const result = await run({ source: invalid, options: { ...shared, ...extra, scope } });

    expect(result).toHaveProperty("error.message", message(""));
    expect(result.frontmatter).toEqual({});
    expect(result.scope).toEqual(scope);
  });
});

it.each([
  ["evaluate with SCF", evaluate, { sources }],
  ["evaluate with SICF", evaluate, { sources, sourcesCompilation: perOccurrence }],
  ["serialize with SCF", serialize, { sources }],
  ["serialize with SICF", serialize, { sources, sourcesCompilation: perOccurrence }],
])("names the imported document with invalid frontmatter in %s", async (_, run, extra) => {
  const result = await run({
    source: 'import Note from "./note.mdx"\n\n<Note />',
    options: { ...shared, ...extra },
  });

  expect(result).toHaveProperty("error.message", message(" in note.mdx"));
});

it("leaves out the line of the file when the YAML error has no position", async () => {
  const { error } = await evaluate({
    source: "---\ntitle: *unknown\n---\n\nHi",
    options: { parseFrontmatter: true },
  });

  expect(error?.message).toMatch(
    /^\[next-mdx-remote-client\] error parsing the frontmatter:\n/,
  );
  expect(error?.message).not.toContain("of the file");
  expect(error?.cause).toBeInstanceOf(Error);
});

it("reaches onError of MDXRemote, which otherwise throws", async () => {
  const props = { source: invalid, options: shared };
  const element = await MDXRemote({ ...props, onError: ({ error }) => <p>{error.message}</p> });

  expect(renderToStaticMarkup(element)).toContain("error parsing the frontmatter");
  await expect(MDXRemote(props)).rejects.toThrow("error parsing the frontmatter");
});

it("still rejects when the source itself fails", async () => {
  const source = {
    message() {},
    messages: [],
    data: {},
    toString(): string {
      throw new Error("Source read");
    },
  };

  for (const run of [evaluate, serialize]) {
    await expect(run({ source: source as never, options: shared })).rejects.toThrow(
      "Source read",
    );
  }
});
