/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import {
  composeHast,
  getSourceId as getHastSourceId,
  type Root as HastRoot,
} from "hast-util-compose";
import { composeMdast, getSourceId as getMdastSourceId, type Root } from "mdast-util-compose";
import type { Plugin } from "unified-ast-transform";
import { expect, it, vi } from "vitest";

import * as identity from "../src/lib/scf/source-id.js";
import { evaluate, getSourceId, operateOnlyInComposedAst } from "../src/rsc/index.js";

const baseUrl = "https://content.example/root.mdx";
const child = "https://content.example/child.mdx";

it("delegates composed identity lazily without duplicating registrations", async () => {
  const externalMdast = composeMdast(
    { type: "root", children: [{ type: "thematicBreak" }] },
    {
      sources: {
        external: {
          type: "root",
          children: [{ type: "paragraph", children: [] }],
        },
      },
      resolve: (node) => (node.type === "thematicBreak" ? "external" : undefined),
    },
  );
  const externalHast = composeHast(
    { type: "root", children: [{ type: "text", value: "expand" }] },
    {
      sources: {
        external: {
          type: "root",
          children: [{ type: "text", value: "source" }],
        },
      },
      resolve: (node) =>
        node.type === "text" && node.value === "expand" ? "external" : undefined,
    },
  );
  const externalMdastNode = externalMdast.children[0];
  const externalHastNode = externalHast.children[0];
  expect(getMdastSourceId(externalMdastNode)).toBe("external");
  expect(getHastSourceId(externalHastNode)).toBe("external");
  expect(getSourceId(externalMdastNode)).toBeUndefined();
  expect(getSourceId(externalHastNode)).toBeUndefined();

  const ordinaryMdast: Root[] = [];
  const ordinaryHast: HastRoot[] = [];
  const composedMdast: Root[] = [];
  const composedHast: HastRoot[] = [];
  const remark: Plugin<[], Root> = () => (tree) => {
    ordinaryMdast.push(tree);
  };

  const rehype: Plugin<[], HastRoot> = () => (tree) => {
    ordinaryHast.push(tree);
  };

  const inspectMdast: Plugin<[], Root> = () => (tree) => {
    composedMdast.push(tree);
  };

  const inspectHast: Plugin<[], HastRoot> = () => (tree) => {
    composedHast.push(tree);
  };

  const registration = vi.spyOn(identity, "registerSourceId");

  try {
    const source = 'import Child from "./child.mdx"\n\n# Root\n\n<Child />\n\n<Child />';
    const options = {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: { [child]: "# Child" },
    };
    const mdast = await evaluate({
      source,
      options: {
        ...options,
        mdxOptions: {
          baseUrl,
          remarkPlugins: [remark, operateOnlyInComposedAst(inspectMdast)],
          rehypePlugins: [rehype],
        },
      },
    });
    expect(mdast.error).toBeUndefined();
    expect(getSourceId(externalMdastNode)).toBe("external");
    expect(getSourceId(externalHastNode)).toBeUndefined();
    expect(ordinaryMdast.map(getSourceId)).toEqual([undefined, child]);
    expect(ordinaryHast.map(getSourceId)).toEqual([undefined, child]);

    const hast = await evaluate({
      source,
      options: {
        ...options,
        mdxOptions: {
          baseUrl,
          rehypePlugins: [operateOnlyInComposedAst(inspectHast)],
        },
      },
    });
    expect(hast.error).toBeUndefined();
    expect(getSourceId(externalHastNode)).toBe("external");
    expect(getSourceId(composedMdast[0])).toBeUndefined();
    expect(getSourceId(composedHast[0])).toBeUndefined();

    const mdastHeadings = composedMdast[0].children.filter((node) => node.type === "heading");
    const hastHeadings = composedHast[0].children.filter(
      (node) => node.type === "element" && node.tagName === "h1",
    );
    expect(mdastHeadings.map(getSourceId)).toEqual([undefined, child, child]);
    expect(hastHeadings.map(getSourceId)).toEqual([undefined, child, child]);
    expect(mdastHeadings.map(getMdastSourceId)).toEqual(mdastHeadings.map(getSourceId));
    expect(hastHeadings.map(getHastSourceId)).toEqual(hastHeadings.map(getSourceId));
    expect(mdastHeadings[1]).not.toBe(mdastHeadings[2]);
    expect(hastHeadings[1]).not.toBe(hastHeadings[2]);

    expect(registration).toHaveBeenCalled();
    const registered = new Set(registration.mock.calls.map(([node]) => node));
    for (const node of [...mdastHeadings, ...hastHeadings]) {
      expect(registered.has(node)).toBe(false);
    }

    const ordinary = { type: "paragraph" };
    identity.registerSourceId(ordinary, "");
    identity.registerSourceId(ordinary, "replacement");
    expect(getSourceId(ordinary)).toBe("");
    identity.registerSourceId(mdastHeadings[1], "replacement");
    expect(getSourceId(mdastHeadings[1])).toBe(child);
    expect(getSourceId({ type: "heading" })).toBeUndefined();

    // Previously retained ordinary and composed nodes survive later evaluations.
    expect((await evaluate({ source: "# Unrelated" })).error).toBeUndefined();
    expect(getSourceId(ordinaryMdast[1])).toBe(child);
    expect(getSourceId(ordinaryHast[1])).toBe(child);
    expect(getSourceId(mdastHeadings[1])).toBe(child);
    expect(getSourceId(hastHeadings[1])).toBe(child);
  } finally {
    registration.mockRestore();
  }
});
