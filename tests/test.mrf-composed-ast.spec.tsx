/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Program } from "estree-jsx";
import type { Root as HastRoot } from "hast";
import type { Root, RootContent } from "mdast";
import type {} from "mdast-util-mdx";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { serialize } from "../src/csr/serialize.js";
import { visit } from "../src/lib/module-resolution/plugins/mdx-module-ast.js";
import {
  evaluate,
  getNodeDocumentId,
  operateInComposedAst,
  operateOnlyInComposedAst,
  MDXRemote,
} from "../src/rsc/index.js";
import type { EvaluateProps } from "../src/rsc/types.js";

declare module "unified" {
  interface Settings {
    fragment?: boolean;
  }
}
declare module "mdast" {
  interface RootData {
    custom?: unknown;
  }
}

const origin = "https://content.example/";
const baseUrl = origin + "root.mdx";
const childId = origin + "child.mdx";
const leafId = origin + "leaf.mdx";
const content = (node: Root | RootContent): string =>
  "value" in node && typeof node.value === "string"
    ? node.value
    : "children" in node
      ? node.children.map(content).join("")
      : "";

async function evaluated(props: EvaluateProps) {
  const result = await evaluate(props);
  if (result.error) throw result.error;
  return result;
}

function collect(sink: Root[]): Plugin<[], Root> {
  return () => (tree) => {
    sink.push(tree);
  };
}

