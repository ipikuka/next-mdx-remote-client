/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

import { serialize } from "../../src/csr/serialize";
import { suggestSource } from "../../src/lib/scf/suggest-source";
import { evaluate } from "../../src/rsc";

// Vitest cannot run a native import, so the host does it.
vi.mock("../../src/lib/function-cache.js", async (original) => {
  const module = await original<typeof import("../../src/lib/function-cache.js")>();
  const { importFromHost } = createRequire(import.meta.url)(
    "../context/hybrid-host-loader.mjs",
  ) as {
    importFromHost: (key: string) => Promise<unknown>;
  };

  return {
    ...module,
    getConstructedFunction(...args: Parameters<typeof module.getConstructedFunction>) {
      if (args[2] === "return import(specifier);") return importFromHost;
      return module.getConstructedFunction(...args);
    },
  };
});

const base = "https://example.com/";
const sources = {
  [`${base}partials/Callout.mdx`]: "callout",
  [`${base}partials/Note.mdx`]: "note",
};
const suggestion = `\nDid you mean "${base}partials/Callout.mdx"?`;
const modes = ["compile-once", "compile-per-occurrence"] as const;

describe("suggestSource", () => {
  it.each([
    ["a missing letter", "partials/Calout.mdx"],
    ["two wrong letters", "partials/Kallouk.mdx"],
    ["an additional letter", "partials/Calllout.mdx"],
    ["another case", "partials/callout.mdx"],
    ["another folder", "Callout.mdx"],
    ["a missing extension", "partials/Callout"],
    ["another extension", "partials/Callout.md"],
  ])("finds the document for %s", (_, path) => {
    expect(suggestSource(base + path, sources)).toBe(suggestion);
  });

  it.each([
    ["another name", `${base}partials/Warning.mdx`],
    ["three wrong letters", `${base}partials/Kallauk.mdx`],
    ["a package", "date-fns"],
    ["a folder", `${base}partials/`],
  ])("finds nothing for %s", (_, key) => {
    expect(suggestSource(key, sources)).toBe("");
  });

  it("allows fewer typos in a short name", () => {
    expect(suggestSource("./a.mdx", { "./b.mdx": "" })).toBe("");
    expect(suggestSource("./nota.mdx", { "./note.mdx": "" })).toContain("./note.mdx");
    expect(suggestSource("./noda.mdx", { "./note.mdx": "" })).toBe("");
  });

  it("prefers the most similar key", () => {
    const keys = { "/x/y/note.mdx": "", "/tips/note.mdx": "", "/tips/notes.mdx": "" };

    expect(suggestSource("/tip/note.mdx", keys)).toContain('"/tips/note.mdx"');
    expect(suggestSource("/tips/notess.mdx", keys)).toContain('"/tips/notes.mdx"');
  });
});

describe.each(modes)("a misspelled document with %s", (sourcesCompilation) => {
  const source = 'import Callout from "./partials/Calout.mdx"\n\n<Callout />';
  const mdxOptions = { baseUrl: `${base}article.mdx` };
  const missing = `Module "${base}partials/Calout.mdx" is not registered`;

  it("is explained by evaluate", async () => {
    const { error } = await evaluate({
      source,
      options: { sources, sourcesCompilation, mdxOptions },
    });

    expect(error?.message).toContain(`${missing} in "sources", and its native import failed`);
    expect(error?.message.endsWith(suggestion)).toBe(true);
  });

  it.each([{ disableNativeImportFallback: true }, { disableImports: true }])(
    "is explained without native imports: %o",
    async (options) => {
      const { error } = await evaluate({
        // A re-export remains with "disableImports".
        source: 'export { default as Callout } from "./partials/Calout.mdx"',
        options: { sources, sourcesCompilation, mdxOptions, ...options },
      });

      expect(error?.message).toBe(`[module resolution in mdx] ${missing}${suggestion}`);
    },
  );

  it("is explained in an imported document", async () => {
    const { error } = await evaluate({
      source: 'import Intro from "./intro.mdx"\n\n<Intro />',
      options: {
        sources: { ...sources, [`${base}intro.mdx`]: source },
        sourcesCompilation,
        mdxOptions,
        disableNativeImportFallback: true,
      },
    });

    expect(error?.message).toBe(`[module resolution in mdx] ${missing}${suggestion}`);
  });

  it("is explained for a dynamic import", async () => {
    const { error } = await evaluate({
      source: 'export const callout = await import("./partials/Calout.mdx")',
      options: { sources, sourcesCompilation, mdxOptions, disableNativeImportFallback: true },
    });

    expect(error?.message).toBe(`[module resolution in mdx] ${missing}${suggestion}`);
  });

  it("is explained by serialize", async () => {
    const result = await serialize({
      source,
      options: { sources, sourcesCompilation, mdxOptions },
    });
    const { error } = result as { error?: Error };

    expect(error?.message).toContain(`${missing} in "sources"`);
    expect(error?.message.endsWith(suggestion)).toBe(true);
  });

  it("keeps the message when no document is similar", async () => {
    const { error } = await evaluate({
      source: 'import Other from "./other.mdx"\n\n<Other />',
      options: { sources, sourcesCompilation, mdxOptions, disableNativeImportFallback: true },
    });

    expect(error?.message).toBe(
      `[module resolution in mdx] Module "${base}other.mdx" is not registered`,
    );
  });
});
