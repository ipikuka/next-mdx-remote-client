/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root } from "mdast";
import type { Plugin } from "unified";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { evaluate, getSourceId, getSourceInstanceId } from "../src/rsc/index.js";

const base = "https://content.example/";
const sources = {
  [`${base}card.mdx`]: 'import Avatar from "./avatar.mdx"\n\nCard {typeof Avatar}',
  [`${base}avatar.mdx`]: "Avatar",
};
// The article and the card use "Avatar" only as a value.
const source =
  'import Card from "./card.mdx"\nimport Avatar from "./avatar.mdx"\n\nexport const map = { Avatar };\n\nArticle\n\n<Card />';

describe.each([
  ["evaluate", evaluate],
  ["serialize", serialize],
])("the source ID of a document in %s", (_, run) => {
  it.each(["compile-once", "compile-per-occurrence"] as const)(
    "is missing only in the article with %s",
    async (sourcesCompilation) => {
      const seen = new Set<string>();
      const spy: Plugin<[], Root> = () => (tree, file) => {
        const text = tree.children.find((node) => node.type === "paragraph")!;
        const [first] = text.children;
        const name = first.type === "text" ? first.value.trim() : "";
        expect(getSourceId(text)).toBe(getSourceId(file));
        seen.add(`${name}: ${getSourceId(file)}, ${getSourceInstanceId(file)}`);
      };

      const { error } = (await run({
        source,
        options: {
          sources,
          sourcesCompilation,
          mdxOptions: { baseUrl: `${base}article.mdx`, remarkPlugins: [spy] },
        },
      })) as { error?: Error };

      expect(error).toBeUndefined();
      const instance = sourcesCompilation === "compile-once" ? undefined : "card";
      expect([...seen].sort()).toEqual([
        "Article: undefined, undefined",
        `Avatar: ${base}avatar.mdx, undefined`,
        `Card: ${base}card.mdx, ${instance}`,
      ]);
    },
  );
});
