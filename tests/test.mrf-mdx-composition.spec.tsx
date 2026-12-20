/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import { evaluate as evaluateMdx } from "@mdx-js/mdx";
import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as runtime from "react/jsx-runtime";
import { describe, expect, it, vi } from "vitest";
import type { VFile } from "vfile";

import { evaluate, MDXRemote, type Modules } from "../src/rsc/index.js";
import { prepareRawMdxModules } from "../src/rsc/prepare-raw-mdx-modules.js";
import type { EvaluateOptions } from "../src/rsc/types.js";

vi.mock("../src/lib/function-cache.js", async (load) => {
  const original = await load<typeof import("../src/lib/function-cache.js")>();
  const require = createRequire(import.meta.url);
  const { importFromHost } = require("./context/hybrid-host-loader.mjs") as {
    importFromHost: (key: string) => Promise<unknown>;
  };
  const { constructAsyncFromHost } = require("./context/mdx-composition-host.mjs") as {
    constructAsyncFromHost: (
      keys: string[],
      source: string,
    ) => (...values: unknown[]) => unknown;
  };

  return {
    ...original,
    getConstructedFunction(...args: Parameters<typeof original.getConstructedFunction>) {
      const [, keys, code] = args;
      // Vitest's forks project does not provide a native import callback to generated functions.
      if (code === "return import(specifier);")
        return (key: unknown) => importFromHost(String(key));
      if (code.includes("getNameForComposition") && code.includes("await import(")) {
        return constructAsyncFromHost(keys, code);
      }

      return original.getConstructedFunction(...args);
    },
  };
});

const rootUrl = "https://content.example/articles/article.mdx";
const introductionUrl = "https://content.example/partials/Introduction.mdx";
const disclaimerUrl = "https://content.example/partials/Disclaimer.mdx";
const noteUrl = "https://content.example/partials/Note.mdx";

const Badge = ({ children }: { children?: ReactNode }) => <b>{children}</b>;
const CustomBadge = ({ children }: { children?: ReactNode }) => <i>{children}</i>;
const Button = ({ children }: { children?: ReactNode }) => <button>{children}</button>;
const Heading = ({ children }: { children?: ReactNode }) => <h3>{children}</h3>;

async function evaluated(props: Parameters<typeof evaluate>[0]) {
  const result = await evaluate(props);
  if (result.error) throw result.error;
  const Content = result.mod.default;
  if (!Content) throw new Error("Expected an MDX default export");
  return { result, Content };
}

