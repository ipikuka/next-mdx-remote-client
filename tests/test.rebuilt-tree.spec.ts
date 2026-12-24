/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import type { PluggableList, Plugin } from "unified-ast-transform";
import { describe, expect, it } from "vitest";

import * as csr from "../src/csr/serialize.js";
import * as rsc from "../src/rsc/index.js";

type Tree = HastRoot | MdastRoot;

const baseUrl = "https://content.example/article.mdx";
const note = "https://content.example/note.mdx";
const sources = { [note]: "---\ntitle: Note\n---\n\n## Usage\n" };
const source = [
  "---\ntitle: Article\n---",
  'import Note from "./note.mdx";',
  "<Note />",
  "<Note />",
  "## End",
].join("\n\n");

/** Returns a new tree, as `rehype-raw` does. */
const rebuild = () => (tree: Tree) => structuredClone(tree);

/** Records what the utilities report for each second-level heading. */
function probe(api: typeof rsc | typeof csr, seen: string[]) {
  return () => (tree: Tree) => {
    const pending: (Tree | Tree["children"][number])[] = [tree];
    for (let node = pending.pop(); node; node = pending.pop()) {
      if (
        (node.type === "element" && node.tagName === "h2") ||
        (node.type === "heading" && node.depth === 2)
      ) {
        const [text] = node.children;
        const title = (api.getSourceContext(node)?.frontmatter as { title: string })?.title;
        seen.push(
          [
            "value" in text && text.value,
            title,
            api.getSourceId(node),
            api.getSourceInstanceId(node),
          ].join("|"),
        );
      }

      if ("children" in node) pending.push(...[...node.children].reverse());
    }
  };
}

type Options = Pick<
  rsc.EvaluateOptions,
  "sources" | "sourcesCompilation" | "modules" | "disableImports"
>;
type Plugins = { remarkPlugins?: PluggableList; rehypePlugins?: PluggableList };

const entryPoints = [
  {
    name: "evaluate",
    api: rsc,
    run: async (source: string, { modules, ...options }: Options, plugins: Plugins) => {
      const { error } = await rsc.evaluate({
        source,
        options: {
          parseFrontmatter: true,
          ...options,
          ...(modules && { modules }),
          mdxOptions: { baseUrl, ...plugins },
        },
      });
      expect(error).toBeUndefined();
    },
  },
  {
    name: "serialize",
    api: csr,
    run: async (source: string, { modules, ...options }: Options, plugins: Plugins) => {
      const result = await csr.serialize({
        source,
        options: {
          parseFrontmatter: true,
          ...options,
          ...(modules && { enableModuleResolution: true }),
          mdxOptions: { baseUrl, ...plugins },
        },
      });
      expect(result).not.toHaveProperty("error");
    },
  },
];

describe.each(entryPoints)("a plugin that returns a new tree in $name", ({ api, run }) => {
  const plain = "---\ntitle: Article\n---\n\n## End\n";

  it.each<[string, Options]>([
    ["without other options", {}],
    ["with modules", { modules: {} }],
  ])("keeps the source context %s", async (_, options) => {
    for (const stage of ["remarkPlugins", "rehypePlugins"]) {
      const seen: string[] = [];
      await run(plain, options, { [stage]: [rebuild, probe(api, seen), rebuild] });
      expect(seen).toEqual(["End|Article||"]);
    }
  });

  it("keeps the source ID and context in SCF", async () => {
    for (const stage of ["remarkPlugins", "rehypePlugins"]) {
      const seen: string[] = [];
      await run(source, { sources }, { [stage]: [rebuild, probe(api, seen)] });
      expect(seen.sort()).toEqual(["End|Article||", `Usage|Note|${note}|`]);
    }
  });

  it("keeps the identity of each occurrence in SICF", async () => {
    for (const stage of ["remarkPlugins", "rehypePlugins"]) {
      const seen: string[] = [];
      await run(
        source,
        { sources, sourcesCompilation: "compile-per-occurrence" },
        { [stage]: [rebuild, probe(api, seen)] },
      );
      expect(seen.sort()).toEqual([
        "End|Article||",
        `Usage|Note|${note}|note`,
        `Usage|Note|${note}|note-1`,
      ]);
    }
  });

  it("works between the plugins of nested presets", async () => {
    const seen: string[] = [];
    const preset = { plugins: [{ plugins: [rebuild, probe(api, seen)] }], settings: {} };
    await run(plain, {}, { rehypePlugins: [preset, { settings: {} }] });
    expect(seen).toEqual(["End|Article||"]);
    expect(preset.plugins).toHaveLength(1);
    expect(preset.plugins[0].plugins).toHaveLength(2);
  });

  it("keeps the order, options and merging of the plugins", async () => {
    const calls: string[] = [];
    const first: Plugin<[string], Tree> = (option) => () => void calls.push(`first ${option}`);
    const second: Plugin<[], Tree> = () => () => void calls.push("second");
    const off: Plugin<[], Tree> = () => () => void calls.push("off");
    await run(plain, {}, { rehypePlugins: [[first, "a"], second, [off, false], [first, "b"]] });
    expect(calls).toEqual(["first b", "second"]);
  });

  it("gives composed plugins the identity that an ordinary rebuild kept", async () => {
    const seen: string[] = [];
    await run(
      source,
      { sources, sourcesCompilation: "compile-per-occurrence" },
      { rehypePlugins: [rebuild, api.operateOnlyInComposedAst(probe(api, seen))] },
    );
    expect(seen).toEqual([
      `Usage|Note|${note}|note`,
      `Usage|Note|${note}|note-1`,
      "End|Article||",
    ]);
  });

  // The composed tree mixes documents, so a rebuilt node must not be taken for the root's.
  it("does not guess an identity after a rebuild inside the composed AST", async () => {
    const seen: string[] = [];
    const { operateOnlyInComposedAst } = api;
    await run(
      source,
      { sources },
      {
        rehypePlugins: [
          operateOnlyInComposedAst(rebuild),
          operateOnlyInComposedAst(probe(api, seen)),
        ],
      },
    );
    expect(seen).toEqual(["Usage|||", "Usage|||", "End|||"]);
  });
});