describe("composed remark plugin configuration", () => {
  it("preserves tuple types, option references and ordinary processor settings only", async () => {
    const events: string[] = [];
    const option = { label: "X", ref: [] as Root[] };
    const prefix: Plugin<[typeof option], Root> = function (config) {
      events.push(
        this ? `attach ${this.data("settings")?.fragment}` : "attach without processor",
      );
      return (tree) => {
        events.push("transform");
        expect(config).toBe(option);
        config.ref.push(tree);
        const [heading] = tree.children;
        if (heading.type === "heading")
          heading.children.unshift({ type: "text", value: config.label });
      };
    };
    const wrapped = operateInComposedAst(prefix);
    expectTypeOf(wrapped).toEqualTypeOf<typeof prefix>();
    const ordinary: Plugin<[], Root> = () => (tree) => {
      events.push(`ordinary ${content(tree)}`);
    };
    const inspect: Plugin<[], Root> = () => async (tree, file) => {
      await Promise.resolve();
      file.data.summary = content(tree);
    };
    const tuple: [typeof wrapped, typeof option] = [wrapped, option];
    const remarkPlugins = [
      { settings: { fragment: true }, plugins: [tuple] },
      ordinary,
      operateOnlyInComposedAst(inspect),
    ];
    const result = await evaluated({
      source: "# Title",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        vfileDataIntoScope: "summary",
        mdxOptions: { remarkPlugins },
      },
    });
    expect(events).toEqual([
      "attach true",
      "transform",
      "ordinary XTitle",
      "attach without processor",
      "transform",
    ]);
    expect(option.ref[0]).not.toBe(option.ref[1]);
    expect(result.scope.summary).toBe("XXTitle");
    expect(renderToStaticMarkup(result.content)).toBe("<h1>XTitle</h1>");
    expect(tuple).toEqual([wrapped, option]);
    const unwrapped = await evaluated({
      source: "# Title",
      options: {
        mdxOptions: {
          remarkPlugins: [
            { settings: { fragment: true }, plugins: [[prefix, option]] },
            ordinary,
          ],
        },
      },
    });
    expect(renderToStaticMarkup(unwrapped.content)).toBe(renderToStaticMarkup(result.content));
  });

  it("treats composed registrations independently without changing ordinary Unified registration", async () => {
    const calls: unknown[] = [];
    const plugin: Plugin<[option?: boolean | { first?: number; last?: number }], Root> = (
      option,
    ) => {
      calls.push(structuredClone(option));
    };
    const wrapped = operateInComposedAst(plugin);
    const another = operateOnlyInComposedAst(plugin);
    await evaluated({
      source: "ok",
      options: {
        mdxOptions: {
          remarkPlugins: [
            [wrapped, false],
            [another, false],
          ],
        },
      },
    });
    expect(calls).toEqual([]);
    const first = { first: 1 };
    const last = { last: 2 };
    await evaluated({
      source: "ok",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: {
          remarkPlugins: [
            [wrapped, false],
            [wrapped, first],
            {
              settings: { fragment: true },
              plugins: [
                [another, last],
                [another, false],
              ],
            },
            { plugins: [[another, true], another] },
          ],
        },
      },
    });
    expect(calls).toEqual([first, first, last, undefined, undefined]);
    expect(first).toEqual({ first: 1 });
    expect(last).toEqual({ last: 2 });
  });

  it("retains ordinary Unified option merging without merging composed registrations", async () => {
    const calls: unknown[] = [];
    const plugin: Plugin<[{ first?: number; last?: number }], Root> = function (options) {
      calls.push([this ? "ordinary" : "composed", { ...options }]);
    };
    const first = { first: 1 };
    const last = { last: 2 };
    await evaluated({
      source: "# Root",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: {
          remarkPlugins: [
            [plugin, first],
            [operateInComposedAst(plugin), last],
          ],
        },
      },
    });
    expect(calls).toEqual([
      ["ordinary", { first: 1, last: 2 }],
      ["composed", { last: 2 }],
    ]);
  });

  it("runs repeated composed transformers in order and passes replacements to the next one", async () => {
    const seen: string[] = [];
    const replacement = new VFile();
    const replace: Plugin<[], Root> = () => (_tree, _file, next) => {
      next(undefined, { type: "root", children: [] }, replacement);
    };
    const step: Plugin<[string], Root> = (label) => async (tree, file) => {
      expect(file).toBe(replacement);
      seen.push(label);
      tree.children.push({ type: "paragraph", children: [{ type: "text", value: label }] });
      file.data.summary = content(tree);
    };
    const wrapped = operateOnlyInComposedAst(step);
    const result = await evaluated({
      source: "# Ordinary",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        vfileDataIntoScope: "summary",
        mdxOptions: {
          remarkPlugins: [
            { settings: { fragment: true } },
            operateOnlyInComposedAst(replace),
            [wrapped, "A"],
            { plugins: [[wrapped, "B"], { plugins: [[wrapped, "C"]] }] },
          ],
        },
      },
    });
    expect(seen).toEqual(["A", "B", "C"]);
    expect(result.scope.summary).toBe("ABC");
    expect(renderToStaticMarkup(result.content)).toBe("<h1>Ordinary</h1>");
  });

  it("does not provide a processor context or settings to composed attachers", async () => {
    const contextDependent: Plugin<[], Root> = function () {
      this.data("settings");
    };
    const result = await evaluate({
      source: "# Root",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: {
          remarkPlugins: [
            { settings: { fragment: true } },
            operateOnlyInComposedAst(contextDependent),
          ],
        },
      },
    });
    expect(result.error).toBeInstanceOf(TypeError);
  });

  it("rejects active wrappers before compiling and keeps the error in both RSC APIs", async () => {
    const ordinary = vi.fn();
    const wrapped = operateInComposedAst(collect([]));
    const options = { mdxOptions: { remarkPlugins: [ordinary, wrapped] } };
    const message =
      "[composed ast in mdx] Using CAST wrappers requires enableComposedAst to be set to true.";
    for (const enableComposedAst of [undefined, false]) {
      const result = await evaluate({
        source: "# title",
        options: { ...options, enableComposedAst },
      });
      expect(result.error?.message).toBe(message);
      expect(result.mod).toEqual({});
    }
    await expect(MDXRemote({ source: "# title", options })).rejects.toThrow(message);
    expect(ordinary).not.toHaveBeenCalled();
    expect(() => operateInComposedAst(wrapped)).toThrow(
      "Expected an unwrapped remark or rehype plugin",
    );
    expect(() => operateInComposedAst(null as never)).toThrow(
      "Expected an unwrapped remark or rehype plugin",
    );
    expect(() => operateOnlyInComposedAst(wrapped)).toThrow(
      "Expected an unwrapped remark or rehype plugin",
    );
    expect(() => operateOnlyInComposedAst(null as never)).toThrow(
      "Expected an unwrapped remark or rehype plugin",
    );
    expectTypeOf<Parameters<typeof operateInComposedAst>["length"]>().toEqualTypeOf<1>();
    expectTypeOf<Parameters<typeof operateOnlyInComposedAst>["length"]>().toEqualTypeOf<1>();
    const serialized = await serialize({ source: "# title", options });
    expect("error" in serialized && serialized.error?.message).toContain(
      "Configure CAST wrappers in RSC remarkPlugins",
    );
    const unsupported = await evaluate({
      source: "# title",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: { recmaPlugins: [wrapped] },
      },
    });
    expect(unsupported.error?.message).toContain(
      "Configure CAST wrappers in RSC remarkPlugins",
    );
  });

  it("leaves inactive evaluation byte-identical even when the flag is true", async () => {
    const debug = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sources of [undefined, {}]) {
        const trees: Root[] = [];
        const plain = collect(trees);
        for (const enableComposedAst of [undefined, true]) {
          const result = await evaluated({
            source: new VFile({ path: "root.mdx", value: "# Hello" }),
            options: {
              enableSourceComposition: true,
              sources,
              enableComposedAst,
              debug: { compiledSource: true },
              mdxOptions: { remarkPlugins: [plain] },
            },
          });
          expect(renderToStaticMarkup(result.content)).toBe("<h1>Hello</h1>");
          expect(getNodeDocumentId(trees.at(-1)!)).toBeUndefined();
        }
        expect(debug.mock.calls.at(-1)).toEqual(debug.mock.calls.at(-2));
      }
    } finally {
      debug.mockRestore();
    }
  });

  it("runs root-only composition before synchronous RSC execution with ESM disabled", async () => {
    const summary: Plugin<[], Root> = () => (tree, file) => {
      expect(tree.children.map(({ type }) => type)).toEqual(["heading", "mdxFlowExpression"]);
      file.data.summary = "Composed";
    };
    for (const sources of [undefined, {}]) {
      const result = await evaluated({
        source:
          'import Removed from "absent";\n\nexport const removed = 1;\n\n# Root\n\n{summary}',
        options: {
          sources,
          disableImports: true,
          disableExports: true,
          enableSourceComposition: true,
          enableComposedAst: true,
          vfileDataIntoScope: "summary",
          mdxOptions: { remarkPlugins: [operateOnlyInComposedAst(summary)] },
        },
      });
      expect(Object.keys(result.mod)).toEqual(["default"]);
      expect(renderToStaticMarkup(result.content)).toBe("<h1>Root</h1>\nComposed");
    }
  });
});

