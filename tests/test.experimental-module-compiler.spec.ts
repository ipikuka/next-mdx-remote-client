/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { compile as compileMdx } from "@mdx-js/mdx";
import type { Program } from "estree-jsx";
import type { Root } from "hast";
import { jsx, jsxs, Fragment } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { describe, expect, it } from "vitest";

import { serialize } from "../src/experimental/csr/serialize.js";
import { compile } from "../src/experimental/lib/compile.js";
import type { CompileOptions } from "../src/experimental/lib/types.js";
import { evaluate } from "../src/experimental/rsc/evaluate.js";

async function compileSource(source: string, options?: CompileOptions) {
  return String((await compile(new VFile(source), options)).compiledSource);
}

const marker = /\/\* nmrc:experimental:modules:v1 binding=(_nmrcModules\d*) \*\/\n$/;

function execute<T>(
  code: string,
  registry: Record<string, unknown>,
  baseUrl?: string | URL,
  calls: string[] = [],
): T {
  const run = new Function(code);
  return run({
    jsx,
    jsxs,
    Fragment,
    baseUrl,
    moduleResolution: {
      resolveStatic(key: string) {
        calls.push(key);
        return registry[key];
      },
      async resolveDynamic(key: unknown, base: string | URL | undefined) {
        calls.push(JSON.stringify([key, base]));
        return registry[String(key)];
      },
    },
  }) as T;
}

const recma =
  (edit: (tree: Program) => void): Plugin<[], Program> =>
  () =>
    edit;

