/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

import { evaluate, type EvaluateOptions } from "../../src/rsc/index.js";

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

const remote = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const leaf = "https://content.example/leaf.mdx";
const local = (path: string) => new URL(path, import.meta.url).href;

describe.each([
  ["[source composition in mdx]", { sources: {} }],
  [
    "[source instance composition in mdx]",
    { sources: {}, sourcesCompilation: "compile-per-occurrence" },
  ],
] satisfies [string, EvaluateOptions][])("%s", (prefix, feature) => {
  const run = (source: string, options: EvaluateOptions = {}) =>
    evaluate({
      source,
      options: { ...feature, mdxOptions: { baseUrl: remote }, ...options },
    });
  const explained = (key: string) =>
    `${prefix} Module "${key}" is not registered in "sources", and its native import failed: `;

  it("names a root or nested document that is missing from sources", async () => {
    const nested = { [note]: 'import Leaf from "./leaf.mdx"\n\n<Leaf />' };
    for (const [sources, key] of [
      [{}, note],
      [nested, leaf],
    ] as const) {
      const { error } = await run('import Note from "./note.mdx"\n\n<Note />', { sources });
      expect(error?.message.startsWith(explained(key))).toBe(true);
      expect(error?.message).toContain("Only URLs with a scheme in");
      expect(error).toMatchObject({
        code: "ERR_UNSUPPORTED_ESM_URL_SCHEME",
        cause: { code: "ERR_UNSUPPORTED_ESM_URL_SCHEME" },
      });
    }
  });

  it("names a missing package, a missing file and an unreadable extension", async () => {
    const mdxOptions = { baseUrl: import.meta.url };
    for (const [specifier, key, code] of [
      ["nmrc-absent-package", "nmrc-absent-package", "ERR_MODULE_NOT_FOUND"],
      ["./absent.mdx", local("./absent.mdx"), "ERR_MODULE_NOT_FOUND"],
      ["../../README.md", local("../../README.md"), "ERR_UNKNOWN_FILE_EXTENSION"],
    ]) {
      const { error } = await run(`import ${JSON.stringify(specifier)}`, { mdxOptions });
      expect(error?.message.startsWith(explained(key))).toBe(true);
      expect(error).toMatchObject({ code });
    }
  });

  it("explains a rejected dynamic import", async () => {
    const { mod, error } = await run('export const load = () => import("./note.mdx")');
    expect(error).toBeUndefined();
    await expect((mod.load as () => Promise<unknown>)()).rejects.toThrow(explained(note));
  });

  it("keeps successful imports and errors thrown by a loaded module", async () => {
    const mdxOptions = { baseUrl: import.meta.url };
    const loaded = await run('export { sep } from "node:path"', { mdxOptions });
    expect(loaded.error).toBeUndefined();
    expect(typeof loaded.mod.sep).toBe("string");
    const { error } = await run('import "../context/hybrid-failure.mjs"', { mdxOptions });
    expect(error?.message).toBe("Native module initialization failed");
  });
});

it("leaves errors of MRF alone unchanged", async () => {
  const { error } = await evaluate({
    source: 'import "./note.mdx"',
    options: { modules: {}, mdxOptions: { baseUrl: remote } },
  });
  expect(error).toMatchObject({ code: "ERR_UNSUPPORTED_ESM_URL_SCHEME" });
  expect(error?.message).not.toContain("is not registered");
});
