/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Element, Root as HastRoot } from "hast";
import type { Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import type { PluggableList, Plugin } from "unified";
import { describe, expect, it } from "vitest";

import {
  evaluate,
  getSourceId,
  MDXRemote,
  operateInComposedAst,
  operateOnlyInComposedAst,
  type EvaluateOptions,
} from "../../src/rsc/index.js";
import { serialize, type SerializeOptions } from "../../src/csr/serialize.js";

type Options = Pick<EvaluateOptions, "mdxOptions" | "modules" | "sources"> &
  Pick<SerializeOptions, "mdxOptions">;

function headings(tree: HastRoot): Element[] {
  return tree.children.filter(
    (node): node is Element => node.type === "element" && node.tagName === "h1",
  );
}

const slug: Plugin<[], HastRoot> = () => (tree) => {
  for (const heading of headings(tree)) heading.properties.id = "the-id";
};

const toc: Plugin<[], HastRoot> = () => (tree, file) => {
  file.data.toc = headings(tree).map((heading) => heading.properties.id ?? "no id");
};

/** Appends its label, so the order and the number of the runs are visible. */
const label: Plugin<[{ name: string }?], Root> = (options) => (_, file) => {
  file.data.toc = [...((file.data.toc as string[] | undefined) ?? []), options?.name ?? "none"];
};

const apis = {
  async evaluate(options: Options) {
    const result = await evaluate({
      source: "# Title",
      options: { ...options, vfileDataIntoScope: "toc" },
    });
    if (result.error) throw result.error;
    return result.scope.toc;
  },
  async serialize({ mdxOptions, sources }: Options) {
    const result = await serialize({
      source: "# Title",
      options: { mdxOptions, sources, vfileDataIntoScope: "toc" },
    });
    if ("error" in result) throw new Error(result.error.message);
    return (result.scope as Record<string, unknown>).toc;
  },
};

describe.each(Object.entries(apis))("wrapped plugins without sources in %s", (_, tocOf) => {
  const remark = (remarkPlugins: PluggableList) => tocOf({ mdxOptions: { remarkPlugins } });

  it("gives the same table of contents without and with an empty registry", async () => {
    // The collector is listed before the plugin that adds the IDs.
    const mdxOptions = { rehypePlugins: [operateOnlyInComposedAst(toc), slug] };
    expect(await tocOf({ mdxOptions })).toEqual(["the-id"]);
    expect(await tocOf({ mdxOptions, sources: {} })).toEqual(["the-id"]);
  });

  it("runs operateInComposedAst in its place and operateOnlyInComposedAst last", async () => {
    expect(
      await remark([
        { plugins: [[operateOnlyInComposedAst(label), { name: "only" }]] },
        [operateInComposedAst(label), { name: "both" }],
      ]),
    ).toEqual(["both", "only"]);
  });

  it("keeps repeated registrations and their options separate", async () => {
    const only = operateOnlyInComposedAst(label);
    expect(
      await remark([
        [label, { name: "ordinary" }],
        [only, { name: "first" }],
        [only, { name: "second" }],
        [only, true],
        [only, false],
      ]),
    ).toEqual(["ordinary", "first", "second", "none"]);
  });
});

it("runs wrapped plugins with modules alone and in MDXRemote", async () => {
  const mdxOptions = { rehypePlugins: [slug, operateOnlyInComposedAst(toc)] };
  expect(await apis.evaluate({ mdxOptions, modules: {} })).toEqual(["the-id"]);
  const content = await MDXRemote({
    source: "# Title\n\n{String(toc)}",
    options: { mdxOptions, vfileDataIntoScope: "toc" },
  });
  expect(renderToStaticMarkup(content)).toBe('<h1 id="the-id">Title</h1>\nthe-id');
});

it("resolves the source of a node and applies tree changes to the page", async () => {
  const ids: (string | undefined)[] = [];
  const change: Plugin<[], HastRoot> = () => (tree) => {
    ids.push(getSourceId(tree));
    for (const heading of headings(tree)) heading.properties.id = "changed";
  };

  const rehypePlugins = [operateOnlyInComposedAst(change)];
  const { content, error } = await evaluate({
    source: "# Title",
    options: { mdxOptions: { rehypePlugins } },
  });
  expect(error).toBeUndefined();
  expect(renderToStaticMarkup(content)).toBe('<h1 id="changed">Title</h1>');
  expect(ids).toEqual([undefined]);
});
