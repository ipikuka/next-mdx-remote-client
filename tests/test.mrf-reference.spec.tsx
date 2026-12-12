/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { expect, it, vi } from "vitest";

import { MDXClient } from "../src/experimental/csr/index.js";
import { serialize } from "../src/experimental/csr/serialize.js";
import { evaluate, MDXRemote, type Modules } from "../src/experimental/rsc/index.js";
import { createModuleResolution } from "../src/experimental/lib/module-registry.js";
import { getConstructedFunction } from "../src/experimental/lib/function-cache.js";

const source = "---\ntitle: Example\n---\n# Hello";
const addData: Plugin = () => (_tree, file) => {
  file.data.label = "Hello";
};

it("preserves experimental serialization of VFiles, copied scope and formatted errors", async () => {
  const scopeModes = [
    { option: true as const, expected: { label: "Hello", matter: { title: "Example" } } },
    {
      option: ["label", { name: "label", as: "heading" }],
      expected: { label: "Hello", heading: "Hello" },
    },
    { option: { name: "label", as: "heading" }, expected: { heading: "Hello" } },
  ];
  for (const { option, expected } of scopeModes) {
    const file = new VFile(source);
    const result = await serialize({
      source: file,
      options: {
        parseFrontmatter: true,
        mdxOptions: { remarkPlugins: [addData] },
        vfileDataIntoScope: option,
      },
    });
    expect(result).not.toHaveProperty("error");
    expect(result.frontmatter).toEqual({ title: "Example" });
    expect(result.scope).toEqual(expected);
    expect(result).toHaveProperty("compiledSource", String(file));
  }
  const fileOptions = await serialize({ source: { value: "# Options" } });
  expect(fileOptions).toHaveProperty("compiledSource");
  const broken = await serialize({ source: "<Open>" });
  expect(broken).toHaveProperty("error.message", expect.stringMatching(/error compiling MDX/));
  const fail: Plugin = () => () => {
    throw new Error("Plugin failed without source coordinates");
  };
  const failed = await serialize({
    source: "# Input",
    options: { mdxOptions: { recmaPlugins: [fail] } },
  });
  expect(failed).toHaveProperty(
    "error.message",
    expect.stringContaining("Plugin failed without source coordinates"),
  );
});

it("preserves experimental RSC and CSR error rendering and debug output", async () => {
  const error = "No preloaded module";
  const source = 'import "missing";';
  const onError = ({ error }: { error: Error }) => <p>{error.message}</p>;
  await expect(MDXRemote({ source, options: { modules: {} } })).rejects.toThrow(error);
  expect(
    renderToStaticMarkup(await MDXRemote({ source, options: { modules: {} }, onError })),
  ).toContain(error);

  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  try {
    expect(
      (await evaluate({ source: "# Debug", options: { debug: { compiledSource: true } } }))
        .error,
    ).toBeUndefined();
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("function MDXContent"));
  } finally {
    log.mockRestore();
  }

  const result = await serialize({ source });
  if ("error" in result) throw result.error;
  expect(() => renderToStaticMarkup(<MDXClient {...result} />)).toThrow(error);
  expect(renderToStaticMarkup(<MDXClient {...result} onError={onError} />)).toContain(error);
  expect(renderToStaticMarkup(<MDXClient compiledSource="throw 0;" />)).toContain("mdx-empty");
});

it("reports invalid RSC registries and resolves dynamic keys supplied with a runtime URL", async () => {
  const result = await evaluate({
    source: 'import "pkg";',
    options: { modules: null as unknown as Modules },
  });
  expect(result.error?.message).toContain("Expected a registry");
  const missing = await evaluate({ source: 'import "pkg";', options: { modules: {} } });
  expect(missing.error?.message).toContain('No preloaded module for "pkg"');
  const ns = {};
  const resolver = createModuleResolution({ "https://example.test/asset": ns });
  await expect(
    resolver.resolveDynamic("/asset", new URL("https://example.test/article.mdx")),
  ).resolves.toBe(ns);
});

it("bounds the independent experimental constructed-function cache", () => {
  const first = getConstructedFunction("sync", [], "return 0;");
  for (let index = 1; index <= 64; index++) {
    expect(getConstructedFunction("sync", [], `return ${index};`)()).toBe(index);
  }
  expect(getConstructedFunction("sync", [], "return 0;")).not.toBe(first);
  const fullBudget = " ".repeat(1024 * 1024);
  expect(getConstructedFunction("sync", [], fullBudget)).not.toBe(
    getConstructedFunction("sync", [], fullBudget),
  );
});
