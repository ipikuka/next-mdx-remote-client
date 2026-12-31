/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { VFile } from "vfile";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

const value = "---\ntitle: Hi\n---\n# Hello {frontmatter.title}\n";
const perOccurrence = "compile-per-occurrence" as const;

/** Writes what it receives into the data of the file. */
const plugin = () => (_: unknown, file: VFile) => {
  file.data.received = [file.path, file.data.author];
};

const shared = { parseFrontmatter: true, mdxOptions: { remarkPlugins: [plugin] } };

async function evaluateToHtml(source: VFile, options: object) {
  const { content, error, frontmatter } = await evaluate({ source, options });
  if (error) throw error;
  return { frontmatter, output: renderToStaticMarkup(content) };
}

async function serializeToCode(source: VFile, options: object) {
  const result = await serialize({ source, options });
  if ("error" in result) throw result.error;
  return { frontmatter: result.frontmatter, output: result.compiledSource };
}

describe.each([
  ["evaluate", evaluateToHtml, {}],
  ["evaluate with modules", evaluateToHtml, { modules: {} }],
  ["evaluate with SCF", evaluateToHtml, { sources: {} }],
  ["evaluate with SICF", evaluateToHtml, { sources: {}, sourcesCompilation: perOccurrence }],
  ["serialize", serializeToCode, {}],
  ["serialize with modules", serializeToCode, { enableModuleResolution: true }],
  ["serialize with SCF", serializeToCode, { sources: {} }],
  ["serialize with SICF", serializeToCode, { sources: {}, sourcesCompilation: perOccurrence }],
])("a vfile as the source of %s", (_, run, extra) => {
  const options = { ...shared, ...extra };
  const createSource = () =>
    new VFile({ path: "data/x.mdx", value, data: { author: "Alice" } });

  it("can be used again", async () => {
    const source = createSource();
    const first = await run(source, options);

    expect(first.frontmatter).toEqual({ title: "Hi" });
    expect(await run(source, options)).toEqual(first);
  });

  it("can be used in two calls at the same time", async () => {
    const source = createSource();
    const [first, second] = await Promise.all([run(source, options), run(source, options)]);

    expect(first.frontmatter).toEqual({ title: "Hi" });
    expect(second).toEqual(first);
  });

  it("keeps its value and shares its data with the plugins", async () => {
    const source = createSource();
    await run(source, options);

    expect(String(source)).toBe(value);
    expect(source.data.received).toEqual(["data/x.mdx", "Alice"]);
  });
});
