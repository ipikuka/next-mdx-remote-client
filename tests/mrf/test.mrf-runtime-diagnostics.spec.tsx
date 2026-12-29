/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { hydrate } from "../../src/csr/index.js";
import { serialize } from "../../src/csr/serialize.js";

const missingRegistry =
  "[module resolution in mdx] No module registry supplied. Pass modules to execute this import.";

async function compile(source: string) {
  const result = await serialize({ source, options: { enableModuleResolution: true } });
  if ("error" in result) throw result.error;
  return result;
}

it("reports a missing registry synchronously even when a static import binds Error", async () => {
  const compiled = await compile('import Error from "ui";\n\n<Error />');
  const failed = hydrate(compiled);
  expect(failed.error).toBeInstanceOf(Error);
  expect(failed.error?.message).toBe(missingRegistry);
  expect(failed.mod).toEqual({});

  const loaded = hydrate({ ...compiled, modules: { ui: { default: () => <p>Loaded</p> } } });
  expect(loaded.error).toBeUndefined();
  expect(renderToStaticMarkup(loaded.content)).toBe("<p>Loaded</p>");
});

it("rejects a dynamic import only when called, independently of authored Error and globalThis", async () => {
  const compiled = await compile(`export const Error = null;
export const globalThis = null;
export const load = () => import("ui");`);
  const result = hydrate(compiled);
  expect(result.error).toBeUndefined();
  expect(result.mod.Error).toBeNull();
  expect(result.mod.globalThis).toBeNull();
  const load = result.mod.load as () => Promise<unknown>;
  const pending = load();
  expect(pending).toBeInstanceOf(Promise);
  await expect(pending).rejects.toThrow(missingRegistry);
  await expect(pending).rejects.toBeInstanceOf(Error);
});

it("protects runtime options from scope for static and deferred dynamic lookups without modules", async () => {
  const scope = { runMdxOptions: undefined, label: "Scope value" };
  const staticImport = await compile('import "ui";');
  expect(hydrate({ ...staticImport, scope }).error?.message).toBe(missingRegistry);

  const dynamicImport = await compile('export const load = () => import("ui");\n\n# {label}');
  const resolveDynamic = () => Promise.resolve({ default: "scope override" });
  const dynamicScope = { ...scope, runMdxOptions: { moduleResolution: { resolveDynamic } } };
  const result = hydrate({ ...dynamicImport, scope: dynamicScope });
  expect(result.error).toBeUndefined();
  expect(renderToStaticMarkup(result.content)).toBe("<h1>Scope value</h1>");
  await expect((result.mod.load as () => Promise<unknown>)()).rejects.toThrow(missingRegistry);
});

it("preserves standard scope values and frontmatter precedence without a registry", async () => {
  const serialized = await serialize({
    source: "# {label}: {frontmatter.category}",
    options: { scope: { label: "Standard", frontmatter: { category: "From scope" } } },
  });
  if ("error" in serialized) throw serialized.error;
  const result = hydrate(serialized);
  expect(result.error).toBeUndefined();
  expect(renderToStaticMarkup(result.content)).toBe("<h1>Standard: From scope</h1>");
  const withReservedKey = hydrate({
    ...serialized,
    scope: { ...serialized.scope, runMdxOptions: undefined },
  });
  expect(withReservedKey.error).toBeUndefined();
  expect(renderToStaticMarkup(withReservedKey.content)).toBe("<h1>Standard: From scope</h1>");
});
