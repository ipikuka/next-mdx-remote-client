/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Element, Root as HastRoot, RootContent } from "hast";
import type { Root as MdastRoot } from "mdast";
import type {} from "mdast-util-mdx";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  evaluate,
  getNodeDocumentId,
  operateInComposedAst,
  operateOnlyInComposedAst,
} from "../src/rsc/index.js";
import type { EvaluateProps } from "../src/rsc/types.js";

declare module "hast" {
  interface RootData {
    castTest?: unknown;
  }
}

const baseUrl = "https://content.example/root.mdx";
const childId = "https://content.example/child.mdx";
const leafId = "https://content.example/leaf.mdx";
const flags = { enableSourceComposition: true, enableComposedAst: true };

function headings(tree: HastRoot): Element[] {
  const found: Element[] = [];
  function walk(node: HastRoot | RootContent) {
    if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) found.push(node);
    if ("children" in node) for (const child of node.children) walk(child);
  }
  walk(tree);
  return found;
}

async function evaluated(props: EvaluateProps) {
  const result = await evaluate(props);
  if (result.error) throw result.error;
  return result;
}

describe("composed HAST", () => {
  it("assembles final HAST in occurrence order with existing IDs and independent copies", async () => {
    const ordinary: Plugin<[], HastRoot> = () => (tree) => {
      for (const heading of headings(tree)) {
        const id = getNodeDocumentId(heading);
        heading.properties.id = id === childId ? "child" : id === leafId ? "leaf" : "root";
      }
    };
    const captured: HastRoot[] = [];
    const outline: Plugin<[], HastRoot> = () => (tree, file) => {
      captured.push(tree);
      const nodes = headings(tree);
      file.data.toc = nodes.map((node) => node.properties.id);
      expect(nodes.map(getNodeDocumentId)).toEqual([
        undefined,
        childId,
        leafId,
        childId,
        leafId,
      ]);
      expect(nodes[1]).not.toBe(nodes[3]);
      expect(nodes[2]).not.toBe(nodes[4]);
      expect(getNodeDocumentId(tree)).toBeUndefined();
      expect(tree.children.some((node) => node.type === "mdxjsEsm")).toBe(false);
      nodes[1].properties.id = "analysis-only";
      expect(nodes[3].properties.id).toBe("child");
    };
    const wrapped = operateOnlyInComposedAst(outline);
    expectTypeOf(wrapped).toEqualTypeOf<typeof outline>();
    const result = await evaluated({
      source: 'import Child from "./child.mdx"\n\n# Root\n\n<Child />\n\n<Child />',
      options: {
        ...flags,
        sources: {
          [childId]: 'import Leaf from "./leaf.mdx"\n\n## Child\n\n<Leaf />',
          [leafId]: "### Leaf",
        },
        mdxOptions: { baseUrl, rehypePlugins: [ordinary, wrapped] },
        vfileDataIntoScope: "toc",
      },
    });
    expect(captured).toHaveLength(1);
    expect(result.scope.toc).toEqual(["root", "child", "leaf", "child", "leaf"]);
    expect(renderToStaticMarkup(result.content)).toContain('<h2 id="child">Child</h2>');
    expect(renderToStaticMarkup(result.content)).not.toContain("analysis-only");
  });

  it("uses independent stage trees and forwards a replacement VFile from remark to rehype", async () => {
    const file = new VFile({ data: { shared: "remark" } });
    const events: string[] = [];
    const replace: Plugin<[], MdastRoot> = () => (tree, analysis, next) => {
      expect(analysis).not.toBe(file);
      events.push("remark");
      tree.children = [];
      next(undefined, tree, file);
    };
    const ordinary: Plugin<[], HastRoot> = () => (tree) => {
      headings(tree)[0].properties.id = "ordinary";
    };
    const inspect: Plugin<[], HastRoot> = () => async (tree, analysis) => {
      events.push("rehype");
      expect(analysis).toBe(file);
      expect(analysis.data.shared).toBe("remark");
      expect(headings(tree)[0].properties.id).toBe("ordinary");
      analysis.data.shared = "rehype";
      analysis.data.headingCount = headings(tree).length;
      headings(tree)[0].properties.id = "composed";
    };
    const original = new VFile({ value: "# Root" });
    const result = await evaluated({
      source: original,
      options: {
        ...flags,
        mdxOptions: {
          remarkPlugins: [operateOnlyInComposedAst(replace)],
          rehypePlugins: [ordinary, operateOnlyInComposedAst(inspect)],
        },
        vfileDataIntoScope: true,
      },
    });
    expect(events).toEqual(["remark", "rehype"]);
    expect(result.scope.shared).toBe("rehype");
    expect(result.scope.headingCount).toBe(1);
    expect(original.data.shared).toBe("rehype");
    expect(renderToStaticMarkup(result.content)).toBe('<h1 id="ordinary">Root</h1>');
  });

  it("routes dual and composed-only rehype registrations with independent options", async () => {
    const seen: string[] = [];
    const plugin: Plugin<[string], HastRoot> = (label) => (tree) => {
      seen.push(label);
      headings(tree)[0].properties.id = label;
    };
    const dual = operateInComposedAst(plugin);
    const only = operateOnlyInComposedAst(plugin);
    const result = await evaluated({
      source: "# Root",
      options: {
        ...flags,
        mdxOptions: {
          rehypePlugins: [
            [dual, "ordinary"],
            {
              plugins: [
                [only, "first"],
                [only, "last"],
              ],
            },
          ],
        },
      },
    });
    expect(seen).toEqual(["ordinary", "ordinary", "first", "last"]);
    expect(renderToStaticMarkup(result.content)).toBe('<h1 id="ordinary">Root</h1>');
  });

  it("uses final rehype occurrences rather than earlier remark occurrences", async () => {
    const change: Plugin<[], HastRoot> = () => (tree) => {
      const use = tree.children.find((node) => node.type === "mdxJsxFlowElement");
      if (!use) return;
      tree.children = tree.children.filter((node) => node !== use);
      tree.children.push(structuredClone(use), structuredClone(use));
    };
    const inspect: Plugin<[], HastRoot> = () => (tree, file) => {
      file.data.count = headings(tree).length;
    };
    const result = await evaluated({
      source: 'import Child from "./child.mdx"\n\n<Child />',
      options: {
        ...flags,
        sources: { [childId]: "# Child" },
        mdxOptions: { baseUrl, rehypePlugins: [change, operateOnlyInComposedAst(inspect)] },
        vfileDataIntoScope: "count",
      },
    });
    expect(result.scope.count).toBe(2);
  });

  it("does not capture the inactive AST stage", async () => {
    const badMdast: Plugin<[], MdastRoot> = () => (tree) => {
      Object.assign((tree.data ??= {}), { castTest: () => undefined });
    };
    const badHast: Plugin<[], HastRoot> = () => (tree) => {
      tree.data = { castTest: () => undefined };
    };
    const remark: Plugin<[], MdastRoot> = () => (tree, file) => {
      expect(tree.type).toBe("root");
      file.data.active = "remark";
    };
    const rehype: Plugin<[], HastRoot> = () => (tree, file) => {
      expect(tree.type).toBe("root");
      file.data.active = "rehype";
    };
    const first = await evaluated({
      source: "# Root",
      options: {
        ...flags,
        mdxOptions: {
          remarkPlugins: [badMdast],
          rehypePlugins: [operateOnlyInComposedAst(rehype)],
        },
        vfileDataIntoScope: true,
      },
    });
    expect(first.scope.active).toBe("rehype");
    const second = await evaluated({
      source: "# Root",
      options: {
        ...flags,
        mdxOptions: {
          remarkPlugins: [operateOnlyInComposedAst(remark)],
          rehypePlugins: [badHast],
        },
        vfileDataIntoScope: true,
      },
    });
    expect(second.scope.active).toBe("remark");
  });

  it("defers HAST capture errors until the affected raw source contributes", async () => {
    const bad: Plugin<[], HastRoot> = () => (tree) => {
      if (getNodeDocumentId(tree) === childId) tree.data = { castTest: () => undefined };
    };
    const inspect = vi.fn<(tree: HastRoot) => void>();
    const plugin: Plugin<[], HastRoot> = () => (tree) => inspect(tree);
    const options = {
      ...flags,
      sources: { [childId]: "# Child" },
      mdxOptions: { baseUrl, rehypePlugins: [bad, operateOnlyInComposedAst(plugin)] },
    };
    await evaluated({ source: 'import Child from "./child.mdx"\n\n# Root', options });
    expect(inspect).toHaveBeenCalledTimes(1);
    const failure = await evaluate({
      source: 'import Child from "./child.mdx"\n\n<Child />',
      options,
    });
    expect(failure.error?.message).toContain(`Cannot capture "${childId}"`);
    expect(inspect).toHaveBeenCalledTimes(1);
  });

  it("requires effective CAST activation for rehype wrappers and permits disabled tuples", async () => {
    const plugin = vi.fn();
    const wrapped = operateInComposedAst(plugin);
    for (const enableSourceComposition of [undefined, true]) {
      const active = await evaluate({
        source: "# Root",
        options: { enableSourceComposition, mdxOptions: { rehypePlugins: [wrapped] } },
      });
      expect(active.error?.message).toContain("requires enableComposedAst");
      await evaluated({
        source: "# Root",
        options: { enableSourceComposition, mdxOptions: { rehypePlugins: [[wrapped, false]] } },
      });
    }
    expect(plugin).not.toHaveBeenCalled();
  });

  it("does not commit composed metadata when the second stage fails", async () => {
    const original = new VFile({ value: "# Root" });
    const remark: Plugin<[], MdastRoot> = () => (tree, file) => {
      expect(tree.type).toBe("root");
      file.data.staged = true;
    };
    const rehype: Plugin<[], HastRoot> = () => () => {
      throw new Error("HAST failure");
    };
    const result = await evaluate({
      source: original,
      options: {
        ...flags,
        vfileDataIntoScope: true,
        mdxOptions: {
          remarkPlugins: [operateOnlyInComposedAst(remark)],
          rehypePlugins: [operateOnlyInComposedAst(rehype)],
        },
      },
    });
    expect(result.error?.message).toBe("HAST failure");
    expect(original.data.staged).toBeUndefined();
    expect(result.scope.staged).toBeUndefined();
  });
});
