/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { act, render, renderHook, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, expectTypeOf, it, vi } from "vitest";

import {
  hydrate,
  hydrateLazy,
  MDXClient,
  MDXClientLazy,
  type MDXContent,
  type ModuleNamespace,
  type Modules,
} from "../src/csr/index.js";
import { serialize, type SerializeOptions } from "../src/csr/serialize.js";
import { evaluate, MDXRemote } from "../src/rsc/index.js";

async function compile(source: string, options: SerializeOptions = {}) {
  const result = await serialize({
    source,
    options: { ...options, enableModuleResolution: true },
  });
  if ("error" in result) throw result.error;
  return result;
}

it("opts in with an empty RSC registry and keeps standard module results when omitted or undefined", async () => {
  const source = "export const value = 7;\n\n# Heading";
  const [off, explicitOff, on] = await Promise.all([
    evaluate({ source }),
    evaluate({ source, options: { modules: undefined } }),
    evaluate({ source, options: { modules: {}, disableImports: true } }),
  ]);

  expect(off.mod).toEqual({ value: 7 });
  expect(explicitOff.mod).toEqual(off.mod);
  expect(on.mod.default).toBe(on.content.type);
  expectTypeOf(on.mod.default).toEqualTypeOf<MDXContent | undefined>();
  expect(renderToStaticMarkup(on.content)).toBe(renderToStaticMarkup(off.content));

  const sourceWithImport = 'import "node:path";';
  const failed = await evaluate({ source: sourceWithImport, options: { modules: {} } });
  expect(failed.error?.message).toContain('No preloaded module for "node:path"');
  await expect(
    MDXRemote({ source: sourceWithImport, options: { modules: {} } }),
  ).rejects.toThrow("No preloaded module");
  const handled = await MDXRemote({
    source: sourceWithImport,
    options: { modules: {} },
    onError: ({ error }) => <span>{error.message}</span>,
  });
  expect(renderToStaticMarkup(handled)).toContain("No preloaded module");
});

it("installs one resolver per run without enumerating namespaces or changing identity", async () => {
  const namespace = { value: "Alpha" };
  const options = {
    modules: new Proxy(
      { pkg: namespace },
      {
        ownKeys: () => {
          throw new Error("Enumeration");
        },
      },
    ),
  };
  const serialized = await compile(`import * as one from "pkg";
import * as two from "pkg";
export { one, two };

{one.value}`);
  const result = hydrate({ ...serialized, ...options });
  expect(result.error).toBeUndefined();
  expect(result.mod.one).toBe(namespace);
  expect(result.mod.two).toBe(namespace);
  expect(result.mod.default).toBe(result.content.type);
  expect(renderToStaticMarkup(result.content)).toContain("Alpha");

  const rsc = await MDXRemote({
    source: 'import { value } from "pkg";\n\n{value}',
    options,
  });
  expect(renderToStaticMarkup(rsc)).toContain("Alpha");
});

it("keeps serialize and runtime opt-in independent", async () => {
  const source = "export const value = 7;\n\n# Heading";
  const compiled = await compile(source);
  expect(compiled).toEqual(await serialize({ source }));
  expect(Object.keys(compiled).sort()).toEqual(["compiledSource", "frontmatter", "scope"]);
  expect(hydrate(compiled).mod).toEqual({ value: 7 });
  expect(hydrate({ ...compiled, modules: undefined }).mod).toEqual({ value: 7 });
  expect(hydrate({ ...compiled, modules: {} }).mod.default).toBeTypeOf("function");
});

it("reports missing static and dynamic imports at execution even with no registry provided", async () => {
  const staticImport = await compile('import "missing";');
  expect(hydrate(staticImport).error?.message).toContain("No module registry supplied");
  expect(hydrate({ ...staticImport, modules: {} }).error?.message).toContain(
    'No preloaded module for "missing"',
  );

  const dynamic = await compile('export const load = () => import("missing");');
  const noRegistry = hydrate(dynamic);
  const emptyRegistry = hydrate({ ...dynamic, modules: {} });
  expect(noRegistry.error).toBeUndefined();
  expect(emptyRegistry.error).toBeUndefined();
  await expect((noRegistry.mod.load as () => Promise<unknown>)()).rejects.toThrow(
    "No module registry supplied",
  );
  await expect((emptyRegistry.mod.load as () => Promise<unknown>)()).rejects.toThrow(
    'No preloaded module for "missing"',
  );
});

