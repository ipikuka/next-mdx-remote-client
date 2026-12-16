/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root } from "mdast";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { describe, expect, it, vi } from "vitest";

import {
  evaluate,
  getNodeDocumentId,
  operateOnlyInComposedAst,
  type EvaluateProps,
} from "../src/rsc/index.js";

const baseUrl = "https://content.example/article.mdx";
const childUrl = "https://content.example/child.md";
const moduleSource = 'import { label } from "fixture";\n\n# Root\n\nValue: {label}';
const compositionSource =
  'import Child from "./child.md";\n\n# Root\n\n<Child />\n\n## Conclusion';
const childSource = "# Child\n\nValue: {label}";
const modules = { fixture: { label: "from module" } };
const sources = { [childUrl]: childSource };

async function render(props: EvaluateProps) {
  const result = await evaluate(props);
  expect(result.error).toBeUndefined();
  return renderToStaticMarkup(result.content);
}

describe("format selection with module resolution and source composition", () => {
  it("renders explicit Markdown normally with MRF enabled", async () => {
    const source = moduleSource;
    const mdxOptions = { format: "md" } as const;
    const plain = await render({ source, options: { mdxOptions } });
    const resolved = await render({
      source,
      options: { enableModuleResolution: true, modules, mdxOptions },
    });

    expect(resolved).toBe(plain);
    expect(resolved).toContain("import { label } from");
    expect(resolved).toContain("<h1>Root</h1>");
    expect(resolved).toContain("<p>Value: {label}</p>");
    expect(resolved).not.toContain("from module");
  });

  it("renders explicit Markdown normally with SCF enabled", async () => {
    const source = compositionSource;
    const mdxOptions = { format: "md", baseUrl } as const;
    const plain = await render({ source, options: { mdxOptions } });
    const composed = await render({
      source,
      options: { enableSourceComposition: true, sources, mdxOptions },
    });

    expect(composed).toBe(plain);
    expect(composed).toContain("import Child from");
    expect(composed).toContain("<h1>Root</h1>");
    expect(composed).toContain("<h2>Conclusion</h2>");
    expect(composed).not.toContain("<h1>Child</h1>");
  });

  it("runs CAST on an independent root-only Markdown tree", async () => {
    const ordinaryTrees: Root[] = [];
    const analysisTrees: Root[] = [];
    const ordinary: Plugin<[], Root> = () => (tree) => {
      ordinaryTrees.push(tree);
    };
    const inspect: Plugin<[], Root> = () => (tree, file) => {
      analysisTrees.push(tree);
      file.data.headings = tree.children.flatMap((node) =>
        node.type === "heading"
          ? node.children.flatMap((child) => (child.type === "text" ? [child.value] : []))
          : [],
      );
    };
    const source = compositionSource;
    const result = await evaluate({
      source,
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources,
        vfileDataIntoScope: "headings",
        mdxOptions: {
          format: "md",
          baseUrl,
          remarkPlugins: [ordinary, operateOnlyInComposedAst(inspect)],
        },
      },
    });

    expect(result.error).toBeUndefined();
    expect(ordinaryTrees).toHaveLength(1);
    expect(analysisTrees).toHaveLength(1);
    const tree = analysisTrees[0];
    expect(tree).not.toBe(ordinaryTrees[0]);
    expect(tree.children).toEqual(ordinaryTrees[0].children);
    expect(tree.children.map((node) => node.type)).toEqual([
      "paragraph",
      "heading",
      "html",
      "heading",
    ]);
    expect(tree.children.map(getNodeDocumentId)).toEqual(tree.children.map(() => undefined));
    expect(result.scope.headings).toEqual(["Root", "Conclusion"]);
    expect(renderToStaticMarkup(result.content)).toBe(
      await render({ source, options: { mdxOptions: { format: "md", baseUrl } } }),
    );
  });

  it('detects Markdown from a root VFile with a ".md" path', async () => {
    const source = new VFile({ value: moduleSource, path: "article.md" });
    const detected = await render({
      source,
      options: {
        enableModuleResolution: true,
        modules,
        mdxOptions: { format: "detect" },
      },
    });

    expect(detected).toBe(
      await render({ source: moduleSource, options: { mdxOptions: { format: "md" } } }),
    );
    expect(detected).toContain("import { label } from");
    expect(detected).toContain("<p>Value: {label}</p>");
    expect(detected).not.toContain("from module");
  });

  it('detects MDX from a root VFile with a ".mdx" path', async () => {
    const source = new VFile({ value: moduleSource, path: "article.mdx" });
    const detected = await render({
      source,
      options: {
        enableModuleResolution: true,
        modules,
        mdxOptions: { format: "detect" },
      },
    });

    expect(detected).toBe("<h1>Root</h1>\n<p>Value: from module</p>");
    expect(detected).not.toContain("import { label } from");
  });

  it.each(["./child.md", "shared-child"])(
    'compiles registered raw source "%s" as MDX with detect',
    async (specifier) => {
      const key = specifier === "./child.md" ? childUrl : specifier;
      const source = `import Child from "${specifier}";\n\n# Root\n\n<Child />`;
      const result = await render({
        source,
        options: {
          enableSourceComposition: true,
          sources: { [key]: childSource },
          scope: { label: "inherited" },
          mdxOptions: { format: "detect", baseUrl },
        },
      });

      expect(result).toBe("<h1>Root</h1>\n<h1>Child</h1>\n<p>Value: inherited</p>");
      expect(result).not.toContain("{label}");
    },
  );

  it("does not read unused registry values in Markdown with all features enabled", async () => {
    const readModule = vi.fn(() => ({ label: "from module" }));
    const readSource = vi.fn(() => childSource);
    const modules = Object.defineProperty({}, "fixture", {
      enumerable: true,
      get: readModule,
    });
    const sources = Object.defineProperty({}, childUrl, {
      enumerable: true,
      get: readSource,
    });
    const inspect = vi.fn((_tree: Root) => undefined);
    const plugin: Plugin<[], Root> = () => (tree) => {
      inspect(tree);
    };
    const source = `${moduleSource}\n\n${compositionSource}`;
    const result = await render({
      source,
      options: {
        enableModuleResolution: true,
        enableSourceComposition: true,
        enableComposedAst: true,
        modules,
        sources,
        mdxOptions: {
          format: "md",
          baseUrl,
          remarkPlugins: [operateOnlyInComposedAst(plugin)],
        },
      },
    });

    expect(result).toBe(
      await render({ source, options: { mdxOptions: { format: "md", baseUrl } } }),
    );
    expect(result).toContain("import { label } from");
    expect(result).toContain("import Child from");
    expect(result).not.toContain("<h1>Child</h1>");
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(readModule).not.toHaveBeenCalled();
    expect(readSource).not.toHaveBeenCalled();
  });
});