describe("RSC component binding", () => {
  it("binds the original default component and merges explicit overrides with evaluation defaults", async () => {
    const components = { Badge, Button };
    const { result, Content } = await evaluated({
      source: "<Badge>Featured</Badge><Button>{props.label ?? 'Read'}</Button>",
      components,
    });
    const defaultHtml = "<b>Featured</b>\n<button>Read</button>";

    expect(result.content.type).toBe(Content);
    expect(result.content.props.components).toBe(components);
    expect(renderToStaticMarkup(result.content)).toBe(defaultHtml);
    expect(renderToStaticMarkup(<Content />)).toBe(defaultHtml);
    expect(renderToStaticMarkup(<Content components={components} />)).toBe(defaultHtml);
    expect(renderToStaticMarkup(<Content components={{}} />)).toBe(defaultHtml);
    expect(
      renderToStaticMarkup(<Content label="Open" components={{ Badge: CustomBadge }} />),
    ).toBe("<i>Featured</i>\n<button>Open</button>");
  });

  it("renders ordinary Markdown with no mapping and retains missing-component diagnostics", async () => {
    const { Content } = await evaluated({ source: "# Ordinary Markdown" });
    expect(renderToStaticMarkup(<Content />)).toBe("<h1>Ordinary Markdown</h1>");

    const { Content: Missing } = await evaluated({ source: "<Unmapped />" });
    expect(() => renderToStaticMarkup(<Missing />)).toThrow(
      "Expected component `Unmapped` to be defined",
    );
  });

  it("keeps all exports and exposes the provider to named JSX render functions", async () => {
    const { result, Content } = await evaluated({
      source: `export { label } from "fixture";
export const version = "1.0";
export function calculate(n) { return n * 2; }
export function Named() { return <Badge>Named JSX</Badge>; }

<Badge>Featured</Badge>`,
      components: { Badge },
      options: {
        enableModuleResolution: true,
        modules: { fixture: { label: "kept" } },
        nativeModuleImportFallback: false,
      },
    });
    const Named = result.mod.Named as ComponentType;

    expect(Object.keys(result).sort()).toEqual(["content", "frontmatter", "mod", "scope"]);
    expect(Object.getOwnPropertyNames(result.mod).sort()).toEqual([
      "Named",
      "calculate",
      "default",
      "label",
      "version",
    ]);
    expect(result.mod.default).toBe(Content);
    expect(result.content.type).toBe(Content);
    expect(result.mod.version).toBe("1.0");
    expect(result.mod.label).toBe("kept");
    expect(result.mod.calculate).toEqual(expect.any(Function));
    expect((result.mod.calculate as (n: number) => number)(3)).toBe(6);
    expect(renderToStaticMarkup(<Named />)).toBe("<b>Named JSX</b>");
  });

  it("uses the compiler's wrapper, Markdown override and explicit layout semantics", async () => {
    const wrapper = ({ children }: { children?: ReactNode }) => <aside>{children}</aside>;
    const explicitWrapper = ({ children }: { children?: ReactNode }) => (
      <article>{children}</article>
    );
    const components = { h1: Heading, wrapper };

    const { Content } = await evaluated({ source: "# Title", components });
    expect(renderToStaticMarkup(<Content />)).toBe("<aside><h3>Title</h3></aside>");
    expect(renderToStaticMarkup(<Content components={{ wrapper: explicitWrapper }} />)).toBe(
      "<article><h3>Title</h3></article>",
    );

    const { Content: WithLayout } = await evaluated({
      source: `export default function Layout({ children }) { return <main>{children}</main>; }
export function Badge({ children }) { return <small>{children}</small>; }

# Title

<Badge>Local</Badge>`,
      components: { ...components, Badge },
    });
    const html = renderToStaticMarkup(<WithLayout components={{ Badge: CustomBadge }} />);
    expect(html).toMatch(/^<main><h3>Title<\/h3>\s*<small>Local<\/small><\/main>$/);
  });

  it("leaves top-level JSX expressions subject to the compiler's lexical binding rules", async () => {
    const result = await evaluate({
      source: "export const element = <Badge>Module-level JSX</Badge>;",
      components: { Badge },
    });
    expect(result.error).toBeInstanceOf(ReferenceError);
    expect(result.error?.message).toBe("Badge is not defined");
    expect(result.mod).toEqual({});
  });

  const paths: { name: string; options: EvaluateOptions; source: string }[] = [
    { name: "standard async", options: {}, source: "<Badge>Path</Badge>" },
    {
      name: "standard sync with imports disabled",
      options: { disableImports: true },
      source: 'import "removed";\n\n<Badge>Path</Badge>',
    },
    {
      name: "standard with exports disabled",
      options: { disableExports: true },
      source: "export const hidden = 1;\n\n<Badge>Path</Badge>",
    },
    {
      name: "registry-only async",
      options: {
        enableModuleResolution: true,
        modules: { fixture: { word: "Path" } },
        nativeModuleImportFallback: false,
      },
      source: 'import { word } from "fixture";\n\n<Badge>{word}</Badge>',
    },
    {
      name: "MRF sync with imports disabled",
      options: { enableModuleResolution: true, modules: {}, disableImports: true },
      source: 'import "removed";\n\n<Badge>Path</Badge>',
    },
    {
      name: "hybrid native fallback",
      options: { enableModuleResolution: true, modules: {} },
      source: 'import { basename } from "node:path";\n\n<Badge>{basename("/dir/Path")}</Badge>',
    },
    {
      name: "hybrid with exports disabled",
      options: { enableModuleResolution: true, modules: {}, disableExports: true },
      source: "export const hidden = 1;\n\n<Badge>Path</Badge>",
    },
  ];

  it.each(paths)("supplies the same provider in $name", async ({ options, source }) => {
    const { result, Content } = await evaluated({ source, options, components: { Badge } });
    expect(renderToStaticMarkup(result.content)).toBe("<b>Path</b>");
    expect(renderToStaticMarkup(<Content />)).toBe("<b>Path</b>");
    expect(Object.getOwnPropertyNames(result.mod)).toEqual(["default"]);
  });
});