it("validates registry and namespace values without executing loaders", async () => {
  const serialized = await compile('import "pkg";');
  const loader = vi.fn(() => ({}));
  for (const invalid of [null, 42, loader, Promise.resolve({}), []]) {
    expect(
      hydrate({ ...serialized, modules: invalid as unknown as Modules }).error?.message,
    ).toContain("Expected a registry");
    expect(
      hydrate({ ...serialized, modules: { pkg: invalid as ModuleNamespace } }).error?.message,
    ).toContain('Expected a preloaded namespace for "pkg"');
  }
  expect(loader).not.toHaveBeenCalled();
  const rsc = await evaluate({
    source: 'import "pkg";',
    options: { modules: null as unknown as Modules },
  });
  expect(rsc.error?.message).toContain("Expected a registry");
});

it("resolves deferred imports against the captured registry and normalizes relative keys", async () => {
  const source = "export const load = key => import(key);";
  const serialized = await compile(source, {
    mdxOptions: { baseUrl: "https://example.test/docs/page.mdx" },
  });
  const left = { value: "left" };
  const right = { value: "right" };
  const key = "https://example.test/docs/entry";
  const one = hydrate({ ...serialized, modules: { [key]: left } });
  const two = hydrate({ ...serialized, modules: { [key]: right } });
  const load = (result: typeof one) =>
    result.mod.load as (specifier: unknown) => Promise<unknown>;
  const deferred = { toString: () => "./entry" };
  expect(await Promise.all([load(one)(deferred), load(two)(deferred)])).toEqual([left, right]);
  await expect(load(one)(Symbol("key"))).rejects.toBeInstanceOf(TypeError);

  const relative = hydrate({ ...(await compile(source)), modules: {} });
  expect(relative.error).toBeUndefined();
  await expect(load(relative)("../entry")).rejects.toThrow(
    "A valid mdxOptions.baseUrl is required",
  );
});

it("preserves diagnostic and scope behavior on the MRF compiler path", async () => {
  const broken = await serialize({
    source: 'import "./missing.mjs";',
    options: { enableModuleResolution: true },
  });
  expect("error" in broken && broken.error.message).toMatch(/baseUrl.*missing/);

  const source = "export const answer = label;\n\nHi {label}";
  const plugins = {
    remarkPlugins: [
      () => (_tree: unknown, file: import("vfile").VFile) => {
        file.data.label = "from plugin";
      },
    ],
  };
  const serialized = await compile(source, { mdxOptions: plugins, vfileDataIntoScope: true });
  expect(serialized.scope).toEqual({ label: "from plugin" });

  const evaluated = await evaluate({
    source,
    options: {
      modules: {},
      mdxOptions: plugins,
      vfileDataIntoScope: true,
      debug: { compiledSource: true },
    },
  });
  expect(evaluated.mod.answer).toBe("from plugin");
  const nativeScope = { runMdxOptions: "reserved" };
  expect(hydrate({ ...serialized, scope: nativeScope, modules: {} }).error?.message).toContain(
    "Scope conflicts",
  );
  const neverRead = new Proxy(
    {},
    {
      getOwnPropertyDescriptor: () => {
        throw new Error("Registry read");
      },
    },
  );
  const invalidScope = await evaluate({
    source: 'import "pkg";',
    options: { modules: neverRead, scope: nativeScope },
  });
  expect(invalidScope.error?.message).toContain("Scope conflicts");
});

it("renders eager and lazy CSR modules and reexecutes when the registry identity changes", async () => {
  const compiled = await compile('import { name } from "pkg";\nexport { name };\n\nHi {name}');
  const alpha: Modules = { pkg: { name: "first" } };
  const beta: Modules = { pkg: { name: "second" } };

  vi.useFakeTimers();
  try {
    const mounted = render(
      <>
        <MDXClient {...compiled} modules={alpha} />
        <MDXClientLazy {...compiled} modules={alpha} />
      </>,
    );
    expect(screen.getAllByText("Hi first")).toHaveLength(1);
    act(() => vi.runAllTimers());
    expect(screen.getAllByText("Hi first")).toHaveLength(2);
    mounted.rerender(
      <>
        <MDXClient {...compiled} modules={beta} />
        <MDXClientLazy {...compiled} modules={beta} />
      </>,
    );
    expect(screen.getAllByText("Hi second")).toHaveLength(2);

    const hook = renderHook(() => hydrateLazy({ ...compiled, modules: beta }));
    expect(hook.result.current.mod.default).toBeUndefined();
    act(() => vi.runAllTimers());
    expect(hook.result.current.mod.default).toBeTypeOf("function");
    expect(hook.result.current.mod.name).toBe("second");
  } finally {
    vi.useRealTimers();
  }
});
