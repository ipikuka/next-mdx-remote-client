/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { render as rtlRender } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { expect, it, vi } from "vitest";

import { MDXClient } from "../../src/csr/index.js";
import { serialize } from "../../src/csr/serialize.js";
import { evaluate, MDXRemote, type Modules } from "../../src/rsc/index.js";
import { createModuleResolution } from "../../src/lib/mrf/module-registry.js";

const source = "---\ntitle: Example\n---\n# Hello";
const addData: Plugin = () => (_tree, file) => {
  file.data.label = "Hello";
};

it("preserves opted-in serialization of VFiles, copied scope and formatted errors", async () => {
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
        enableModuleResolution: true,
        parseFrontmatter: true,
        mdxOptions: { remarkPlugins: [addData] },
        vfileDataIntoScope: option,
      },
    });
    expect(result).not.toHaveProperty("error");
    expect(result.frontmatter).toEqual({ title: "Example" });
    expect(result.scope).toEqual(expected);
    expect(result).toHaveProperty("compiledSource");
    expect(String(file)).toBe(source);
  }

  const fileOptions = await serialize({
    source: { value: "# Options" },
    options: { enableModuleResolution: true },
  });
  expect(fileOptions).toHaveProperty("compiledSource");
  const broken = await serialize({
    source: "<Open>",
    options: { enableModuleResolution: true },
  });
  expect(broken).toHaveProperty("error.message", expect.stringMatching(/error compiling MDX/));
  const fail: Plugin = () => () => {
    throw new Error("Plugin failed without source coordinates");
  };

  const failed = await serialize({
    source: "# Input",
    options: { enableModuleResolution: true, mdxOptions: { recmaPlugins: [fail] } },
  });
  expect(failed).toHaveProperty(
    "error.message",
    expect.stringContaining("Plugin failed without source coordinates"),
  );
});

it("preserves opted-in RSC and CSR error rendering and debug output", async () => {
  const error = 'Module "missing" is not registered';
  const escapedError = "Module &quot;missing&quot; is not registered";
  const source = 'import "missing";';
  const registryOnly = {
    modules: {},
    disableNativeImports: true,
  };
  const onError = ({ error }: { error: Error }) => <p>{error.message}</p>;
  await expect(MDXRemote({ source, options: registryOnly })).rejects.toThrow(error);
  expect(
    renderToStaticMarkup(await MDXRemote({ source, options: registryOnly, onError })),
  ).toContain(escapedError);

  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

  try {
    expect(
      (
        await evaluate({
          source: "# Debug",
          options: {
            modules: {},
            printCompiledSource: true,
          },
        })
      ).error,
    ).toBeUndefined();
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("function MDXContent"));
  } finally {
    log.mockRestore();
  }

  const result = await serialize({ source, options: { enableModuleResolution: true } });
  if ("error" in result) throw result.error;
  expect(() => renderToStaticMarkup(<MDXClient {...result} modules={{}} />)).toThrow(error);
  expect(
    renderToStaticMarkup(<MDXClient {...result} modules={{}} onError={onError} />),
  ).toContain(escapedError);
  expect(renderToStaticMarkup(<MDXClient compiledSource="throw 0;" modules={{}} />)).toContain(
    "mdx-empty",
  );
});

it("asks for a forgotten enableModuleResolution only when modules are supplied", async () => {
  const hint = 'Did you forget "enableModuleResolution: true" in "serialize"?';
  const onError = ({ error }: { error: Error }) => error.message;
  const render = async (source: string, modules?: Modules) => {
    const result = await serialize({ source });
    if ("error" in result) throw result.error;
    return <MDXClient {...result} modules={modules} onError={onError} />;
  };

  const imported = 'import Chart from "pkg"\n\n<Chart />';
  const authored = 'export const value = await fetch("x")';
  const { container } = rtlRender(await render(imported, { pkg: {} }));
  expect(container.textContent).toContain(hint);
  for (const element of [await render(imported), await render(authored, {})]) {
    const { container } = rtlRender(element);
    expect(container.textContent).toContain("await is only valid");
    expect(container.textContent).not.toContain(hint);
  }
});

it("reports invalid RSC registries and resolves dynamic keys supplied with a runtime URL", async () => {
  const result = await evaluate({
    source: 'import "pkg";',
    options: { modules: null as unknown as Modules },
  });
  expect(result.error?.message).toContain("Expected a registry");
  const missing = await evaluate({
    source: 'import "pkg";',
    options: { modules: {}, disableNativeImports: true },
  });
  expect(missing.error?.message).toContain('Module "pkg" is not registered');
  const ns = {};
  const resolver = createModuleResolution({ "https://example.test/asset": ns });
  await expect(
    resolver.resolveDynamic("/asset", new URL("https://example.test/article.mdx")),
  ).resolves.toBe(ns);
});
