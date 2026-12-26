/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import type { VFile } from "vfile";
import { describe, expect, expectTypeOf, it } from "vitest";

import * as csr from "../src/csr/serialize.js";
import * as rsc from "../src/rsc/index.js";

type Tree = HastRoot | MdastRoot;
type Seen = { heading: string; node: string[] | undefined; file: string[] | undefined };

const baseUrl = "https://content.example/article.mdx";
const a = "https://content.example/a.mdx";
const b = "https://content.example/b.mdx";

const document = (name: string) => `export const name = "${name}";\n\n## Hi ${name}\n`;
const sources = { [a]: document("one"), [b]: document("two") };
const imports = 'import A from "./a.mdx";\nimport B from "./b.mdx";';
const article = `${imports}\n\n<A />\n\n<B />\n\n<A />\n\n${document("root")}`;

const one = ['export const name = "one";'];
const two = ['export const name = "two";'];
const root = [imports, 'export const name = "root";'];

const values = (declarations: readonly rsc.SourceDeclaration[] | undefined) =>
  declarations?.map(({ value }) => value);

/** Records the declarations of each heading, by node and by file. */
function probe(seen: Seen[]) {
  return () => (tree: Tree, file: VFile) => {
    const pending: (Tree | Tree["children"][number])[] = [tree];
    for (let node = pending.pop(); node; node = pending.pop()) {
      if ((node.type === "element" && node.tagName === "h2") || node.type === "heading") {
        const [text] = node.children;
        seen.push({
          heading: "value" in text ? text.value : "",
          node: values(rsc.getSourceDeclarations(node)),
          file: values(rsc.getSourceDeclarations(file)),
        });
      }

      if ("children" in node) pending.push(...[...node.children].reverse());
    }
  };
}

const byNode = (seen: Seen[]) => seen.map(({ heading, node }) => [heading, node]);

const apis = [
  ["evaluate", rsc.evaluate],
  ["serialize", csr.serialize],
] as const;

async function run(
  compile: (typeof apis)[number][1],
  source: string,
  options: rsc.EvaluateOptions,
) {
  const result = await compile({ source, options });
  if ("error" in result) throw result.error;
}

describe.each(apis)("getSourceDeclarations in %s", (_, compile) => {
  it("returns the statements of a plain document in both stages", async () => {
    const seen: Seen[] = [];
    const source =
      'export const first = "a";\n\n## Hi\n\nexport const second = first + "b";\nexport let third = 1;\n';
    await run(compile, source, {
      mdxOptions: { remarkPlugins: [probe(seen)], rehypePlugins: [probe(seen)] },
    });

    const expected = [
      'export const first = "a";',
      'export const second = first + "b";\nexport let third = 1;',
    ];
    expect(seen).toEqual([
      { heading: "Hi", node: expected, file: expected },
      { heading: "Hi", node: expected, file: expected },
    ]);
  });

  it("returns an empty list for a document without statements", async () => {
    const seen: Seen[] = [];
    await run(compile, "## Hi\n", { mdxOptions: { rehypePlugins: [probe(seen)] } });

    expect(seen).toEqual([{ heading: "Hi", node: [], file: [] }]);
  });

  it("follows the changes of earlier plugins", async () => {
    const seen: Seen[] = [];
    await run(compile, document("one"), {
      mdxOptions: {
        rehypePlugins: [
          // Wraps the statements, in a new tree.
          () =>
            (tree: HastRoot): HastRoot => ({
              type: "root",
              children: [
                {
                  type: "element",
                  tagName: "section",
                  properties: {},
                  children: structuredClone(tree).children as [],
                },
              ],
            }),
          probe(seen),
          () => (tree: HastRoot) => {
            const [section] = tree.children;
            if (section.type === "element")
              section.children = section.children.filter(
                (child) => (child.type as string) !== "mdxjsEsm",
              );
          },
          probe(seen),
        ],
      },
    });

    expect(byNode(seen)).toEqual([
      ["Hi one", one],
      ["Hi one", []],
    ]);
  });

  it("reads the statements once for each plugin", async () => {
    const lists: unknown[][] = [];
    const ask = (tree: Tree, file: VFile) => {
      const first = rsc.getSourceDeclarations(file);
      const again = [tree, ...tree.children].map((node) => rsc.getSourceDeclarations(node));
      expect(again.every((list) => list === first)).toBe(true);
      lists.push(values(first)!);
    };
    const add = () => (tree: Tree) => {
      const node = tree.children.find(({ type }) => (type as string) === "mdxjsEsm")!;
      tree.children.push({ ...node, value: "export const added = 1;" } as never);
    };
    const remove = () => (tree: Tree) => {
      tree.children.pop();
    };
    await run(compile, document("one"), {
      mdxOptions: {
        // Separate functions, because unified merges a repeated plugin.
        remarkPlugins: [() => ask, add, () => ask],
        rehypePlugins: [() => ask, remove, () => ask],
      },
    });

    const added = [...one, "export const added = 1;"];
    expect(lists).toEqual([one, added, added, one]);
  });

  it.each([undefined, "compile-once", "compile-per-occurrence"] as const)(
    "gives each source its own statements with sourcesCompilation %s",
    async (sourcesCompilation) => {
      const ordinary: Seen[] = [];
      const composed: Seen[] = [];
      const plugins = [probe(ordinary), rsc.operateOnlyInComposedAst(probe(composed))];
      await run(compile, article, {
        sources,
        sourcesCompilation,
        mdxOptions: { baseUrl, rehypePlugins: plugins },
      });

      expect(ordinary).toContainEqual({ heading: "Hi one", node: one, file: one });
      expect(ordinary).toContainEqual({ heading: "Hi two", node: two, file: two });
      expect(ordinary).toContainEqual({ heading: "Hi root", node: root, file: root });

      // The statements are not in the composed tree, whose file belongs to the article.
      expect(composed).toEqual([
        { heading: "Hi one", node: one, file: root },
        { heading: "Hi two", node: two, file: root },
        { heading: "Hi one", node: one, file: root },
        { heading: "Hi root", node: root, file: root },
      ]);
    },
  );

  it.each(["compile-once", "compile-per-occurrence"] as const)(
    "works in a composed remark plugin with %s",
    async (sourcesCompilation) => {
      const composed: Seen[] = [];
      await run(compile, article, {
        sources,
        sourcesCompilation,
        mdxOptions: {
          baseUrl,
          remarkPlugins: [rsc.operateOnlyInComposedAst(probe(composed))],
        },
      });

      expect(byNode(composed)).toEqual([
        ["Hi one", one],
        ["Hi two", two],
        ["Hi one", one],
        ["Hi root", root],
      ]);
    },
  );
});

it("returns undefined for an unknown node and is the same function in both entry points", () => {
  expect(rsc.getSourceDeclarations({ type: "text" })).toBeUndefined();
  expect(csr.getSourceDeclarations).toBe(rsc.getSourceDeclarations);
  expectTypeOf(rsc.getSourceDeclarations).returns.toEqualTypeOf<
    readonly rsc.SourceDeclaration[] | undefined
  >();
});