describe("raw MDX composition", () => {
  it.each([
    { first: "Introduction", second: "Disclaimer", injectScope: false },
    { first: "Disclaimer", second: "Introduction", injectScope: false },
    { first: "Introduction", second: "Disclaimer", injectScope: true },
    { first: "Disclaimer", second: "Introduction", injectScope: true },
  ])(
    "captures the final root scope before registry access ($first first, injectScope=$injectScope)",
    async ({ first, second, injectScope }) => {
      const scope = { author: "Caller author" };
      const lookups: string[] = [];
      const partial = "export const inheritedAuthor = author;";
      const sources = {
        get [introductionUrl]() {
          lookups.push("Introduction");
          scope.author = "Introduction getter";
          return partial;
        },
        get [disclaimerUrl]() {
          lookups.push("Disclaimer");
          scope.author = "Disclaimer getter";
          return partial;
        },
      };
      const source = `import { inheritedAuthor as firstAuthor } from "../partials/${first}.mdx";
import { inheritedAuthor as secondAuthor } from "../partials/${second}.mdx";
export { firstAuthor, secondAuthor };
export const rootAuthor = author;`;
      const { result } = await evaluated({
        source,
        options: {
          enableSourceComposition: true,
          sources,
          scope,
          vfileDataIntoScope: injectScope ? "author" : undefined,
          mdxOptions: {
            baseUrl: rootUrl,
            remarkPlugins: [
              () => (_tree: unknown, file: VFile) => {
                if (String(file) === source) file.data.author = "Root VFile author";
              },
            ],
          },
        },
      });

      const expectedAuthor = injectScope ? "Root VFile author" : "Caller author";
      expect(lookups).toEqual([first, second]);
      expect(result.mod.firstAuthor).toBe(expectedAuthor);
      expect(result.mod.secondAuthor).toBe(expectedAuthor);
      expect(result.mod.rootAuthor).toBe(`${second} getter`);
      expect(result.scope).toBe(scope);
    },
  );

  it("reads scope getters once for imports-free MDX with VFile injection enabled", async () => {
    let reads = 0;
    const scope = {
      get author() {
        return ++reads;
      },
    };
    const toc = { title: "Root contents" };
    const { result } = await evaluated({
      source: "export const readsSeen = author;\nexport const contents = toc;",
      options: {
        enableSourceComposition: true,
        sources: {},
        scope,
        vfileDataIntoScope: "toc",
        mdxOptions: {
          remarkPlugins: [
            () => (_tree: unknown, file: VFile) => {
              file.data.toc = toc;
            },
          ],
        },
      },
    });

    expect(reads).toBe(1);
    expect(result.mod.readsSeen).toBe(1);
    expect(result.mod.contents).toBe(toc);
    expect(result.scope).toBe(scope);
    expect(result.scope.toc).toBe(toc);
  });

  it.each(["introduction first", "disclaimer first"])(
    "prepares a diamond once with shared scope, default mappings and isolated invocation overrides (%s)",
    async (order) => {
      const shared = { identity: "caller object" };
      const toc = { title: "Root contents" };
      const track = vi.fn((name: string) => name);
      const compiled = vi.fn<(source: string) => void>();
      const imports = [
        'import * as Introduction from "../partials/Introduction.mdx";',
        'import * as Disclaimer from "../partials/Disclaimer.mdx";',
      ];
      if (order === "disclaimer first") imports.reverse();
      const source = `${imports.join("\n")}
export const rootPrivate = true;
export { Introduction, Disclaimer };

<Introduction.default title="Passed title" components={{ Badge: OverrideBadge }} />
<Disclaimer.default />`;
      const introduction = `import * as Note from "./Note.mdx";
export const introPrivate = true;
export const identity = shared;
export const contents = toc;
export const action = track;
export const originalAuthor = author;
export const ownAuthor = (author = "Introduction author");
export { Note };

<Badge>{props.title} {originalAuthor} {ownAuthor}</Badge>
<Note.default />`;
      const disclaimer = `import * as Note from "./Note.mdx";
export const privateTypes = [typeof introPrivate, typeof rootPrivate];
export const contents = toc;
export { Note };

## Disclaimer

<Badge>{author}</Badge>
<Note.default />`;
      const note = `export const init = track(notice);
export const base = import.meta.url;
export const value = author;
export const contents = toc;

<Badge>{notice} {value}</Badge>
<Badge>{toc.title}</Badge>`;
      const sources = Object.freeze({
        [introductionUrl]: introduction,
        [disclaimerUrl]: disclaimer,
        [noteUrl]: note,
        "https://content.example/unused.mdx": 'import "unused";',
      });
      const scope = {
        author: "Alice",
        notice: "Read this",
        shared,
        track,
        OverrideBadge: CustomBadge,
      };
      const options: EvaluateOptions = {
        enableSourceComposition: true,
        sources,
        vfileDataIntoScope: "toc",
        mdxOptions: {
          baseUrl: rootUrl,
          remarkPlugins: [
            () => (_tree: unknown, file: VFile) => {
              const document = String(file);
              compiled(document);
              if (document === source) file.data.toc = toc;
            },
          ],
        },
      };
      const firstScope = { ...scope };
      const output = await MDXRemote({
        source,
        components: { Badge, h2: Heading },
        options: {
          ...options,
          scope: firstScope,
          enableModuleResolution: true,
          nativeModuleImportFallback: false,
        },
      });
      const html = renderToStaticMarkup(output);
      expect(html).toContain("<i>Passed title Alice Introduction author</i>");
      expect(html).toContain("<h3>Disclaimer</h3>");
      expect(html).toContain("<b>Alice</b>");
      expect(html.match(/<b>Read this Alice<\/b>/g)).toHaveLength(2);
      expect(html.match(/<b>Root contents<\/b>/g)).toHaveLength(2);
      expect(track).toHaveBeenCalledExactlyOnceWith("Read this");
      expect(compiled.mock.calls.flat()).toEqual(
        order === "introduction first"
          ? [source, introduction, note, disclaimer]
          : [source, disclaimer, note, introduction],
      );
      expect(firstScope.author).toBe("Alice");
      expect(firstScope).toHaveProperty("toc", toc);
      expect(sources[noteUrl]).toBe(note);

      // The same public evaluator exposes both prepared branches for identity checks.
      const { result } = await evaluated({
        source,
        options: { ...options, scope },
      });
      const left = result.mod.Introduction as Record<string, unknown>;
      const right = result.mod.Disclaimer as Record<string, unknown>;
      expect(left.Note).toBe(right.Note);
      expect(left.Note).toMatchObject({ init: "Read this", base: noteUrl, value: "Alice" });
      expect((left.Note as Record<string, unknown>).contents).toBe(toc);
      expect(left.contents).toBe(toc);
      expect(right.contents).toBe(toc);
      expect(left.identity).toBe(shared);
      expect(left.action).toBe(track);
      expect(right.privateTypes).toEqual(["undefined", "undefined"]);
      expect(track).toHaveBeenCalledTimes(2);
    },
  );

  it("supplies independent shallow scope containers to each raw document", async () => {
    const identity = { value: 1 };
    const callback = () => 2;
    const scope = { label: "caller", identity, callback };
    const childScopes: Record<string, unknown>[] = [];

    const prepare = prepareRawMdxModules(
      { [introductionUrl]: "# Left", [disclaimerUrl]: "# Right" },
      {},
      { scope, mdxOptions: { baseUrl: rootUrl } },
      { Badge },
      async ({ options, components }) => {
        const child = options.scope ?? {};
        expect(child).toEqual(scope);
        expect(child.identity).toBe(identity);
        expect(child.callback).toBe(callback);
        expect(components?.Badge).toBe(Badge);
        child.label = "private assignment";
        childScopes.push(child);
        return { content: <div />, mod: {}, frontmatter: {}, scope: child };
      },
    );

    await prepare([introductionUrl, disclaimerUrl]);
    expect(childScopes).toHaveLength(2);
    expect(childScopes[0]).not.toBe(childScopes[1]);
    expect(childScopes[0]).not.toBe(scope);
    expect(scope.label).toBe("caller");
  });

  it("inherits selected root metadata while keeping frontmatter, base URL and other VFile data local", async () => {
    const scope = { author: "Alice", label: "caller" };
    const childDetails =
      "export const details = [frontmatter.title, author, label, rootPluginValue, typeof childPluginValue, typeof unselectedRootValue, import.meta.url];";
    const { result } = await evaluated({
      source: `---
title: Root
---

import { details as left } from "../partials/Introduction.mdx";
import { details as right } from "../partials/Disclaimer.mdx";
export const root = [frontmatter.title, label, rootPluginValue, typeof childPluginValue, import.meta.url];
export { left, right };
`,
      options: {
        scope,
        parseFrontmatter: true,
        vfileDataIntoScope: ["label", "rootPluginValue"],
        mdxOptions: {
          baseUrl: rootUrl,
          remarkPlugins: [
            () => (_tree: unknown, file: VFile) => {
              if (String(file).includes("export const root =")) {
                file.data.label = "root plugin";
                file.data.rootPluginValue = "document metadata";
                file.data.unselectedRootValue = "private root metadata";
              } else {
                file.data.label = "child plugin";
                file.data.rootPluginValue = "child override";
                file.data.childPluginValue = "partial metadata";
              }
            },
          ],
        },
        enableSourceComposition: true,
        sources: {
          [introductionUrl]: `---
title: Introduction
---

${childDetails}
`,
          [disclaimerUrl]: `---
title: Disclaimer
---

${childDetails}
`,
        },
      },
    });
    expect(result.frontmatter).toEqual({ title: "Root" });
    expect(result.scope).toBe(scope);
    expect(result.mod.root).toEqual([
      "Root",
      "root plugin",
      "document metadata",
      "undefined",
      rootUrl,
    ]);
    expect(result.mod.left).toEqual([
      "Introduction",
      "Alice",
      "root plugin",
      "document metadata",
      "undefined",
      "undefined",
      introductionUrl,
    ]);
    expect(result.mod.right).toEqual([
      "Disclaimer",
      "Alice",
      "root plugin",
      "document metadata",
      "undefined",
      "undefined",
      disclaimerUrl,
    ]);
    expect(scope).toEqual({
      author: "Alice",
      label: "root plugin",
      rootPluginValue: "document metadata",
    });
  });

  it.each([false, true])(
    "isolates root VFile values without caller scope with disableRuntimeCache=%s",
    async (disableRuntimeCache) => {
      const source =
        'import * as Note from "../partials/Note.mdx";\nexport { Note };\n\n<Note.default />';
      const sources = {
        [noteUrl]: "export const contents = toc;\n\n<Badge>{toc.title}</Badge>",
      };
      const firstToc = { title: "First contents" };
      const secondToc = { title: "Second contents" };

      const [first, second] = await Promise.all(
        [firstToc, secondToc].map((toc) =>
          evaluated({
            source,
            components: { Badge },
            options: {
              enableSourceComposition: true,
              sources,
              disableRuntimeCache,
              vfileDataIntoScope: "toc",
              mdxOptions: {
                baseUrl: rootUrl,
                remarkPlugins: [
                  () => (_tree: unknown, file: VFile) => {
                    file.data.toc = String(file) === source ? toc : { title: "Child contents" };
                  },
                ],
              },
            },
          }),
        ),
      );
      expect(first.result.scope).not.toBe(second.result.scope);
      expect(first.result.mod.Note).not.toBe(second.result.mod.Note);
      for (const [entry, toc] of [
        [second, secondToc],
        [first, firstToc],
        [second, secondToc],
      ] as const) {
        expect(entry.result.scope.toc).toBe(toc);
        expect((entry.result.mod.Note as Record<string, unknown>).contents).toBe(toc);
        expect(renderToStaticMarkup(<entry.Content />)).toBe(`<b>${toc.title}</b>`);
        expect(renderToStaticMarkup(entry.result.content)).toBe(`<b>${toc.title}</b>`);
      }
    },
  );

  it("retains circular dependency diagnostics when scope and mappings are supplied", async () => {
    const result = await evaluate({
      source: 'import "../partials/Note.mdx";',
      options: {
        enableSourceComposition: true,
        sources: { [noteUrl]: 'import "../articles/article.mdx";' },
        scope: { author: "Alice" },
        mdxOptions: { baseUrl: rootUrl },
      },
      components: { Badge },
    });
    expect(result.error?.message).toContain(
      `Circular MDX dependency: ${rootUrl} -> ${noteUrl} -> ${rootUrl}`,
    );
    expect(result.mod).toEqual({});
  });
});

