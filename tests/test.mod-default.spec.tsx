/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { hydrate, type Modules } from "../src/csr/index.js";
import { serialize, type SerializeOptions } from "../src/csr/serialize.js";
import { evaluate, type EvaluateOptions } from "../src/rsc/index.js";

const baseUrl = "https://content.example/article.mdx";
const childUrl = "https://content.example/child.mdx";
const child = "export const count = 7;\n\n# Child";

type Options = EvaluateOptions & SerializeOptions;
type Run = (source: string, options?: Options, modules?: Modules) => ReturnType<typeof rsc>;

async function rsc(source: string, options: Options = {}, modules?: Modules) {
  const { content, mod, error } = await evaluate({ source, options: { ...options, modules } });
  if (error) throw error;
  return { content, mod };
}

async function csr(source: string, options: Options = {}, modules?: Modules) {
  const result = await serialize({ source, options });
  if ("error" in result) throw result.error;
  const { content, mod, error } = hydrate({ ...result, modules });
  if (error) throw error;
  return { content, mod };
}

describe.each([
  ["evaluate", rsc],
  ["serialize and hydrate", csr],
] satisfies [string, Run][])("mod.default in %s", (_, run) => {
  it.each([
    ["no feature", {}, undefined],
    ["disabled imports", { disableImports: true }, undefined],
    ["MRF", { enableModuleResolution: true }, {}],
    ["SCF", { sources: {} }, undefined],
    ["SICF", { sources: {}, sourcesCompilation: "compile-per-occurrence" }, undefined],
  ] satisfies [string, Options, Modules | undefined][])(
    "is readable but not enumerable with %s",
    async (_, options, modules) => {
      const { content, mod } = await run(child, options, modules);
      expect(mod.default).toBe(content.type);
      expect(Object.hasOwn(mod, "default")).toBe(true);
      expect(Object.keys(mod)).toEqual(["count"]);
      expect({ ...mod }).toStrictEqual({ count: 7 });
      expect(JSON.stringify(mod)).toBe('{"count":7}');
      const { default: Component, ...named } = mod;
      expect(Component).toBe(content.type);
      expect(named).toStrictEqual({ count: 7 });
    },
  );

  it.each([
    ["a default import", 'import Child from "./child.mdx"\n\n<Child />'],
    ["a renamed default", 'import { default as Child } from "./child.mdx"\n\n<Child />'],
    ["a namespace", 'import * as Child from "./child.mdx"\n\n<Child.default />'],
    [
      "a re-exported default",
      'import Child from "./child.mdx"\nexport { default as Again } from "./child.mdx"\n\n<Child />',
    ],
  ])("supplies a registered mod through %s", async (_, source) => {
    const { mod } = await run(child);
    const options = { enableModuleResolution: true, mdxOptions: { baseUrl } };
    const { content } = await run(source, options, { [childUrl]: mod });
    expect(renderToStaticMarkup(content)).toBe("<h1>Child</h1>");
  });

  it("needs an explicit default when a copy of mod is registered", async () => {
    const { mod } = await run(child);
    const source = 'import Child, { extra } from "./child.mdx"\n\n<Child />{extra}';
    const options = { enableModuleResolution: true, mdxOptions: { baseUrl } };
    const copy = { ...mod, extra: 1 };
    await expect(run(source, options, { [childUrl]: copy })).rejects.toThrow(
      `"default" is not registered for module "${childUrl}"`,
    );
    const complete = { ...mod, default: mod.default, extra: 1 };
    const { content } = await run(source, options, { [childUrl]: complete });
    expect(renderToStaticMarkup(content)).toBe("<h1>Child</h1>\n1");
  });

  it.each([
    ["SCF", { sources: {} }],
    ["SICF", { sources: {}, sourcesCompilation: "compile-per-occurrence" }],
  ] satisfies [string, Options][])("hides it in the namespace of a %s child", async (_, on) => {
    const { content, mod } = await run(
      'import * as Child from "./child.mdx"\nexport const names = Object.keys(Child);\n\n<Child.default />',
      { ...on, sources: { [childUrl]: child }, mdxOptions: { baseUrl } },
    );
    expect(mod.names).toEqual(["count"]);
    expect(renderToStaticMarkup(content)).toBe("<h1>Child</h1>");
  });
});
