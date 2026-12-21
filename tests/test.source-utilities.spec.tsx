/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Element, Root as HastRoot } from "hast";
import type { Root } from "mdast";
import type { Plugin } from "unified-ast-transform";
import { describe, expect, it } from "vitest";

import * as serializeApi from "../src/csr/serialize.js";
import * as rscApi from "../src/rsc/index.js";

type Api = typeof rscApi | typeof serializeApi;
type Seen = {
  text: string;
  id?: string;
  instanceId?: string;
  shortcut?: string;
  fileId?: string;
};

const baseUrl = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const source = 'import Note from "./note.mdx";\n\n# Article\n\n<Note />\n\n<Note />\n';
const sources = { [note]: "## Note\n" };

/** Records what the three utilities report for each heading and its file. */
function probe(api: Api, seen: Seen[]): Plugin<[], HastRoot> {
  return () => (tree, file) => {
    for (const node of tree.children) {
      if (node.type !== "element" || !/^h[1-6]$/.test(node.tagName)) continue;
      seen.push({
        text: textOf(node),
        id: api.getSourceId(node),
        instanceId: api.getSourceInstance(node)?.instanceId,
        shortcut: api.getSourceInstanceId(node),
        fileId: api.getSourceId(file),
      });
    }
  };
}

function textOf(node: Element): string {
  return node.children.map((child) => (child.type === "text" ? child.value : "")).join("");
}

async function run(
  api: Api,
  options: Record<string, unknown>,
  analysis?: Plugin<[], HastRoot>,
) {
  const seen: Seen[] = [];
  const mdxOptions = {
    baseUrl,
    rehypePlugins: [
      probe(api, seen),
      ...(analysis ? [api.operateOnlyInComposedAst(analysis)] : []),
    ],
  };
  const result =
    api === rscApi
      ? await rscApi.evaluate({ source, options: { ...options, sources, mdxOptions } })
      : await serializeApi.serialize({ source, options: { ...options, sources, mdxOptions } });
  expect("error" in result ? result.error : undefined).toBeUndefined();
  return seen;
}

const article = { text: "Article", id: undefined, instanceId: undefined, fileId: undefined };
const shared = { text: "Note", id: note, instanceId: undefined, fileId: note };

describe.each([
  ["evaluate", rscApi],
  ["serialize", serializeApi],
] as const)("source utilities in %s", (_, api) => {
  it("report the source ID in SCF without CAST", async () => {
    expect(await run(api, { enableSourceComposition: true })).toEqual([article, shared]);
  });

  it("report the source ID in SCF with CAST, in ordinary compilation", async () => {
    const seen = await run(
      api,
      { enableSourceComposition: true, enableComposedAst: true },
      () => () => {},
    );
    expect(seen).toEqual([article, shared]);
  });

  it("report the source ID and each instance in SICF", async () => {
    const seen = await run(api, { enableSourceInstanceComposition: true });
    expect(seen).toEqual([
      article,
      { text: "Note", id: note, instanceId: "note", shortcut: "note", fileId: note },
      { text: "Note", id: note, instanceId: "note-1", shortcut: "note-1", fileId: note },
    ]);
  });

  it("report nothing without composition", async () => {
    const seen: Seen[] = [];
    const mdxOptions = { rehypePlugins: [probe(api, seen)] };
    if (api === rscApi) await rscApi.evaluate({ source: "# Article", options: { mdxOptions } });
    else await serializeApi.serialize({ source: "# Article", options: { mdxOptions } });
    expect(seen).toEqual([article]);
  });
});

describe("source utilities for nodes without a recorded identity", () => {
  it("give a node that a plugin added the identity of its document", async () => {
    const added: { id?: string; instanceId?: string }[] = [];
    const add: Plugin<[], Root> = () => (tree) => {
      const node: Root["children"][number] = { type: "thematicBreak" };
      tree.children.push(node);
      added.push({
        id: rscApi.getSourceId(node),
        instanceId: rscApi.getSourceInstance(node)?.instanceId,
      });
    };

    const result = await rscApi.evaluate({
      source,
      options: {
        enableSourceInstanceComposition: true,
        sources,
        mdxOptions: { baseUrl, remarkPlugins: [add] },
      },
    });
    expect(result.error).toBeUndefined();
    expect(added).toEqual([
      { id: undefined, instanceId: undefined },
      { id: note, instanceId: "note" },
      { id: note, instanceId: "note-1" },
    ]);
  });

  it("return undefined for nodes that belong to no compilation", () => {
    const detached = { type: "paragraph" };
    expect(rscApi.getSourceId(detached)).toBeUndefined();
    expect(rscApi.getSourceInstance(detached)).toBeUndefined();
    expect(rscApi.getSourceContext(detached)).toBeUndefined();
  });
});
