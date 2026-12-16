/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, expectTypeOf, it, vi } from "vitest";
import type { VFile } from "vfile";

import type { Modules as CsrModules } from "../src/csr/index.js";
import { evaluate, MDXRemote, type Modules, type Sources } from "../src/rsc/index.js";

const rootUrl = new URL("https://content.example/docs/root");

it("prepares a reachable graph once and reuses the same namespace in both branches", async () => {
  const compiled = vi.fn<(source: string) => void>();
  const executed = vi.fn<(name: string) => void>();
  const rootSource = `
import * as left from "./left";
import * as right from "./nested/right";
import * as external from "./preloaded";
import { executed } from "tracker";
export { left, right, external };
export const run = executed("root");
`;
  const left = `
import * as shared from "./shared";
import { executed } from "tracker";
export { shared };
export const run = executed("left");
`;
  const right = `
import * as shared from "../shared";
import { executed } from "tracker";
export { shared };
export const run = executed("right");
`;
  const shared = 'import { executed } from "tracker";\nexport const run = executed("shared");';
  const external = { value: 42 };
  const lookupExternal = vi.fn(function (this: object) {
    expect(this).toBe(modules);
    return external;
  });
  const lookupUnused = vi.fn(() => {
    throw new Error("unused module must not be read");
  });
  const sharedUrl = "https://content.example/docs/shared";
  const modules = { tracker: { executed } } satisfies Modules;
  const sources = {
    "https://content.example/docs/left": left,
    "https://content.example/docs/nested/right": right,
    [sharedUrl]: shared,
    "https://content.example/docs/unused": "import './would-fail';",
  } satisfies Sources;
  Object.defineProperty(modules, "https://content.example/docs/preloaded", {
    get: lookupExternal,
  });
  Object.defineProperty(modules, "then", { get: lookupUnused });
  Object.freeze(modules);
  Object.freeze(sources);

  const result = await evaluate({
    source: rootSource,
    options: {
      enableModuleResolution: true,
      enableSourceComposition: true,
      modules,
      sources,
      mdxOptions: {
        baseUrl: rootUrl,
        remarkPlugins: [
          () => (_tree: unknown, file: VFile) => {
            compiled(String(file));
          },
        ],
      },
    },
  });
  if (result.error) throw result.error;
  expect(compiled.mock.calls.flat()).toEqual([rootSource, left, shared, right]);
  expect(executed.mock.calls.flat()).toEqual(["shared", "left", "right", "root"]);
  expect(result.mod.external).toBe(external);
  const leftNamespace = (result.mod.left as { shared: object }).shared;
  const rightNamespace = (result.mod.right as { shared: object }).shared;
  expect(leftNamespace).toBe(rightNamespace);
  expect(leftNamespace).toHaveProperty("default", expect.any(Function));
  expect(lookupExternal).toHaveBeenCalledOnce();
  expect(lookupUnused).not.toHaveBeenCalled();
  expect(sources[sharedUrl]).toBe(shared);
  expectTypeOf(modules).toMatchTypeOf<CsrModules>();
  expectTypeOf(sources).not.toMatchTypeOf<CsrModules>();
});

it("uses document-local data and preserves the imported default, props, components and layout", async () => {
  const childUrl = "https://content.example/docs/nested/child";
  const result = await evaluate({
    source: `---
title: Root frontmatter
---

import Child, { details } from "./nested/child";
export { Child, details };

## {frontmatter.title} {label}

<Child title="Passed prop" components={childComponents} />`,
    options: {
      parseFrontmatter: true,
      mdxOptions: { baseUrl: rootUrl },
      scope: {
        label: "Root scope",
        childComponents: {
          h1: ({ children }: { children?: ReactNode }) => createElement("h3", null, children),
        },
      },
      enableSourceComposition: true,
      sources: {
        [childUrl]: `---
title: Child frontmatter
---

export const details = { title: frontmatter.title, label: typeof label, base: import.meta.url };
export default function Layout({ children }) { return <aside>{children}</aside>; }

# {frontmatter.title} {props.title}`,
      },
    },
  });
  if (result.error) throw result.error;
  expect(result.frontmatter).toEqual({ title: "Root frontmatter" });
  expect(result.scope.label).toBe("Root scope");
  expect(result.mod.details).toEqual({
    title: "Child frontmatter",
    label: "string",
    base: childUrl,
  });
  expect(result.mod.default).toBe(result.content.type);
  const html = renderToStaticMarkup(result.content);
  expect(html).toContain("<h2>Root frontmatter Root scope</h2>");
  expect(html).toContain("<aside><h3>Child frontmatter Passed prop</h3></aside>");
});