describe("raw document composition and stage-local analysis", () => {
  it("expands flow imports in JSX order, with alias, literal, expression, spread and children props", async () => {
    const trees: Root[] = [];
    const events: string[] = [];
    const sources = {
      get [childId]() {
        events.push("child registry");
        return `import Leaf from "./leaf.mdx";
export const child = mark("child");

## Child

<Leaf />
`;
      },
      get [leafId]() {
        events.push("leaf registry");
        return `export const leaf = mark("leaf");

### Leaf`;
      },
      [origin + "unused.mdx"]: 'export const run = mark("unused");\n\n**Unused**',
      [origin + "unreached.mdx"]: "??? not prepared {",
    };
    const result = await evaluated({
      source: `import { default as Child } from "./child.mdx";
import Leaf from "./leaf.mdx";
import Unused from "./unused.mdx";

export const ready = mark("root");

# Root

<Leaf label="one" />

<section>
<Child label={label} {...more} />
</section>

<>
<Leaf children="attribute" />
</>

<Child>
### Authored
</Child>

{false && <Leaf />}
`,
      options: {
        sources,
        enableSourceComposition: true,
        enableComposedAst: true,
        scope: {
          mark: (value: string) => events.push(value),
          label: "two",
          more: { title: "three" },
        },
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(collect(trees))] },
      },
    });
    expect(events).toEqual([
      "child registry",
      "leaf registry",
      "leaf",
      "child",
      "unused",
      "root",
    ]);
    expect(trees.map(content)).toEqual(["RootLeafChildLeafLeafAuthoredfalse && <Leaf />"]);
    const headings: RootContent[] = [];
    function visitContent(node: Root | RootContent) {
      if (node.type === "heading") headings.push(node);
      if ("children" in node) node.children.forEach(visitContent);
    }
    visitContent(trees[0]);
    expect(headings.map(getNodeDocumentId)).toEqual([
      undefined,
      leafId,
      childId,
      leafId,
      leafId,
      undefined,
    ]);
    const { getSourceId } = await import("mdast-util-compose");
    expect(headings.map(getSourceId)).toEqual(headings.map(getNodeDocumentId));
    expect(headings[1]).not.toBe(headings[3]);
    expect(headings[1].position).toEqual(headings[3].position);
    expect(renderToStaticMarkup(result.content)).toContain("<section><h2>Child</h2>");
  });

  it("expands layout documents while keeping named, namespace, precompiled and runtime expressions opaque", async () => {
    const trees: Root[] = [];
    const result = await evaluated({
      source: `import Layout from "./layout.mdx";
import { Named } from "./child.mdx";
import * as Child from "./child.mdx";
import Opaque from "opaque";

<Layout />

<Named />

<Child.default />

<Opaque>
**Authored**
</Opaque>

{[1].map((n) => <Child.default key={n} />)}
`,
      options: {
        sources: {
          [origin + "layout.mdx"]:
            "export default function Layout(props) { return <aside>{props.children}</aside> }\n\n# Layout",
          [childId]: "export const Named = () => <b>Named</b>;\n\n# Child",
        },
        enableModuleResolution: true,
        modules: {
          opaque: {
            default: ({ children }: { children: React.ReactNode }) => (
              <article>{children}</article>
            ),
          },
        },
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(collect(trees))] },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual([
      "heading",
      "mdxJsxFlowElement",
      "mdxJsxFlowElement",
      "mdxJsxFlowElement",
      "mdxFlowExpression",
    ]);
    expect(content(trees[0])).toBe("LayoutAuthored[1].map((n) => <Child.default key={n} />)");
    expect(renderToStaticMarkup(result.content)).toContain("<aside><h1>Layout</h1></aside>");
  });

  it("keeps final mdast occurrences despite downstream HAST removal and recma rewrites", async () => {
    const trees: Root[] = [];
    const removeFirst: Plugin<[], HastRoot> = () => (tree, file) => {
      if (file.data.rootRun) return;
      tree.children = tree.children.filter(
        (node) => !(node.type === "mdxJsxFlowElement" && node.name === "Removed"),
      );
    };
    const rewrite: Plugin<[], Program> = () => (tree) => {
      visit(tree, (node) => {
        if (
          node.type === "CallExpression" &&
          node.arguments[0]?.type === "Identifier" &&
          node.arguments[0].name === "Changed"
        ) {
          node.arguments[0].name = "Kept";
        }
      });
    };
    const result = await evaluated({
      source:
        'import Removed from "./child.mdx";\nimport Changed from "./child.mdx";\nimport Kept from "./leaf.mdx";\n\n<Removed />\n\n<Changed />\n\n<Kept />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Child", [leafId]: "# Leaf" },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          rehypePlugins: [removeFirst],
          recmaPlugins: [rewrite],
        },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual([
      "heading",
      "heading",
      "heading",
    ]);
    expect(content(trees[0])).toBe("ChildChildLeaf");
    expect(renderToStaticMarkup(result.content)).toBe("<h1>Leaf</h1>\n<h1>Leaf</h1>");
  });

  it("uses final mdast default imports despite downstream destructuring rewrites", async () => {
    const trees: Root[] = [];
    const rewrite: Plugin<[], Program> = () => (tree) => {
      visit(tree, (node) => {
        if (
          node.type === "Property" &&
          node.key.type === "Identifier" &&
          node.key.name === "default" &&
          node.value.type === "Identifier"
        ) {
          if (node.value.name === "Child") node.key = { type: "Literal", value: "default" };
          if (node.value.name === "Changed") node.key = { type: "Identifier", name: "Other" };
        }
      });
    };
    const result = await evaluated({
      source:
        'import Child, * as Space from "./child.mdx";\nimport Changed from "./changed.mdx";\n\n<Child />\n\n<Changed />\n\n<Space.default />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: {
          [childId]: "# Child",
          [origin + "changed.mdx"]:
            "export const Other = () => <aside>Different</aside>;\n\n# Original",
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          recmaPlugins: [rewrite],
        },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual([
      "heading",
      "heading",
      "mdxJsxFlowElement",
    ]);
    expect(content(trees[0])).toBe("ChildOriginal");
    expect(renderToStaticMarkup(result.content)).toBe(
      "<h1>Child</h1>\n<aside>Different</aside>\n<h1>Child</h1>",
    );

    const redirect: Plugin<[], Program> = () => (tree) => {
      visit(tree, (node) => {
        if (
          node.type === "VariableDeclarator" &&
          node.init?.type === "Identifier" &&
          node.init.name === "Space"
        ) {
          node.init.name = "other";
        }
      });
    };
    const redirected = await evaluated({
      source: 'import Child, * as Space from "./child.mdx";\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Child" },
        scope: { other: { default: () => "Different" } },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          recmaPlugins: [redirect],
        },
      },
    });
    expect(trees[1].children.map(({ type }) => type)).toEqual(["heading"]);
    expect(content(trees[1])).toBe("Child");
    expect(renderToStaticMarkup(redirected.content)).toBe("Different");
  });

  it("keeps composition independent of generated render rewrites", async () => {
    const source =
      'import Child from "./child.mdx";\nimport Leaf from "./leaf.mdx";\n\n<Child />\n\n<Leaf />';
    for (const mode of [
      "no-content-function",
      "lost-content-binding",
      "no-return",
      "new-prelude",
      "swapped",
      "no-object-props",
      "literal-children",
    ] as const) {
      const trees: Root[] = [];
      const rewrite: Plugin<[], Program> = () => (tree) => {
        const fn = tree.body.find(
          (node) => node.type === "FunctionDeclaration" && node.id.name === "_createMdxContent",
        );
        if (fn?.type !== "FunctionDeclaration") return;
        if (mode === "no-content-function") {
          visit(tree, (node) => {
            if (node.type === "Identifier" && node.name === "_createMdxContent")
              node.name = "renamedContent";
          });
        }
        if (mode === "lost-content-binding") fn.id.name = "dormantContent";
        if (mode === "no-return") {
          fn.body.body[fn.body.body.length - 1] = { type: "ReturnStatement", argument: null };
        }
        if (mode === "new-prelude") {
          fn.body.body.unshift({
            type: "ExpressionStatement",
            expression: { type: "Literal", value: 0 },
          });
        }
        visit(fn, (node) => {
          if (mode === "swapped" && node.type === "ArrayExpression") node.elements.reverse();
          if (
            mode === "no-object-props" &&
            node.type === "CallExpression" &&
            node.arguments[0]?.type === "Identifier" &&
            node.arguments[0].name === "Child"
          ) {
            node.arguments[1] = { type: "Literal", value: null };
          }
          if (
            mode === "literal-children" &&
            node.type === "Property" &&
            node.key.type === "Identifier" &&
            node.key.name === "children"
          ) {
            node.key = { type: "Literal", value: "children" };
          }
        });
      };
      await evaluated({
        source,
        options: {
          enableSourceComposition: true,
          enableComposedAst: true,
          sources: { [childId]: "# Child", [leafId]: "# Leaf" },
          mdxOptions: {
            baseUrl,
            remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
            recmaPlugins: [rewrite],
          },
        },
      });
      expect(trees[0].children.map(({ type }) => type)).toEqual(["heading", "heading"]);
      expect(content(trees[0])).toBe("ChildLeaf");
    }
  });

  it("ignores downstream replacement of a child default component", async () => {
    const trees: Root[] = [];
    const late: Plugin<[], Program> = () => (tree) => {
      if (
        tree.body.some(
          (node) => node.type === "FunctionDeclaration" && node.id.name === "Replacement",
        )
      ) {
        visit(tree, (node) => {
          if (
            node.type === "Property" &&
            node.key.type === "Identifier" &&
            node.key.name === "default"
          ) {
            node.value = { type: "Identifier", name: "Replacement" };
          }
        });
      }
    };
    const result = await evaluated({
      source: 'import Child from "./child.mdx";\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: {
          [childId]: 'export function Replacement() { return "Changed"; }\n\n# Child',
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          recmaPlugins: [late],
        },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual(["heading"]);
    expect(content(trees[0])).toBe("Child");
    expect(renderToStaticMarkup(result.content)).toBe("Changed");
  });

  it("expands copied remark occurrences and ignores downstream namespace shapes", async () => {
    const trees: Root[] = [];
    const repeat: Plugin<[], Root> = () => (tree) => {
      const authored = tree.children.find((node) => node.type === "mdxJsxFlowElement");
      if (authored) tree.children.push(structuredClone(authored));
    };
    const original = 'import Child from "./child.mdx";\n\n<Child />';
    const sources = { [childId]: "# Child" };
    const collector = operateOnlyInComposedAst(collect(trees));
    const duplicated = await evaluated({
      source: original,
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources,
        mdxOptions: { baseUrl, remarkPlugins: [repeat, collector] },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual(["heading", "heading"]);
    expect(content(trees[0])).toBe("ChildChild");
    expect(trees[0].children[0]).not.toBe(trees[0].children[1]);
    expect(renderToStaticMarkup(duplicated.content)).toBe("<h1>Child</h1>\n<h1>Child</h1>");
    for (const wrap of ["spread", "call"]) {
      const replace: Plugin<[], Program> = () => (tree) => {
        const exported = tree.body.find((node) => node.type === "ReturnStatement");
        if (
          exported?.type !== "ReturnStatement" ||
          exported.argument?.type !== "ObjectExpression"
        )
          return;
        exported.argument =
          wrap === "spread"
            ? {
                type: "ObjectExpression",
                properties: [{ type: "SpreadElement", argument: exported.argument }],
              }
            : {
                type: "CallExpression",
                callee: {
                  type: "ArrowFunctionExpression",
                  expression: true,
                  params: [],
                  body: exported.argument,
                },
                arguments: [],
                optional: false,
              };
      };
      const result = await evaluated({
        source: original,
        options: {
          enableSourceComposition: true,
          enableComposedAst: true,
          sources,
          mdxOptions: { baseUrl, remarkPlugins: [collector], recmaPlugins: [replace] },
        },
      });
      expect(trees.at(-1)?.children.map(({ type }) => type)).toEqual(["heading"]);
      expect(renderToStaticMarkup(result.content)).toBe("<h1>Child</h1>");
    }
  });

  it("uses the final remark order, including inserted positionless occurrences", async () => {
    const trees: Root[] = [];
    const transform: Plugin<[], Root> = () => (tree) => {
      const uses = tree.children.filter((node) => node.type === "mdxJsxFlowElement");
      if (uses.length !== 3) return;
      const [first, second] = uses;
      tree.children = tree.children.filter((node) => node.type !== "mdxJsxFlowElement");
      tree.children.push(second, first, {
        type: "mdxJsxFlowElement",
        name: "Leaf",
        attributes: [],
        children: [],
      });
    };
    const result = await evaluated({
      source:
        'import Child from "./child.mdx";\nimport Leaf from "./leaf.mdx";\n\n<Child />\n\n<Leaf />\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Child", [leafId]: "# Leaf" },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [transform, operateOnlyInComposedAst(collect(trees))],
        },
      },
    });
    expect(content(trees[0])).toBe("LeafChildLeaf");
    expect(trees[0].children.map(getNodeDocumentId)).toEqual([leafId, childId, leafId]);
    expect(trees[0].children[0]).not.toBe(trees[0].children[2]);
    expect(renderToStaticMarkup(result.content)).toBe(
      "<h1>Leaf</h1>\n<h1>Child</h1>\n<h1>Leaf</h1>",
    );
  });

  it("keeps final mdast uses opaque when a later plugin removes the entire dependency", async () => {
    const trees: Root[] = [];
    const readChild = vi.fn(() => "# Child");
    const remove: Plugin<[], HastRoot> = () => (tree) => {
      tree.children = tree.children.filter(
        (node) => node.type !== "mdxjsEsm" && node.type !== "mdxJsxFlowElement",
      );
    };
    const result = await evaluated({
      source: 'import Child from "./child.mdx";\n\n# Root\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: {
          get [childId]() {
            return readChild();
          },
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          rehypePlugins: [remove],
        },
      },
    });
    expect(readChild).not.toHaveBeenCalled();
    expect(trees[0].children.map(({ type }) => type)).toEqual(["heading", "mdxJsxFlowElement"]);
    expect(content(trees[0])).toBe("Root");
    expect(renderToStaticMarkup(result.content)).toContain("<h1>Root</h1>");
  });

  it("expands imports from a root document with a layout", async () => {
    const trees: Root[] = [];
    await evaluated({
      source:
        'import Child from "./child.mdx";\nexport default function Layout(props) { return <section>{props.children}</section> }\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Child" },
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(collect(trees))] },
      },
    });
    expect(trees[0].children.map(({ type }) => type)).toEqual(["heading"]);
    expect(content(trees[0])).toBe("Child");
  });

  it("traverses every JSX container without expanding authored bodies or inline uses", async () => {
    const trees: Root[] = [];
    await evaluated({
      source: `import Child from "./child.mdx";
import Leaf from "./leaf.mdx";

<header>
<Leaf />
</header>

<Opaque>
<Leaf />
</Opaque>

<Child>
<Leaf />
</Child>

Text <Leaf /> end.
`,
      components: { Opaque: ({ children }) => <article>{children}</article> },
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Child", [leafId]: "# Leaf" },
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(collect(trees))] },
      },
    });
    const [header, opaque, child, paragraph] = trees[0].children;
    for (const [node, name] of [
      [header, "header"],
      [opaque, "Opaque"],
      [child, "Child"],
    ] as const) {
      expect(node).toMatchObject({
        type: "mdxJsxFlowElement",
        name,
        children: [{ type: "heading" }],
      });
    }
    expect(paragraph).toMatchObject({
      type: "paragraph",
      children: [
        { type: "text" },
        { type: "mdxJsxTextElement", name: "Leaf" },
        { type: "text" },
      ],
    });
    expect(content(trees[0])).toBe("LeafLeafLeafText  end.");
  });

  it("leaves base URL errors and native resolution in their existing pipeline", async () => {
    const trees: Root[] = [];
    const addEmptyEsm: Plugin<[], Root> = () => (tree) => {
      tree.children.push({ type: "mdxjsEsm", value: "" });
    };
    const options = {
      enableSourceComposition: true,
      enableComposedAst: true,
      sources: {},
      mdxOptions: { remarkPlugins: [addEmptyEsm, operateOnlyInComposedAst(collect(trees))] },
    };
    await evaluated({ source: "# Empty ESM", options });
    expect(trees.map(content)).toEqual(["Empty ESM"]);
    const result = await evaluate({
      source: 'import Child from "./child.mdx";\n\n<Child />',
      options,
    });
    expect(result.error?.message).toContain("A valid mdxOptions.baseUrl is required");
  });
});

