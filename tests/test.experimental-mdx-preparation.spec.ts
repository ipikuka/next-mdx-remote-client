/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { VFile } from "vfile";

import { evaluateWithMdxModules } from "../src/experimental/rsc/prepare-modules.js";

const rootUrl = new URL("https://content.example/docs/root");

it("prepares a reachable graph once and reuses the same namespace in both branches", async () => {
  const compiled = vi.fn<(source: string) => void>();
  const executed = vi.fn<(name: string) => void>();
  const rootSource = `
import * as left from "./left";
import * as right from "./nested/right";
import * as external from "./preloaded";
export { left, right, external };
export const run = executed("root");
`;
  const left = `
import * as shared from "./shared";
export { shared };
export const run = executed("left");
`;
  const right = `
import * as shared from "../shared";
export { shared };
export const run = executed("right");
`;
  const shared = 'export const run = executed("shared");';
  const external = { value: 42 };
  const lookupExternal = vi.fn(function (this: object) {
    expect(this).toBe(preloaded);
    return external;
  });
  const lookupUnused = vi.fn(() => {
    throw new Error("unused module must not be read");
  });
  const preloaded = Object.create(null) as Record<string, object>;
  Object.defineProperty(preloaded, "https://content.example/docs/preloaded", {
    get: lookupExternal,
  });
  Object.defineProperty(preloaded, "then", { get: lookupUnused });

  const result = await evaluateWithMdxModules(
    {
      source: rootSource,
      options: {
        modules: preloaded,
        scope: { executed },
        mdxOptions: {
          remarkPlugins: [
            () => (_tree: unknown, file: VFile) => {
              compiled(String(file));
            },
          ],
        },
      },
    },
    rootUrl,
    {
      "https://content.example/docs/left": { source: left, options: { scope: { executed } } },
      "https://content.example/docs/nested/right": {
        source: right,
        options: { scope: { executed } },
      },
      "https://content.example/docs/shared": {
        source: shared,
        options: { scope: { executed } },
      },
      "https://content.example/docs/preloaded": "import './would-fail';",
      "https://content.example/docs/unused": "import './would-fail';",
    },
  );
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
  expect(Object.hasOwn(preloaded, "https://content.example/docs/shared")).toBe(false);
});

it("uses document-local data and preserves the imported default, props, components and layout", async () => {
  const childUrl = "https://content.example/docs/nested/child";
  const childScope = { label: "Child scope" };
  const result = await evaluateWithMdxModules(
    {
      source: `---
title: Root frontmatter
---

import Child, { details } from "./nested/child";
export { Child, details };

## {frontmatter.title} {label}

<Child title="Passed prop" components={childComponents} />`,
      options: {
        parseFrontmatter: true,
        scope: {
          label: "Root scope",
          childComponents: {
            h1: ({ children }: { children?: ReactNode }) => createElement("h3", null, children),
          },
        },
      },
    },
    rootUrl,
    {
      [childUrl]: {
        source: `---
title: Child frontmatter
---

export const details = { title: frontmatter.title, label, base: import.meta.url };
export default function Layout({ children }) { return <aside>{children}</aside>; }

# {frontmatter.title} {label} {props.title}`,
        options: { scope: childScope },
      },
    },
  );
  if (result.error) throw result.error;
  expect(result.frontmatter).toEqual({ title: "Root frontmatter" });
  expect(result.scope.label).toBe("Root scope");
  expect(result.mod.details).toEqual({
    title: "Child frontmatter",
    label: "Child scope",
    base: childUrl,
  });
  expect(result.mod.default).toBe(result.content.type);
  const html = renderToStaticMarkup(result.content);
  expect(html).toContain("<h2>Root frontmatter Root scope</h2>");
  expect(html).toContain("<aside><h3>Child frontmatter Child scope Passed prop</h3></aside>");
});

it("reports a circular dependency back to the root, even when the root is absent from the source map", async () => {
  const childUrl = "https://content.example/docs/child";
  const result = await evaluateWithMdxModules({ source: 'import "./child";' }, rootUrl, {
    [childUrl]: 'import "./root";',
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
  };
  const sources = {
    "https://content.example/docs/shared": "export const value = {};",
    "https://content.example/docs/dynamic": 'import "./would-fail";',
  };
  const [first, second] = await Promise.all([
    evaluateWithMdxModules(root, rootUrl, sources),
    evaluateWithMdxModules(root, rootUrl, sources),
  ]);
  if (first.error) throw first.error;
  if (second.error) throw second.error;
  expect(first.mod.shared).not.toBe(second.mod.shared);
  const load = first.mod.load as () => Promise<unknown>;
  await expect(load()).rejects.toThrow(
    'No preloaded module for "https://content.example/docs/dynamic"',
  );
});