it("reports a circular dependency back to the root, even when the root is absent from the source map", async () => {
  const childUrl = "https://content.example/docs/child";
  const result = await evaluate({
    source: 'import "./child";',
    options: {
      enableSourceComposition: true,
      sources: { [childUrl]: 'import "./root";' },
      mdxOptions: { baseUrl: rootUrl },
    },
  });
  expect(result.error?.message).toContain(
    `Circular MDX dependency: ${rootUrl.href} -> ${childUrl} -> ${rootUrl.href}`,
  );
  expect(result.mod).toEqual({});
});

it("prepares new module objects per call and does not prepare dynamic-only sources", async () => {
  const root = {
    source: `import * as shared from "./shared";
export { shared };
export const load = () => import("./dynamic");`,
    options: {
      mdxOptions: { baseUrl: rootUrl },
      enableSourceComposition: true,
      sources: {
        "https://content.example/docs/shared": "export const value = {};",
        "https://content.example/docs/dynamic": 'import "./would-fail";',
      },
    },
  };
  const [first, second] = await Promise.all([evaluate(root), evaluate(root)]);
  if (first.error) throw first.error;
  if (second.error) throw second.error;
  expect(first.mod.shared).not.toBe(second.mod.shared);
  const load = first.mod.load as () => Promise<unknown>;
  await expect(load()).rejects.toThrow(
    'Module "https://content.example/docs/dynamic" is not registered',
  );
});

it("requires a root base URL only when a raw source is reached statically", async () => {
  const rawUrl = "https://content.example/docs/child";
  const namespace = { default: "Literal default value" };
  const modules = { pkg: namespace };
  const sources = { [rawUrl]: "# Child", "unused-alias": "Unreached raw source" };
  const loaded = await evaluate({
    source:
      'import * as pkg from "pkg";\nexport { pkg };\nexport const load = () => import("pkg");',
    options: {
      enableSourceComposition: true,
      enableModuleResolution: true,
      sources,
      modules: new Proxy(modules, {
        ownKeys() {
          throw new Error("registry entries must not be enumerated");
        },
      }),
    },
  });
  expect(loaded.error).toBeUndefined();
  expect(loaded.mod.pkg).toBe(namespace);
  await expect((loaded.mod.load as () => Promise<unknown>)()).resolves.toBe(namespace);

  const result = await evaluate({
    source: `import ${JSON.stringify(rawUrl)};`,
    options: { enableSourceComposition: true, sources },
  });
  expect(result.error?.message).toContain(
    "A valid mdxOptions.baseUrl is required to prepare MDX source",
  );
});

it.each(["https://CONTENT.example/docs/child"])(
  "rejects a reached noncanonical absolute source URL %s",
  async (key) => {
    const result = await evaluate({
      source: `import ${JSON.stringify(key)};`,
      options: {
        enableSourceComposition: true,
        sources: { [key]: "# Child" },
        mdxOptions: { baseUrl: rootUrl },
      },
    });
    expect(result.error?.message).toContain(
      `Expected a canonical URL for MDX source key ${JSON.stringify(key)}`,
    );
  },
);

it("renders raw source modules through the existing MDXRemote entry point", async () => {
  const content = await MDXRemote({
    source: 'import Child from "./child";\n\n<Child />',
    options: {
      enableSourceComposition: true,
      sources: { "https://content.example/docs/child": "# Imported child" },
      mdxOptions: { baseUrl: rootUrl },
    },
  });
  expect(renderToStaticMarkup(content)).toBe("<h1>Imported child</h1>");
});
