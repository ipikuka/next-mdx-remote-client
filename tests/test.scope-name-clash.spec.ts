/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { hydrate } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import { explainScopeClash } from "../src/lib/run.js";
import { evaluate, type EvaluateOptions } from "../src/rsc/index.js";

const base = "https://content.example/";
const modules = { pkg: { title: "Package" } };
const scope = { title: "Page", site: "Blog" };

/** Runs the same MDX in both routers. */
async function runBoth(source: string, options: EvaluateOptions) {
  const mdxOptions = { baseUrl: `${base}article.mdx` };
  const { modules, ...shared } = { ...options, mdxOptions };
  const serialized = await serialize({
    source,
    options: { ...shared, enableModuleResolution: true },
  });
  if ("error" in serialized) throw serialized.error;

  return {
    evaluated: await evaluate({ source, options: { ...shared, modules } }),
    hydrated: hydrate({ ...serialized, modules }),
  };
}

describe.each(["compile-once", "compile-per-occurrence"] as const)(
  "a name in scope that an imported document declares, with %s",
  (sourcesCompilation) => {
    it.each([
      ["a constant", 'export const title = "Note"', "Note"],
      ["an import", 'import { title } from "pkg"', "Package"],
      ["a destructured constant", 'export const { title } = { title: "Note" }', "Note"],
    ])("is the one of the document for %s", async (_, statement, expected) => {
      const note = `${statement}\n\nNote {title} {site}`;
      const { evaluated, hydrated } = await runBoth(
        'import Note from "./note.mdx"\n\nArticle {title}\n\n<Note />',
        { modules, scope, sourcesCompilation, sources: { [`${base}note.mdx`]: note } },
      );

      expect(evaluated.error).toBeUndefined();
      const html = renderToStaticMarkup(evaluated.content);
      expect(html).toContain("<p>Article Page</p>");
      expect(html).toContain(`<p>Note ${expected} Blog</p>`);
      expect(hydrated.error).toBeUndefined();
      expect(renderToStaticMarkup(hydrated.content)).toBe(html);
    });

    it("keeps the address of the document", async () => {
      const { mod, error } = await evaluate({
        source: 'export { title as noteTitle, url } from "./note.mdx"',
        options: {
          scope,
          sourcesCompilation,
          sources: {
            [`${base}note.mdx`]:
              'export const title = "Note"\nexport const url = import.meta.url',
          },
          mdxOptions: { baseUrl: `${base}article.mdx` },
        },
      });

      expect(error).toBeUndefined();
      expect(mod).toEqual({ noteTitle: "Note", url: `${base}note.mdx` });
    });

    it("still fails with an explanation in the article", async () => {
      const { evaluated, hydrated } = await runBoth('export const title = "Mine"\n\n{title}', {
        scope,
        sourcesCompilation,
        sources: {},
      });

      for (const { error } of [evaluated, hydrated]) {
        expect(error).toBeInstanceOf(SyntaxError);
        expect(error?.message).toBe(
          `Identifier 'title' has already been declared\n"title" is also in "scope". Rename one of them.`,
        );
      }
    });
  },
);

it.each([
  ["no registry", {}],
  ["a registry", { modules }],
  ["a registry only", { modules, disableNativeImportFallback: true }],
  ["disabled imports", { disableImports: true }],
])("explains the clash in the article with %s", async (_, options) => {
  const { error } = await evaluate({
    source: 'export const title = "Mine"',
    options: { ...options, scope },
  });

  expect(error?.message).toContain('"title" is also in "scope"');
  expect(error?.cause).toBeInstanceOf(SyntaxError);
});

it.each([
  ["Chrome and Node.js", "Identifier 'title' has already been declared"],
  ["Safari", "Cannot declare a const variable twice: 'title'."],
  ["Firefox", "redeclaration of formal parameter title"],
])("recognizes the message of %s", (_, message) => {
  const error = explainScopeClash(new SyntaxError(message), scope);
  expect(error).toHaveProperty(
    "message",
    expect.stringContaining('"title" is also in "scope"'),
  );
});

it.each([
  new SyntaxError("Unexpected token 'title'"),
  new SyntaxError("Identifier 'other' has already been declared"),
  new TypeError("Identifier 'title' has already been declared"),
])("keeps another error: %s", (error) => {
  expect(explainScopeClash(error, scope)).toBe(error);
});