describe("experimental MDX compiler", () => {
  it("lowers all static import bindings synchronously and retains namespace identity", async () => {
    const code = await compileSource(`
import one, {named as alias} from "both";
import {named} from "both";
import two, * as ns from "namespace";
import * as only from "namespace";
import "side-effect";
export const result = [one, alias, named, two, ns, only];
`);
    expect(code).toMatch(marker);
    expect(code).not.toMatch(/await|_resolveDynamicMdxSpecifier|_importMetaUrl/);
    const namespace = { default: "two" };
    Object.defineProperty(namespace, "then", {
      get() {
        throw new Error("The static namespace was assimilated");
      },
    });
    const calls: string[] = [];
    const result = execute<{ result: unknown[] }>(
      code,
      { both: { default: "one", named: 2 }, namespace, "side-effect": {} },
      undefined,
      calls,
    ).result;
    expect(result).toEqual(["one", 2, 2, "two", namespace, namespace]);
    expect(result[4]).toBe(namespace);
    expect(calls).toEqual(["both", "both", "namespace", "namespace", "side-effect"]);
  });

  it("preserves the lowered layout, aliased re-exports and export-star spread", async () => {
    const code = await compileSource(`
export {default, name as label} from "layout";
export * from "values";

# Heading
`);
    const layout = {
      default: ({ children }: { children: React.ReactNode }) => jsx("main", { children }),
      name: "title",
    };
    const mod = execute<{ default: () => React.JSX.Element; label: string; value: number }>(
      code,
      { layout, values: { value: 42 } },
    );
    expect(mod.label).toBe("title");
    expect(mod.value).toBe(42);
    expect(renderToStaticMarkup(mod.default())).toBe("<main><h1>Heading</h1></main>");
  });

  it.each([
    "package",
    "@scope/package/subpath",
    "@/parts/A",
    "~/A",
    "#A",
    "node:path",
    "https://example.com/a%2Fb",
    "file:///docs/A",
  ])("retains the exact key for %s without baseUrl", async (key) => {
    const code = await compileSource(`import ${JSON.stringify(key)};`);
    const calls: string[] = [];
    execute(code, {}, undefined, calls);
    expect(calls).toEqual([key]);
  });

  it("resolves document-relative and protocol-relative specifiers against URL and string bases", async () => {
    const source =
      'import "./logo.png";\nimport "../shared.js";\nexport { x } from "//assets.example/x";';
    const urls = ["https://docs.example/a/doc.mdx", "https://docs.example/b/doc.mdx"];
    const compiled = await Promise.all(
      urls.map((url, index) =>
        compileSource(source, { mdxOptions: { baseUrl: index ? url : new URL(url) } }),
      ),
    );
    for (const [index, code] of compiled.entries()) {
      const calls: string[] = [];
      execute(code, { "https://assets.example/x": { x: 1 } }, undefined, calls);
      expect(calls).toEqual([
        `https://docs.example/${index === 0 ? "a" : "b"}/logo.png`,
        "https://docs.example/shared.js",
        "https://assets.example/x",
      ]);
    }
  });

  it.each([undefined, "not-a-url", "data:text/plain,document"])(
    "reports a positioned static relative import error with baseUrl %s",
    async (baseUrl) => {
      const source = '# Heading\n\nimport "./image.png";';
      await expect(compileSource(source, { mdxOptions: { baseUrl } })).rejects.toThrow(
        /valid mdxOptions.baseUrl.*"\.\/image\.png"[\s\S]*3 \| import/,
      );
    },
  );

  it("uses the document origin for explicit root imports", async () => {
    const source = 'import "/images/logo.png";';
    await expect(compileSource(source)).rejects.toThrow(/valid mdxOptions.baseUrl/);
    const code = await compileSource(source, {
      mdxOptions: { baseUrl: "https://docs.example/nested/doc.mdx" },
    });
    const calls: string[] = [];
    execute(code, {}, undefined, calls);
    expect(calls).toEqual(["https://docs.example/images/logo.png"]);
  });

  it("matches the actual MDX runtime specifier helper for statically normalized keys", async () => {
    const baseUrl = new URL("https://docs.example/nested/doc.mdx");
    const upstream = await compileMdx('export const load = () => import("pkg");', {
      outputFormat: "function-body",
      baseUrl,
      recmaPlugins: [
        recma((tree) => {
          const result = tree.body.find((node) => node.type === "ReturnStatement");
          if (!result) throw new Error("Missing MDX function-body return");
          result.argument = { type: "Identifier", name: "_resolveDynamicMdxSpecifier" };
        }),
      ],
    });
    const resolveUpstream = new Function(String(upstream))({ jsx, jsxs, Fragment }) as (
      specifier: string,
    ) => string;
    const keys = [
      "/",
      "/images/logo.png",
      "./",
      "./a b",
      "../",
      "../logo.png?x#y",
      "//CDN.example/x",
      "@scope/pkg/path",
      "@/alias",
      "~/alias",
      "#entry",
      "node:path",
      "HTTPS://EXAMPLE.COM:443/a/../b",
      "file:///a/../logo.png",
      "  /raw",
    ];
    const code = await compileSource(
      keys.map((key) => `import ${JSON.stringify(key)};`).join("\n"),
      {
        mdxOptions: { baseUrl },
      },
    );
    const calls: string[] = [];
    execute(code, {}, undefined, calls);
    expect(calls).toEqual(keys.map(resolveUpstream));
  });

  it("passes the RSC baseUrl into compilation and preserves the error result shape", async () => {
    const result = await evaluate({
      source: 'import "./logo.png";',
      options: { mdxOptions: { baseUrl: new URL("https://docs.example/doc.mdx") } },
    });
    // MR4B emits the call; the RSC runtime adapter is installed in MR4C.
    expect(result.error?.message).toMatch(/resolveStatic/);
    expect(result.mod).toEqual({});
  });

  it("keeps authored top-level and nested awaits, even with repeated specifiers", async () => {
    const code = await compileSource(`
import * as stable from "pkg";
export const loaded = await import("pkg");
export async function load(key) { return await import(key); }

{await import("pkg")}
`);
    expect(code).toContain(".resolveStatic(");
    expect(code.match(/await _nmrcModules\.resolveDynamic/g)).toHaveLength(3);
    expect(() => new Function(code)).toThrow(SyntaxError);
  });

  it("passes computed, literal and nested dynamic arguments to the adapter", async () => {
    const baseUrl = "https://docs.example/a/doc.mdx";
    const code = await compileSource(
      `
export const load = key => import(key);
export const literal = () => import("./shared");
export const nested = () => import(import("inner"));
`,
      { mdxOptions: { baseUrl } },
    );
    expect(code).not.toMatch(/\bimport\(/);
    expect(code).toContain(
      `resolveDynamic(_nmrcModules.resolveDynamic("inner", "${baseUrl}"), "${baseUrl}")`,
    );
    const calls: string[] = [];
    const mod = execute<{
      load: (value: unknown) => Promise<unknown>;
      literal: () => Promise<unknown>;
    }>(code, { "./shared": 7 }, undefined, calls);
    await expect(mod.load("pkg")).resolves.toBeUndefined();
    await expect(mod.literal()).resolves.toBe(7);
    expect(calls).toEqual([
      JSON.stringify(["pkg", baseUrl]),
      JSON.stringify(["./shared", baseUrl]),
    ]);
  });

  it("passes the runtime base for dynamic imports without an eager guard", async () => {
    const code = await compileSource('export const load = () => import("./later");');
    expect(code).toContain('resolveDynamic("./later", _importMetaUrl)');
    expect(code).not.toContain("if (!_importMetaUrl)");
    const calls: string[] = [];
    const baseUrl = new URL("https://docs.example/doc.mdx");
    const mod = execute<{ load: () => Promise<unknown> }>(code, {}, baseUrl, calls);
    await mod.load();
    await execute<typeof mod>(code, {}, undefined, calls).load();
    expect(calls).toEqual([
      JSON.stringify(["./later", baseUrl]),
      JSON.stringify(["./later", undefined]),
    ]);
  });

  it("preserves dynamic expressions in MDX JSX attributes", async () => {
    const code = await compileSource('<div data-load={() => import("asset")} />');
    expect(code).toContain('() => _nmrcModules.resolveDynamic("asset", _importMetaUrl)');
  });

  it("preserves the upstream import.meta.url binding and guard beside transformed imports", async () => {
    const code = await compileSource('import "pkg";\nexport const url = import.meta.url;');
    expect(code).toContain("const _importMetaUrl = arguments[0].baseUrl");
    expect(() => execute(code, {})).toThrow(/options.baseUrl/);
    expect(execute<{ url: string }>(code, {}, "https://docs.example/doc.mdx").url).toBe(
      "https://docs.example/doc.mdx",
    );
  });

  it("preserves no-import output bytes, public URL references and ESM removal", async () => {
    const source =
      'export const value = 1;\n\n![Logo](/images/logo.png)\n\n<img src="/images/logo.png" />';
    const baseline = String(await compileMdx(source, { outputFormat: "function-body" }));
    expect(await compileSource(source)).toBe(baseline);
    const stripped = await compileSource(
      'import "./unavailable";\nexport { value } from "./gone";\n\n# Hello',
      { disableImports: true, disableExports: true },
    );
    expect(stripped).toBe(await compileSource("# Hello"));
  });

  it("uses the registry for MDX's generated classic JSX import", async () => {
    const code = await compileSource("# Hello", { mdxOptions: { jsxRuntime: "classic" } });
    expect(code).toContain('resolveStatic("react")');
    expect(code).not.toContain("await");
  });

  it("allocates around AST identifiers independently of scope and leaves strict mode first", async () => {
    const source =
      'import "pkg";\nexport const name = _nmrcModules;\nexport const flag = _nmrcModules2;';
    const result = await serialize({
      source,
      options: { scope: { _nmrcModules1: 1 } },
    });
    const withoutScope = await serialize({ source });
    if (!("compiledSource" in result)) throw result.error;
    if (!("compiledSource" in withoutScope)) throw withoutScope.error;
    const { compiledSource: code } = result;
    expect(code).toMatch(
      /^"use strict";\nconst _nmrcModules1 = arguments\[0\]\.moduleResolution;/,
    );
    expect(code.match(marker)?.[1]).toBe("_nmrcModules1");
    expect(code).toBe(withoutScope.compiledSource);
    expect(Object.keys(result).sort()).toEqual(["compiledSource", "frontmatter", "scope"]);
    expect(result.scope).toEqual({ _nmrcModules1: 1 });
  });

  it("observes user rehype output before lowering and user recma before rewriting", async () => {
    const events: string[] = [];
    const addImport: Plugin<[], Root> = () => (tree) => {
      events.push("rehype");
      tree.children.unshift({
        type: "mdxjsEsm",
        value: 'import "injected"',
        data: {
          estree: {
            type: "Program",
            sourceType: "module",
            body: [
              {
                type: "ImportDeclaration",
                specifiers: [],
                attributes: [],
                source: { type: "Literal", value: "injected" },
              },
            ],
          },
        },
      });
    };
    const inspect = recma((tree) => {
      events.push("recma");
      expect(
        tree.body.some(
          (node) =>
            node.type === "ExpressionStatement" &&
            node.expression.type === "AwaitExpression" &&
            node.expression.argument.type === "ImportExpression",
        ),
      ).toBe(true);
      // User-produced awaits can also be positionless.
      tree.body.splice(1, 0, {
        type: "ExpressionStatement",
        expression: {
          type: "AwaitExpression",
          argument: { type: "Literal", value: 7 },
        },
      });
    });
    const code = await compileSource("# Hello", {
      mdxOptions: { rehypePlugins: [addImport], recmaPlugins: [inspect] },
    });
    expect(events).toEqual(["rehype", "recma"]);
    expect(code).toContain('resolveStatic("injected")');
    expect(code).toContain("await 7;");
  });

  it("accepts a recma asset replacement and removes the now-unused MDX helpers", async () => {
    const replaceAsset = recma((tree) => {
      tree.body = tree.body.map((node) => {
        if (
          node.type !== "VariableDeclaration" ||
          !node.declarations.some(
            ({ init }) =>
              init?.type === "AwaitExpression" && init.argument.type === "ImportExpression",
          )
        )
          return node;
        return {
          type: "VariableDeclaration",
          kind: "const",
          declarations: [
            {
              type: "VariableDeclarator",
              id: { type: "Identifier", name: "image" },
              init: { type: "Literal", value: "/assets/logo.png" },
            },
          ],
        };
      });
    });
    const code = await compileSource('import image from "./logo.png";\nexport { image };', {
      mdxOptions: { recmaPlugins: [replaceAsset] },
    });
    expect(code).not.toMatch(/_nmrcModules|_importMetaUrl|_resolveDynamicMdxSpecifier/);
    expect(execute<{ image: string }>(code, {}).image).toBe("/assets/logo.png");
  });

  it.each([
    [
      "cloned import",
      recma((tree) => {
        tree.body = structuredClone(tree.body);
      }),
      /unproven import/,
    ],
    [
      "raw import",
      recma((tree) => {
        tree.body.push({
          type: "ImportDeclaration",
          specifiers: [],
          attributes: [],
          source: { type: "Literal", value: "late" },
        });
      }),
      /raw module declaration/,
    ],
    [
      "mutated source",
      recma((tree) => {
        for (const node of tree.body) {
          if (
            node.type === "ExpressionStatement" &&
            node.expression.type === "AwaitExpression"
          ) {
            const imported = node.expression.argument;
            if (
              imported.type === "ImportExpression" &&
              imported.source.type === "CallExpression"
            ) {
              const source = imported.source.arguments[0];
              if (source.type === "Literal") source.value = "changed";
            }
          }
        }
      }),
      /changed a compiler-generated static await/,
    ],
    [
      "mutated helper",
      recma((tree) => {
        const helper = tree.body.find(
          (node) =>
            node.type === "FunctionDeclaration" &&
            node.id.name === "_resolveDynamicMdxSpecifier",
        );
        if (helper?.type === "FunctionDeclaration") helper.body.body = [];
      }),
      /changed an MDX-owned helper/,
    ],
  ] as const)("fails closed for a %s", async (_label, plugin, error) => {
    await expect(
      compileSource('import "pkg";', { mdxOptions: { recmaPlugins: [plugin] } }),
    ).rejects.toThrow(error);
  });

  it.each(["_resolveDynamicMdxSpecifier", "_importMetaUrl"])(
    "detects collisions with %s",
    async (name) => {
      await expect(compileSource(`import "pkg";\nexport const ${name} = 1;`)).rejects.toThrow(
        /ambiguous MDX/,
      );
    },
  );
});
