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

import * as identity from "../src/lib/source-composition/node-document-id.js";
import { evaluate, getNodeDocumentId, operateOnlyInComposedAst } from "../src/rsc/index.js";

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
  expect(getNodeDocumentId(externalMdastNode)).toBeUndefined();
  expect(getNodeDocumentId(externalHastNode)).toBeUndefined();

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

  const registration = vi.spyOn(identity, "registerNodeDocumentId");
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
    expect(getNodeDocumentId(externalMdastNode)).toBe("external");
    expect(getNodeDocumentId(externalHastNode)).toBeUndefined();
    expect(ordinaryMdast.map(getNodeDocumentId)).toEqual([undefined, child]);
    expect(ordinaryHast.map(getNodeDocumentId)).toEqual([undefined, child]);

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
    expect(getNodeDocumentId(externalHastNode)).toBe("external");
    expect(getNodeDocumentId(composedMdast[0])).toBeUndefined();
    expect(getNodeDocumentId(composedHast[0])).toBeUndefined();

    const mdastHeadings = composedMdast[0].children.filter((node) => node.type === "heading");
    const hastHeadings = composedHast[0].children.filter(
      (node) => node.type === "element" && node.tagName === "h1",
    );
    expect(mdastHeadings.map(getNodeDocumentId)).toEqual([undefined, child, child]);
    expect(hastHeadings.map(getNodeDocumentId)).toEqual([undefined, child, child]);
    expect(mdastHeadings.map(getMdastSourceId)).toEqual(mdastHeadings.map(getNodeDocumentId));
    expect(hastHeadings.map(getHastSourceId)).toEqual(hastHeadings.map(getNodeDocumentId));
    expect(mdastHeadings[1]).not.toBe(mdastHeadings[2]);
    expect(hastHeadings[1]).not.toBe(hastHeadings[2]);

    expect(registration).toHaveBeenCalled();
    const registered = new Set(registration.mock.calls.map(([node]) => node));
    for (const node of [...mdastHeadings, ...hastHeadings]) {
      expect(registered.has(node)).toBe(false);
    }
    const ordinary = {};
    identity.registerNodeDocumentId(ordinary, "");
    identity.registerNodeDocumentId(ordinary, "replacement");
    expect(getNodeDocumentId(ordinary)).toBe("");
    identity.registerNodeDocumentId(mdastHeadings[1], "replacement");
    expect(getNodeDocumentId(mdastHeadings[1])).toBe(child);
    expect(getNodeDocumentId({ type: "heading" })).toBeUndefined();

    // Previously retained ordinary and composed nodes survive later evaluations.
    expect((await evaluate({ source: "# Unrelated" })).error).toBeUndefined();
    expect(getNodeDocumentId(ordinaryMdast[1])).toBe(child);
    expect(getNodeDocumentId(ordinaryHast[1])).toBe(child);
    expect(getNodeDocumentId(mdastHeadings[1])).toBe(child);
    expect(getNodeDocumentId(hastHeadings[1])).toBe(child);
  } finally {
    registration.mockRestore();
  }
});
