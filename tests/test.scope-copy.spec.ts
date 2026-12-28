/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Plugin } from "unified";
import { describe, expect, it } from "vitest";

import { operateOnlyInComposedAst, serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

const mdxOptions = { baseUrl: "https://content.example/article.mdx" };
const perOccurrence = "compile-per-occurrence" as const;

/** Puts the text of the document in `vfile.data.toc`; the first document takes longer. */
const toc: Plugin = () => async (_, file) => {
  file.data.toc = String(file);
  await new Promise((resolve) => setTimeout(resolve, String(file) === "First" ? 20 : 0));
};

describe.each([
  ["evaluate", evaluate, {}],
  ["evaluate with modules", evaluate, { modules: {} }],
  ["evaluate with SCF", evaluate, { sources: {} }],
  ["evaluate with SICF", evaluate, { sources: {}, sourcesCompilation: perOccurrence }],
  ["serialize", serialize, {}],
  ["serialize with modules", serialize, { enableModuleResolution: true }],
  ["serialize with SCF", serialize, { sources: {} }],
  ["serialize with SICF", serialize, { sources: {}, sourcesCompilation: perOccurrence }],
])("the scope given to %s", (_, run, extra) => {
  const call = (source: string, scope: Record<string, unknown>) =>
    run({
      source,
      options: {
        ...extra,
        scope,
        vfileDataIntoScope: "toc",
        mdxOptions: { ...mdxOptions, remarkPlugins: [toc] },
      },
    });

  it("can be shared by calls that run at the same time", async () => {
    const site = { name: "Blog" };
    const scope = { site };

    const [first, second] = await Promise.all([call("First", scope), call("Second", scope)]);

    expect(first).not.toHaveProperty("error");
    expect(second).not.toHaveProperty("error");
    expect(first.scope).toEqual({ site, toc: "First" });
    expect(second.scope).toEqual({ site, toc: "Second" });
    expect(first.scope!.site).toBe(site);
    expect(scope).toEqual({ site });
  });

  it("can be frozen", async () => {
    const result = await call("First", Object.freeze({ toc: "old" }));

    expect(result).not.toHaveProperty("error");
    expect(result.scope).toEqual({ toc: "First" });
  });
});

describe.each(["compile-once", "compile-per-occurrence"] as const)(
  "the scope of a serialize error with %s",
  (sourcesCompilation) => {
    const child = "https://content.example/child.mdx";
    const importChild = 'import Child from "./child.mdx"\n\n<Child />';

    const failInComposedAst = operateOnlyInComposedAst((() => () => {
      throw new Error("composed plugin failed");
    }) as Plugin);

    it.each([
      ["the article is invalid", "<!-- x -->", { [child]: "Child" }, []],
      ["an imported document is invalid", importChild, { [child]: "<!-- x -->" }, []],
      ["an import is missing", importChild, {}, []],
      ["a composed plugin throws", importChild, { [child]: "Child" }, [failInComposedAst]],
    ])("is the given scope when %s", async (_, source, sources, composedPlugins) => {
      const scope = { site: "Blog", toc: "old" };

      // No plugin writes "missing", so its value is `undefined`, which Next.js cannot serialize.
      const result = await serialize({
        source,
        options: {
          sources,
          sourcesCompilation,
          scope,
          vfileDataIntoScope: ["toc", "missing"],
          mdxOptions: { ...mdxOptions, remarkPlugins: [toc, ...composedPlugins] },
        },
      });

      expect(result).toHaveProperty("error");
      expect(result.scope).toStrictEqual({ site: "Blog", toc: "old" });
      expect(result.scope).not.toBe(scope);
    });
  },
);
