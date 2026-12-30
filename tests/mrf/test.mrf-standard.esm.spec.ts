/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { createHash } from "node:crypto";
import { expect, it } from "vitest";

import { hydrate } from "../../src/csr/index.js";
import { evaluate } from "../../src/rsc/index.js";
import { serialize, type SerializeOptions } from "../../src/csr/serialize.js";

// SHA-256 of the exact standard serializer output of v3.0.0 with @mdx-js/mdx 3.2.0.
it.each([
  ["# Baseline", "9aecbe5f974fb9365a9e2275544991e690f571185793f91a5d7d4cbe792d466c"],
  [
    'import { value } from "./fixture.mjs";\n\n{value}',
    "5aeff5ab09bf8f4b8a44020130e3a0f4a903d378eae09f40ac1552f27e7837b8",
  ],
])("preserves standard compiled bytes for %s", async (source, expected) => {
  const cases: (SerializeOptions | undefined)[] = [
    undefined,
    { enableModuleResolution: undefined },
    { enableModuleResolution: false },
  ];
  for (const options of cases) {
    const result = await serialize({ source, options });
    if ("error" in result) throw result.error;
    expect(createHash("sha256").update(result.compiledSource).digest("hex")).toBe(expected);
  }
});

it("keeps native RSC imports for omitted and undefined modules", async () => {
  const source =
    'import { basename } from "node:path";\nexport const result = basename("/x/y");';
  const mdxOptions = { baseUrl: import.meta.url };
  for (const options of [{ mdxOptions }, { mdxOptions, modules: undefined }]) {
    const result = await evaluate({ source, options });
    expect(result.error).toBeUndefined();
    expect(result.mod).toEqual({ result: "y" });
    expect(result.mod.default).toBe(result.content.type);
  }
});

it("loads natively without a registry when the fallback is not disabled, including for a relative native import", async () => {
  const source =
    'import { double } from "../context/hybrid-native.mjs?standard";\nexport const value = double(10);';
  const mdxOptions = { baseUrl: import.meta.url };
  for (const options of [
    { mdxOptions, disableNativeImportFallback: undefined },
    { mdxOptions, modules: undefined, disableNativeImportFallback: false },
  ]) {
    const result = await evaluate({ source, options });
    expect(result.error).toBeUndefined();
    expect(result.mod.value).toBe(20);
  }
});

it("uses native dynamic imports in standard output even when CSR receives a registry", async () => {
  const result = await serialize({
    source: 'export const load = () => import("node:path");',
    options: { mdxOptions: { baseUrl: import.meta.url } },
  });
  if ("error" in result) throw result.error;
  const { mod, error } = hydrate({ ...result, modules: { "node:path": { sentinel: true } } });
  expect(error).toBeUndefined();
  if (typeof mod.load !== "function") throw new Error("Expected the load export");
  await expect(mod.load()).resolves.toHaveProperty("basename", expect.any(Function));
});