describe("analysis isolation and document identities", () => {
  it("registers ordinary mdast, HAST and detached copies before transformers", async () => {
    const observed: (string | undefined)[] = [];
    const mdast: Plugin<[], Root> = () => (tree) => {
      const heading = tree.children.find(({ type }) => type === "heading")!;
      observed.push(getNodeDocumentId(tree), getNodeDocumentId(heading));
      heading.data = {
        hProperties: { id: getNodeDocumentId(heading) === undefined ? "root" : "child" },
      };
    };
    const hast: Plugin<[], HastRoot> = () => (tree) => {
      observed.push(getNodeDocumentId(tree), getNodeDocumentId(tree.children[0]));
    };
    const change: Plugin<[], Root> = () => (tree) => {
      expect(tree.children.map(getNodeDocumentId)).toEqual([undefined, childId, childId]);
      const first = tree.children[1];
      const second = tree.children[2];
      expect(first.data).not.toBe(second.data);
      expect(first.data?.hProperties).not.toBe(second.data?.hProperties);
      first.data!.hProperties!.id = "changed";
      if (first.type === "heading") first.children = [{ type: "text", value: "Replacement" }];
      tree.children.splice(0, 1);
      const addition: RootContent = {
        type: "paragraph",
        children: [{ type: "text", value: "New" }],
      };
      return { type: "root", children: [second, addition, first] };
    };
    const inspect: Plugin<[], Root> = () => (tree, file) => {
      expect(tree.children.map(getNodeDocumentId)).toEqual([childId, undefined, childId]);
      expect(tree.children.map((node) => node.data?.hProperties?.id)).toEqual([
        "child",
        undefined,
        "changed",
      ]);
      file.data.outline = content(tree);
    };
    const result = await evaluated({
      source: 'import Child from "./child.mdx";\n\n# Root\n\n<Child />\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "## Child" },
        vfileDataIntoScope: "outline",
        mdxOptions: {
          baseUrl: "https://content.example/articles/../root.mdx",
          remarkPlugins: [
            mdast,
            operateOnlyInComposedAst(change),
            operateOnlyInComposedAst(inspect),
          ],
          rehypePlugins: [hast],
        },
      },
    });
    expect(observed).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      childId,
      childId,
      childId,
      childId,
    ]);
    expect(result.scope.outline).toBe("ChildNewReplacement");
    expect(renderToStaticMarkup(result.content)).toBe(
      '<h1 id="root">Root</h1>\n<h2 id="child">Child</h2>\n<h2 id="child">Child</h2>',
    );
  });

  it("leaves root document identities undefined regardless of VFile path", async () => {
    const trees: Root[] = [];
    for (const [path, sources] of [
      ["content/../article.mdx", {}],
      [undefined, undefined],
    ] as const) {
      await evaluated({
        source: new VFile({ value: "# Root", path }),
        options: {
          sources,
          enableSourceComposition: true,
          enableComposedAst: true,
          mdxOptions: {
            baseUrl: "not a URL",
            remarkPlugins: [operateOnlyInComposedAst(collect(trees))],
          },
        },
      });
    }
    expect(trees.map(getNodeDocumentId)).toEqual([undefined, undefined]);
    expect(trees.map((tree) => getNodeDocumentId(tree.children[0]))).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("keeps shared structural source nodes independent in the composed tree", async () => {
    const trees: Root[] = [];
    const repeat: Plugin<[], Root> = () => (tree) => {
      if (getNodeDocumentId(tree) === childId) tree.children.push(tree.children[0]);
    };
    await evaluated({
      source: 'import Child from "./child.mdx";\n\n# Root\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "## Child" },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [repeat, operateOnlyInComposedAst(collect(trees))],
        },
      },
    });
    const [rootHeading, first, second] = trees[0].children;
    expect([rootHeading, first, second].map(getNodeDocumentId)).toEqual([
      undefined,
      childId,
      childId,
    ]);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });

  it("accepts native clone data including cycles, maps, sets and non-shared views", async () => {
    const trees: Root[] = [];
    const buffer = new ArrayBuffer(4);
    const map = new Map<string, unknown>();
    const set = new Set<unknown>([
      new Date(0),
      /test/,
      new Uint8Array(buffer),
      new DataView(buffer),
    ]);
    map.set("cycle", map);
    map.set("linked", set);
    const addData: Plugin<[], Root> = () => (tree) => {
      tree.data = { custom: map };
    };
    await evaluated({
      source: "# Test",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: { remarkPlugins: [addData, operateOnlyInComposedAst(collect(trees))] },
      },
    });
    const clone = trees[0].data?.custom as Map<string, unknown>;
    expect(clone).not.toBe(map);
    expect(clone.get("cycle")).toBe(clone);
    const linked = [...(clone.get("linked") as Set<unknown>)];
    expect(linked.slice(0, 2)).toEqual([new Date(0), /test/]);
    expect((linked[2] as Uint8Array).buffer).toBe((linked[3] as DataView).buffer);
    expect((linked[2] as Uint8Array).buffer).not.toBe(buffer);
  });

  it("captures a detached mdast snapshot before subsequent compiler stages", async () => {
    const trees: Root[] = [];
    let ordinary: Root | undefined;
    const original = { label: "remark" };
    const remember: Plugin<[], Root> = () => (tree) => {
      ordinary = tree;
      tree.data = { custom: original };
    };
    const later: Plugin<[], HastRoot> = () => () => {
      original.label = "rehype";
      if (ordinary) ordinary.children.length = 0;
    };
    await evaluated({
      source: "# Root",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: {
          remarkPlugins: [remember, operateOnlyInComposedAst(collect(trees))],
          rehypePlugins: [later],
        },
      },
    });
    expect(ordinary?.children).toEqual([]);
    expect(original.label).toBe("rehype");
    expect(trees.map(content)).toEqual(["Root"]);
    expect(trees[0].data?.custom).toEqual({ label: "remark" });
    expect(trees[0].data?.custom).not.toBe(original);
  });

  it("defers unsafe capture errors until a document contributes to the tree", async () => {
    const getter = vi.fn(() => "unexpected");
    // The utility is browser-compatible: Proxy traps may run during validation.
    const values = [
      Object.defineProperty({}, "unsafe", { enumerable: true, get: getter }),
      new Proxy({}, { ownKeys: () => [] }),
      new SharedArrayBuffer(4),
      new DataView(new SharedArrayBuffer(4)),
      new Uint8Array(new SharedArrayBuffer(4)),
      Symbol("not cloneable"),
      () => undefined,
    ];
    const trees: Root[] = [];
    for (const value of values) {
      const addData: Plugin<[], Root> = () => (tree) => {
        if (getNodeDocumentId(tree) === childId) tree.data = { custom: value };
      };
      const options = {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "# Raw" },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [addData, operateOnlyInComposedAst(collect(trees))],
        },
      };
      const result = await evaluate({
        source: 'import Child from "./child.mdx";\n\n<Child />',
        options,
      });
      expect(result.error?.message).toContain(`Cannot capture "${childId}"`);
      expect(result.error?.message).toContain("[mdast-util-compose]");
      await evaluated({ source: 'import Child from "./child.mdx";\n\n# Unused', options });
    }
    expect(trees.map(content)).toEqual(Array(values.length).fill("Unused"));
    expect(getter).not.toHaveBeenCalled();
  });

  it("reports detached-data depth errors for an unnamed root and bounds repeated copies", async () => {
    const deep: Plugin<[], Root> = () => (tree) => {
      let value: object = {};
      for (let i = 0; i < 515; i++) value = { value };
      tree.data = { custom: value };
    };
    const empty = operateOnlyInComposedAst(collect([]));
    const invalid = await evaluate({
      source: "# Root",
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        mdxOptions: { remarkPlugins: [deep, empty] },
      },
    });
    expect(invalid.error?.message).toContain('Cannot capture "the root document"');
    expect(invalid.error?.message).toContain("[mdast-util-compose]");
    expect(invalid.error?.message).toMatch(/depth/i);
    for (const [url, path, label] of [
      [baseUrl, "root.mdx", baseUrl],
      ["not a URL", "content/root.mdx", "content/root.mdx"],
    ]) {
      const named = await evaluate({
        source: new VFile({ value: "# Root", path }),
        options: {
          enableSourceComposition: true,
          enableComposedAst: true,
          mdxOptions: { baseUrl: url, remarkPlugins: [deep, empty] },
        },
      });
      expect(named.error?.message).toContain(`Cannot capture ${JSON.stringify(label)}`);
    }

    const wide: Plugin<[], Root> = () => (tree) => {
      if (getNodeDocumentId(tree) === childId) {
        Object.assign((tree.children[0].data ??= {}), {
          custom: Array<string>(180_000).fill("data"),
        });
      }
    };
    const options = {
      sources: { [childId]: "# Raw" },
      enableSourceComposition: true,
      enableComposedAst: true,
      mdxOptions: { baseUrl, remarkPlugins: [wide, empty] },
    };
    const repeatedSource = (count: number) =>
      'import Child from "./child.mdx";\n\n' +
      Array<string>(count).fill("<Child />").join("\n\n");
    // Exceed the removed NMRC 250,000-entry aggregate limit, but not the utility's limit.
    await evaluated({ source: repeatedSource(2), options });
    const expanded = await evaluate({ source: repeatedSource(32), options });
    expect(expanded.error?.message).toContain("[composed ast in mdx] [mdast-util-compose]");
    expect(expanded.error?.message).toMatch(/aggregate|total|budget|limit/i);
    expect(expanded.error?.message).not.toContain("Cannot capture");
  });

  it("preserves child execution error precedence and rejects pathological expansion explicitly", async () => {
    const trees: Root[] = [];
    const unsafe: Plugin<[], Root> = () => (tree) => {
      tree.data = { custom: () => {} };
    };
    const failed = await evaluate({
      source: 'import Child from "./child.mdx";\n\n<Child />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: { [childId]: "export const failed = fail();\n\n# Child" },
        scope: {
          fail() {
            throw new Error("ordinary child failure");
          },
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [unsafe, operateOnlyInComposedAst(collect(trees))],
        },
      },
    });
    expect(failed.error?.message).toBe("ordinary child failure");
    const chain = Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [
        `${origin}${i}.mdx`,
        i === 100 ? "End" : `import Next from "./${i + 1}.mdx";\n\n<Next />`,
      ]),
    );
    const expanded = await evaluate({
      source: 'import First from "./0.mdx";\n\n<First />',
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: chain,
        mdxOptions: { baseUrl, remarkPlugins: [operateOnlyInComposedAst(collect(trees))] },
      },
    });
    expect(expanded.error?.message).toContain(
      "[composed ast in mdx] [mdast-util-compose] Maximum source depth (100) exceeded.",
    );
    expect(trees).toEqual([]);
  });
});

