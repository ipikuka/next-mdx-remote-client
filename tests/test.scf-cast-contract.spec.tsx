/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import type {} from "mdast-util-mdx";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin, TransformCallback } from "unified";
import type { VFile } from "vfile";
import { describe, expect, expectTypeOf, it } from "vitest";

import { evaluate, operateInComposedAst, operateOnlyInComposedAst } from "../src/rsc/index.js";

const baseUrl = "https://content.example/root.mdx";
const intrinsicId = "https://content.example/intrinsic.mdx";
const childId = "https://content.example/child.mdx";
const source = `import intro from "./intrinsic.mdx";
import _Child from "./child.mdx";

# Root

<intro />

<_Child />`;

function registry(onRead: () => void) {
  return {
    get [intrinsicId]() {
      onRead();
      return "# Intrinsic";
    },
    [childId]: "# Child",
  };
}

describe("CAST stage contracts", () => {
  it("preserves lowercase intrinsic JSX in composed mdast even with a matching import", async () => {
    let reads = 0;
    const inspect: Plugin<[], MdastRoot> = () => (tree, file) => {
      file.data.headings = tree.children
        .filter((node) => node.type === "heading")
        .map((node) => node.children[0]);
      file.data.intrinsics = tree.children
        .filter((node) => node.type === "mdxJsxFlowElement")
        .map((node) => node.name);
    };

    const result = await evaluate({
      source,
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: registry(() => reads++),
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(inspect)] },
        vfileDataIntoScope: ["headings", "intrinsics"],
      },
    });
    if (result.error) throw result.error;
    expect(reads).toBe(1);
    expect(result.scope.headings).toMatchObject([
      { type: "text", value: "Root" },
      { type: "text", value: "Child" },
    ]);
    expect(result.scope.intrinsics).toEqual(["intro"]);
    expect(renderToStaticMarkup(result.content)).toContain("<h1>Child</h1>");
  });

  it("preserves lowercase intrinsic JSX in composed HAST even with a matching import", async () => {
    let reads = 0;
    const inspect: Plugin<[], HastRoot> = () => (tree, file) => {
      file.data.headings = tree.children.flatMap((node) =>
        node.type === "element" && node.tagName === "h1" ? [node.children[0]] : [],
      );
      file.data.intrinsics = tree.children
        .filter((node) => node.type === "mdxJsxFlowElement")
        .map((node) => node.name);
    };

    const result = await evaluate({
      source,
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: registry(() => reads++),
        mdxOptions: { baseUrl, rehypePlugins: [operateOnlyInComposedAst(inspect)] },
        vfileDataIntoScope: ["headings", "intrinsics"],
      },
    });
    if (result.error) throw result.error;
    expect(reads).toBe(1);
    expect(result.scope.headings).toMatchObject([
      { type: "text", value: "Root" },
      { type: "text", value: "Child" },
    ]);
    expect(result.scope.intrinsics).toEqual(["intro"]);
    expect(renderToStaticMarkup(result.content)).toContain("<h1>Child</h1>");
  });

  it("preserves plugin signatures and rejects declared AST conversions in both wrappers", () => {
    const remark: Plugin<[label: string], MdastRoot> = (label) => (tree, file) => {
      file.data.label = label;
      return tree;
    };

    const rehype: Plugin<[], HastRoot> = () => (tree) => tree;
    const mutation = () => (tree: MdastRoot) => {
      tree.children = [];
    };

    type Convert = Plugin<[], MdastRoot, HastRoot>;
    type Reverse = Plugin<[], HastRoot, MdastRoot>;
    type AsyncConvert = () => (tree: MdastRoot) => Promise<HastRoot>;
    type CallbackConvert = () => (
      tree: MdastRoot,
      file: VFile,
      next: TransformCallback<HastRoot>,
    ) => void;

    expectTypeOf(operateInComposedAst(remark)).toEqualTypeOf<typeof remark>();
    expectTypeOf(operateOnlyInComposedAst(rehype)).toEqualTypeOf<typeof rehype>();
    expectTypeOf(operateOnlyInComposedAst(mutation)).returns.toEqualTypeOf<
      ReturnType<typeof mutation>
    >();
    expectTypeOf(operateInComposedAst<Convert>)
      .parameter(0)
      .toBeNever();
    expectTypeOf(operateOnlyInComposedAst<Convert>)
      .parameter(0)
      .toBeNever();
    expectTypeOf(operateInComposedAst<Reverse>)
      .parameter(0)
      .toBeNever();
    expectTypeOf(operateOnlyInComposedAst<Reverse>)
      .parameter(0)
      .toBeNever();
    expectTypeOf(operateInComposedAst<AsyncConvert>)
      .parameter(0)
      .toBeNever();
    expectTypeOf(operateOnlyInComposedAst<CallbackConvert>)
      .parameter(0)
      .toBeNever();
  });
});