describe("registering evaluated and precompiled modules", () => {
  it("registers complete evaluated namespaces without replacing their bound components", async () => {
    const modules: Record<string, Modules[string]> = {};
    const note = await evaluated({
      source: "export const title = notice;\n\n<Badge>{notice}</Badge>",
      options: {
        enableModuleResolution: true,
        modules,
        scope: { notice: "Note scope" },
        mdxOptions: { baseUrl: noteUrl },
      },
      components: { Badge: Button },
    });
    modules[noteUrl] = note.result.mod;

    for (const [baseUrl, author, badge] of [
      [introductionUrl, "Introduction scope", Badge],
      [disclaimerUrl, "Disclaimer scope", CustomBadge],
    ] as const) {
      const { result } = await evaluated({
        source: `import Note, { title } from "./Note.mdx";
export { Note, title };
export const part = author;

<Badge>{author}</Badge>
<Note />`,
        options: {
          enableModuleResolution: true,
          modules,
          scope: { author },
          mdxOptions: { baseUrl },
        },
        components: { Badge: badge },
      });
      modules[baseUrl] = result.mod;
      expect(result.mod.Note).toBe(note.Content);
      expect(result.mod.part).toBe(author);
      expect(result.mod.title).toBe("Note scope");
    }

    const { result } = await evaluated({
      source: `import * as Introduction from "../partials/Introduction.mdx";
import * as Disclaimer from "../partials/Disclaimer.mdx";
export { Introduction, Disclaimer };

<Badge>{author}</Badge>
<Introduction.default />
<Disclaimer.default />`,
      options: {
        enableModuleResolution: true,
        modules,
        scope: { author: "Root scope" },
        mdxOptions: { baseUrl: rootUrl },
      },
      components: { Badge: Heading },
    });
    expect(result.mod.Introduction).toBe(modules[introductionUrl]);
    expect(result.mod.Disclaimer).toBe(modules[disclaimerUrl]);
    const html = renderToStaticMarkup(result.content);
    expect(html).toContain("<h3>Root scope</h3>");
    expect(html).toContain("<b>Introduction scope</b>");
    expect(html).toContain("<i>Disclaimer scope</i>");
    expect(html.match(/<button>Note scope<\/button>/g)).toHaveLength(2);
  });

  it("uses a precompiled namespace and its original provider as supplied", async () => {
    const namespace = await evaluateMdx(
      "export const authorType = typeof author;\n\n<Badge>{props.label}</Badge>",
      { ...runtime, useMDXComponents: () => ({ Badge: Button }) },
    );
    const compiled = vi.fn<(source: string) => void>();
    const source = `import * as Precompiled from "precompiled";
export { Precompiled };

<Badge>{author}</Badge>
<Precompiled.default label="Original provider" />
<Precompiled.default label="Explicit prop" components={{ Badge: Alternate }} />`;
    const { result } = await evaluated({
      source,
      options: {
        enableModuleResolution: true,
        modules: { precompiled: namespace },
        scope: { author: "Root", Alternate: CustomBadge },
        mdxOptions: {
          remarkPlugins: [
            () => (_tree: unknown, file: VFile) => {
              compiled(String(file));
            },
          ],
        },
      },
      components: { Badge },
    });
    expect(compiled).toHaveBeenCalledExactlyOnceWith(source);
    expect(result.mod.Precompiled).toBe(namespace);
    expect(namespace.authorType).toBe("undefined");
    expect(renderToStaticMarkup(result.content)).toMatch(
      /^<b>Root<\/b>\s*<button>Original provider<\/button>\s*<i>Explicit prop<\/i>$/,
    );
  });
});