describe("composition metadata and evaluation lifecycle", () => {
  it("commits final callback VFile metadata to the original root and reuses ordinary scope writes", async () => {
    const file = new VFile({
      value:
        '---\ntitle: Root\n---\nimport Child from "./child.mdx";\n\nexport const data = [capture, toc, untouched];\n\n<Child />\n\n{toc}',
      path: "root.mdx",
    });
    const ordinaryValue = { description: "ordinary metadata" };
    const writes: unknown[] = [];
    let scopeValue: unknown;
    const scope = {
      get toc() {
        return scopeValue;
      },
      set toc(value: unknown) {
        writes.push(value);
        scopeValue = value;
      },
    };
    const ordinary: Plugin<[], Root> = () => (tree, actual) => {
      if (getNodeDocumentId(tree) === undefined) {
        expect(actual).toBe(file);
        actual.data.ordinary = "ordinary alias value";
        actual.data.toc = "ordinary toc";
        actual.data.untouched = ordinaryValue;
      } else actual.data.toc = "child local";
    };
    const replace: Plugin<[], Root> = () => (tree, analysis, done) => {
      expect(analysis).not.toBe(file);
      expect(analysis.path).toBe(file.path);
      expect(String(analysis)).toContain("<Child />");
      expect(String(analysis)).not.toContain("title: Root");
      expect(analysis.data).toEqual({});
      analysis.data.discarded = true;
      const output = new VFile(analysis.path);
      output.data.toc = "composed toc";
      output.data.ordinary = "deleted staged collision";
      delete output.data.ordinary;
      output.data.removed = true;
      delete output.data.removed;
      output.message("analysis note");
      done(undefined, tree, output);
    };
    const sources = {
      get [childId]() {
        scope.toc = "registry getter";
        return "---\ntitle: Child\n---\nexport const capture = [toc, untouched, frontmatter.title, import.meta.url];\n\nChild {toc}";
      },
    };
    file.value = String(file).replace("import Child from", "import Child, { capture } from");
    const result = await evaluated({
      source: file,
      options: {
        scope,
        sources,
        parseFrontmatter: true,
        enableSourceComposition: true,
        enableComposedAst: true,
        vfileDataIntoScope: [
          { name: "toc", as: "toc" },
          { name: "ordinary", as: "toc" },
          "untouched",
        ],
        mdxOptions: { baseUrl, remarkPlugins: [ordinary, operateOnlyInComposedAst(replace)] },
      },
    });
    expect(writes).toEqual([
      "ordinary toc",
      "ordinary alias value",
      "registry getter",
      "composed toc",
    ]);
    expect(result.scope).toBe(scope);
    expect(result.mod.data).toEqual([
      ["ordinary alias value", ordinaryValue, "Child", childId],
      "composed toc",
      ordinaryValue,
    ]);
    expect(result.frontmatter).toEqual({ title: "Root" });
    expect(file.data).toEqual({
      matter: { title: "Root" },
      ordinary: "ordinary alias value",
      toc: "composed toc",
      untouched: ordinaryValue,
    });
    expect(file.messages.map(({ reason }) => reason)).toEqual(["analysis note"]);
    expect(renderToStaticMarkup(result.content)).toBe(
      "<p>Child ordinary alias value</p>\ncomposed toc",
    );
  });

  it("injects only new composed keys when selecting all and never commits a failed phase", async () => {
    const reads = vi.fn(() => "ordinary");
    const setter = vi.fn();
    const ordinary: Plugin<[], Root> = () => (_tree, file) => {
      Object.defineProperty(file.data, "original", { enumerable: true, get: reads });
    };
    const produce: Plugin<[], Root> = () => (_tree, file) => {
      file.data.added = "new";
    };
    const fail: Plugin<[], Root> = () => (_tree, file) => {
      file.fail("failed composition");
    };
    const file = new VFile("export const result = added;\n\n{added}");
    const scope = Object.defineProperty({}, "original", { set: setter });
    const options = {
      enableSourceComposition: true,
      enableComposedAst: true,
      scope,
      vfileDataIntoScope: true as const,
      mdxOptions: { remarkPlugins: [ordinary, operateOnlyInComposedAst(produce)] },
    };
    const result = await evaluated({ source: file, options });
    expect(reads).toHaveBeenCalledTimes(1);
    expect(setter).toHaveBeenCalledExactlyOnceWith("ordinary");
    expect(result.mod.result).toBe("new");
    expect(file.data.added).toBe("new");
    const failedFile = new VFile("ignored");
    const failed = await evaluate({
      source: failedFile,
      options: {
        ...options,
        mdxOptions: {
          remarkPlugins: [operateOnlyInComposedAst(produce), operateOnlyInComposedAst(fail)],
        },
      },
    });
    expect(failed.error?.message).toBe("failed composition");
    expect(failedFile.data).toEqual({});
  });

  it("retains ordinary commit-time VFile and scope setter behavior", async () => {
    const produce: Plugin<[], Root> = () => (_tree, analysis) => {
      analysis.data.first = 1;
      analysis.data.second = 2;
    };
    const options = {
      enableSourceComposition: true,
      enableComposedAst: true,
      vfileDataIntoScope: ["first", "second"],
      mdxOptions: { remarkPlugins: [operateOnlyInComposedAst(produce)] },
    };
    const file = new VFile("# Root");
    Object.defineProperty(file.data, "second", {
      set() {
        throw new Error("metadata setter");
      },
    });
    const metadataError = await evaluate({ source: file, options });
    expect(metadataError.error?.message).toBe("metadata setter");
    expect(file.data.first).toBe(1);
    expect(metadataError.scope).toHaveProperty("first", undefined);
    const second = new VFile("# Root");
    const scope = Object.defineProperty({}, "second", {
      set(value: unknown) {
        if (value === 2) throw new Error("scope setter");
      },
    });
    const scopeError = await evaluate({ source: second, options: { ...options, scope } });
    expect(scopeError.error?.message).toBe("scope setter");
    expect(second.data).toEqual({ first: 1, second: 2 });
    expect(scopeError.scope).toHaveProperty("first", 1);
  });

  it("isolates concurrent and cached evaluations, including ordinary runtime HTML", async () => {
    const inspect: Plugin<[], Root> = () => async (tree, file) => {
      await Promise.resolve();
      file.data.summary = [getNodeDocumentId(tree), file.path, content(tree)];
      tree.children = [];
    };
    const remarkPlugins = [operateOnlyInComposedAst(inspect)];
    const source =
      'import Child from "./child.mdx";\n\nexport const report = summary;\n\n<Child />';
    const debug = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const labels = ["first", "second", "third"];
      const results = await Promise.all(
        labels.map((label, index) =>
          evaluated({
            source: new VFile({ value: source, path: `${label}.mdx` }),
            options: {
              enableSourceComposition: true,
              enableComposedAst: true,
              sources: { [childId]: "# Child {label}" },
              scope: { label },
              disableRuntimeCache: index === 2,
              vfileDataIntoScope: "summary",
              mdxOptions: { baseUrl, remarkPlugins },
              debug: { compiledSource: true },
            },
          }),
        ),
      );
      const rootCode = debug.mock.calls
        .flat()
        .filter((code: unknown) => String(code).includes("const report = summary"));
      expect(rootCode).toHaveLength(labels.length);
      expect(new Set(rootCode).size).toBe(1);
      for (const index of [1, 2, 0]) {
        const label = labels[index];
        expect(results[index].mod.report).toEqual([undefined, `${label}.mdx`, "Child label"]);
        expect(renderToStaticMarkup(results[index].content)).toBe(`<h1>Child ${label}</h1>`);
      }
    } finally {
      debug.mockRestore();
    }
  });
});