describe("scope collisions and cache isolation", () => {
  it.each(["standard", "raw", "raw with injected scope"])(
    "preserves JavaScript binding errors and standard aliasing (%s)",
    async (mode) => {
      function props(source: string): Parameters<typeof evaluate>[0] {
        const scope = { basename: "Article format" };
        if (mode === "standard") {
          return { source, options: { scope, mdxOptions: { baseUrl: rootUrl } } };
        }

        const injectScope = mode === "raw with injected scope";

        return {
          source: 'import Child from "../partials/Note.mdx";\n\n<Child />',
          options: {
            scope: injectScope ? undefined : scope,
            enableSourceComposition: true,
            sources: { [noteUrl]: source },
            vfileDataIntoScope: injectScope ? "basename" : undefined,
            mdxOptions: {
              baseUrl: rootUrl,
              remarkPlugins: injectScope
                ? [
                    () => (_tree: unknown, file: VFile) => {
                      file.data.basename = scope.basename;
                    },
                  ]
                : undefined,
            },
          },
        };
      }

      for (const body of [
        'import { basename } from "node:path";\n\n# Title',
        'export const basename = "Local";\n\n# Title',
      ]) {
        const result = await evaluate(props(body));
        expect(result.error).toBeInstanceOf(SyntaxError);
        expect(result.error?.message).toMatch(
          /Identifier 'basename' has already been declared/,
        );
        expect(result.mod).toEqual({});
      }

      const { result } = await evaluated(
        props(
          'import { basename as getNameForComposition } from "node:path";\n\n{basename}: {getNameForComposition("/a/file.txt")}',
        ),
      );
      expect(renderToStaticMarkup(result.content)).toContain("Article format: file.txt");
    },
  );

  it("reports the compiler-generated provider binding collision through the existing error result", async () => {
    const result = await evaluate({
      source: "# Title",
      options: { scope: { _provideComponents: "caller binding" } },
    });
    expect(result.error).toBeInstanceOf(SyntaxError);
    expect(result.error?.message).toMatch(
      /Identifier '_provideComponents' has already been declared/,
    );
    expect(result.mod).toEqual({});
  });

  it.each([false, true])(
    "isolates concurrent evaluations with disableRuntimeCache=%s",
    async (disableRuntimeCache) => {
      const source = "<Badge>{label}</Badge>";
      const rootSource =
        'import * as Partial from "../partials/Note.mdx";\nexport { Partial };\n\n<Partial.default />';
      for (const raw of [false, true]) {
        const sources = raw ? { [noteUrl]: source } : undefined;
        const evaluations = await Promise.all(
          (
            [
              [Badge, "first"],
              [CustomBadge, "second"],
            ] as const
          ).map(([badge, label]) =>
            evaluated({
              source: raw ? rootSource : source,
              options: {
                scope: { label },
                enableSourceComposition: raw,
                sources,
                disableRuntimeCache,
                mdxOptions: { baseUrl: rootUrl },
              },
              components: { Badge: badge },
            }),
          ),
        );
        const [first, second] = evaluations;
        expect(first.Content).not.toBe(second.Content);
        if (raw) expect(first.result.mod.Partial).not.toBe(second.result.mod.Partial);
        for (const [entry, expected] of [
          [second, "<i>second</i>"],
          [first, "<b>first</b>"],
          [first, "<b>first</b>"],
          [second, "<i>second</i>"],
        ] as const) {
          expect(renderToStaticMarkup(<entry.Content />)).toBe(expected);
          expect(renderToStaticMarkup(entry.result.content)).toBe(expected);
        }
      }
    },
  );
});
