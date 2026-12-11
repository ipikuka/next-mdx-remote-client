/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { createRequire } from "node:module";
import { act, render, renderHook, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import { expect, expectTypeOf, it, vi } from "vitest";
import type { VFile } from "vfile";

import * as heading from "./context/experimental-namespace.js";
import {
  hydrate,
  hydrateLazy,
  MDXClient,
  MDXClientLazy,
} from "../src/experimental/csr/index.js";
import type { Modules, ModuleNamespace } from "../src/experimental/csr/index.js";
import { serialize } from "../src/experimental/csr/serialize.js";
import * as moduleRegistry from "../src/experimental/lib/module-registry.js";
import { evaluate, MDXRemote } from "../src/experimental/rsc/index.js";
import type { MDXContent, Modules as RSCModules } from "../src/experimental/rsc/index.js";

async function serializeSource(source: string, baseUrl?: URL | string) {
  const result = await serialize({ source, options: { mdxOptions: { baseUrl } } });
  if ("error" in result) throw result.error;
  return result;
}

const headingSource =
  'import Heading, { label } from "@app/heading";\nimport * as original from "@app/heading";\nexport { original, label };\n\n<Heading />';

it("accepts actual namespace imports and interface-typed namespaces on CSR and RSC", async () => {
  interface HeadingExports {
    default: typeof heading.default;
    label: string;
  }
  const typedHeading: HeadingExports = heading;
  const modules = { "@app/heading": typedHeading } satisfies Modules;
  const rscModules: RSCModules = modules;
  const artifact = await serializeSource(headingSource);
  expect(Object.keys(artifact).sort()).toEqual(["compiledSource", "frontmatter", "scope"]);
  const csr = hydrate({ ...artifact, modules });
  const rsc = await evaluate({ source: headingSource, options: { modules: rscModules } });
  expect(csr.error).toBeUndefined();
  expect(rsc.error).toBeUndefined();
  expect(csr.mod.original).toBe(heading);
  expect(rsc.mod.original).toBe(heading);
  expect(csr.mod.label).toBe(heading.label);
  expect(rsc.mod.label).toBe(heading.label);
  expect(renderToStaticMarkup(csr.content)).toBe("Preloaded heading");
  const remote = await MDXRemote({ source: headingSource, options: { modules } });
  expect(renderToStaticMarkup(remote)).toBe("Preloaded heading");
});

it("renders the same imported component through both client entry points", async () => {
  const artifact = await serializeSource(headingSource);
  const modules = { "@app/heading": heading };
  const eager = render(<MDXClient {...artifact} modules={modules} />);
  const lazy = render(<MDXClientLazy {...artifact} modules={modules} />);
  expect(eager.container).toHaveTextContent("Preloaded heading");
  expect(await within(lazy.container).findByText("Preloaded heading")).toBeInTheDocument();
});

it("hydrates lazy SSR markup with a static registry import", async () => {
  const compiled = await serializeSource(headingSource);
  const view = <MDXClientLazy {...compiled} modules={{ "@app/heading": heading }} />;
  const container = document.createElement("div");
  vi.stubGlobal("window", undefined);
  try {
    container.innerHTML = renderToString(view);
  } finally {
    vi.unstubAllGlobals();
  }
  expect(container).toHaveTextContent("Preloaded heading");

  const requestIdle = vi.fn<(callback: () => void) => number>(() => 1);
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  try {
    const onRecoverableError = vi.fn();
    render(view, { container, hydrate: true, onRecoverableError });
    const [[idle]] = requestIdle.mock.calls;
    act(() => idle());
    expect(container).toHaveTextContent("Preloaded heading");
    expect(onRecoverableError).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses canonical URL keys without alternate raw root or relative lookups", async () => {
  const baseUrl = new URL("https://example.test/docs/page.mdx");
  const source =
    'import * as local from "./heading";\nimport * as root from "/heading";\nimport * as cdn from "//cdn.example.test/heading";\nexport { local, root, cdn };';
  const artifact = await serializeSource(source, baseUrl);
  const modules = {
    "https://example.test/docs/heading": heading,
    "https://example.test/heading": jsxRuntime,
    "https://cdn.example.test/heading": heading,
  };
  const result = hydrate({ ...artifact, modules });
  expect(result.error).toBeUndefined();
  expect(result.mod).toEqual({
    local: heading,
    root: jsxRuntime,
    cdn: heading,
    default: result.content.type,
  });
  const wrongRoot = hydrate({
    ...artifact,
    modules: { "https://example.test/docs/heading": heading, "/heading": jsxRuntime },
  });
  expect(wrongRoot.error?.message).toContain(
    'No preloaded module for "https://example.test/heading"',
  );
});

it.each(["constructor", "toString", "__proto__"])(
  "resolves only the own key %s",
  async (key) => {
    const artifact = await serializeSource(
      `import * as namespace from ${JSON.stringify(key)};\nexport { namespace };`,
    );
    const inherited = Object.create({ [key]: heading }) as Modules;
    expect(hydrate({ ...artifact, modules: inherited }).error?.message).toContain(
      "No preloaded module",
    );
    expect(hydrate({ ...artifact, modules: { [key]: heading } }).mod.namespace).toBe(heading);
  },
);

it("preserves a static namespace reference without reading then or enumerating exports", async () => {
  const artifact = await serializeSource('import * as ns from "virtual";\nexport { ns };');
  const namespace: ModuleNamespace = new Proxy(heading, {
    get(_target, key) {
      throw new Error(`Unexpected export access: ${String(key)}`);
    },
    ownKeys() {
      throw new Error("Unexpected namespace enumeration");
    },
  });
  const result = hydrate({ ...artifact, modules: { virtual: namespace } });
  expect(result.error).toBeUndefined();
  expect(result.mod.ns === namespace).toBe(true);
});

it("reports missing registries and keeps modules optional for imports-free documents", async () => {
  const artifact = await serializeSource('import "missing";');
  for (const modules of [undefined, {}]) {
    const result = hydrate({ ...artifact, modules });
    if (!result.error) throw new Error("Expected an unresolved module error");
    expectTypeOf(result.mod.default).toEqualTypeOf<undefined>();
    expect(result.error?.message).toContain('No preloaded module for "missing"');
    expect(result.mod).toEqual({});
    expect(renderToStaticMarkup(result.content)).toBe('<div class="mdx-empty"></div>');
  }
  const plain = await serializeSource("# Plain");
  expect(renderToStaticMarkup(hydrate(plain).content)).toBe("<h1>Plain</h1>");
  const removed = await evaluate({
    source: 'import "missing";\n\n# Plain',
    options: { disableImports: true },
  });
  expect(removed.error).toBeUndefined();
});

it("imports the actual compiled RSC default with its layout and the caller's props and components", async () => {
  const local = await evaluate({
    source: `export const label = "Named export";
export default function Layout({ children }) { return <aside>{children}</aside>; }

# {props.title ?? "Original"}`,
    components: { h1: ({ children }) => <h2>{children}</h2> },
  });
  if (local.error) throw local.error;
  expectTypeOf(local.mod.default).toEqualTypeOf<MDXContent>();
  expect(local.mod.default).toBeTypeOf("function");
  expect(local.mod.default).toBe(local.content.type);
  expect(renderToStaticMarkup(local.content)).toBe("<aside><h2>Original</h2></aside>");

  const imported = await evaluate({
    source: `import Local, { label } from "local";

{label}

<Local title="Imported" components={localComponents} />`,
    options: {
      modules: { local: local.mod },
      scope: {
        localComponents: {
          h1: ({ children }: { children?: ReactNode }) => <h3>{children}</h3>,
        },
      },
    },
  });
  expect(imported.error).toBeUndefined();
  const html = renderToStaticMarkup(imported.content);
  expect(html).toContain("Named export");
  expect(html).toContain("<aside><h3>Imported</h3></aside>");
});

it("exposes the compiled default from eager and ready lazy hydration", async () => {
  const artifact = await serializeSource("export const answer = 42;\n\n# Hydrated");
  const hydrated = hydrate(artifact);
  if (hydrated.error) throw hydrated.error;
  expectTypeOf(hydrated.mod.default).toEqualTypeOf<MDXContent>();
  expect(hydrated.mod.default).toBe(hydrated.content.type);

  const requestIdle = vi.fn<(callback: IdleRequestCallback) => number>(() => 1);
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  try {
    const { result, unmount } = renderHook(() => hydrateLazy(artifact));
    expectTypeOf(result.current.mod.default).toEqualTypeOf<MDXContent | undefined>();
    expect(result.current.mod).toEqual({});
    const [[idle]] = requestIdle.mock.calls;
    act(() => idle({ didTimeout: false, timeRemaining: () => 10 }));
    const wrapper = result.current.content as ReactElement<{ children: ReactElement }>;
    expect(result.current.mod.default).toBe(wrapper.props.children.type);
    expect(result.current.mod.answer).toBe(42);
    expect(renderToStaticMarkup(wrapper)).toBe("<div><h1>Hydrated</h1></div>");
    unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("reports invalid registries and entries without calling loaders", async () => {
  const artifact = await serializeSource('import "pkg";');
  const loader = vi.fn(() => heading);
  const invalid: unknown[] = [null, 42, loader, Promise.resolve(), []];
  for (const value of invalid) {
    expect(hydrate({ ...artifact, modules: value as Modules }).error?.message).toContain(
      "Expected a registry",
    );
    expect(
      hydrate({ ...artifact, modules: { pkg: value as ModuleNamespace } }).error?.message,
    ).toContain('Expected a preloaded namespace for "pkg"');
  }
  expect(loader).not.toHaveBeenCalled();
});

it("uses promise resolution for dynamic coercion, URL normalization and then exports", async () => {
  // Load synchronously so the test runner's async module loader does not
  // assimilate the namespace before the experimental runtime receives it.
  const thenNamespace = createRequire(import.meta.url)(
    "./context/experimental-then.mjs",
  ) as typeof import("./context/experimental-then.mjs");
  const artifact = await serializeSource(
    "export const load = key => import(key);",
    "https://example.test/docs/page.mdx",
  );
  const result = hydrate({
    ...artifact,
    modules: {
      "https://example.test/docs/entry": jsxRuntime,
      "HTTPS://EXAMPLE.TEST:443/original": jsxRuntime,
      thenNamespace,
    },
  });
  const load = result.mod.load as (key: unknown) => Promise<unknown>;
  const coerce = vi.fn(() => "./entry");
  const pending = load({ toString: coerce });
  expect(coerce).toHaveBeenCalledOnce();
  expect(await pending).toBe(jsxRuntime);
  expect(await load("HTTPS://EXAMPLE.TEST:443/original")).toBe(jsxRuntime);
  await expect(load("thenNamespace")).resolves.toBe("then export");
  const staticArtifact = await serializeSource(
    'import * as ns from "thenNamespace";\nexport { ns };',
  );
  expect(hydrate({ ...staticArtifact, modules: { thenNamespace } }).mod.ns).toBe(thenNamespace);
  await expect(load(Symbol("key"))).rejects.toBeInstanceOf(TypeError);
  const invalid = new Error("coercion failed");
  await expect(
    load({
      toString() {
        throw invalid;
      },
    }),
  ).rejects.toBe(invalid);
  await expect(load("unregistered")).rejects.toThrow('No preloaded module for "unregistered"');
});

it("keeps dynamic errors at invocation and runs authored awaits on the RSC path", async () => {
  const artifact = await serializeSource('export const load = () => import("./later");');
  const result = hydrate(artifact);
  const load = result.mod.load as () => Promise<unknown>;
  expect(result.error).toBeUndefined();
  await expect(load()).rejects.toThrow(/valid mdxOptions.baseUrl/);

  const source = 'export const loaded = await import("pkg");';
  const rsc = await evaluate({ source, options: { modules: { pkg: jsxRuntime } } });
  expect(rsc.error).toBeUndefined();
  expect(rsc.mod.loaded).toBe(jsxRuntime);
  const sync = hydrate({ ...(await serializeSource(source)), modules: { pkg: jsxRuntime } });
  expect(sync.error).toBeInstanceOf(SyntaxError);
});

it("keeps request-local registries with a reused compiled source", async () => {
  const artifact = await serializeSource('export const load = () => import("pkg");');
  // Use namespaces without a callable then export for identity in the promise result.
  const other = await import("../src/experimental/csr/index.js");
  const left = hydrate({ ...artifact, modules: { pkg: jsxRuntime } });
  const right = hydrate({ ...artifact, modules: { pkg: other } });
  const loadLeft = left.mod.load as () => Promise<unknown>;
  const loadRight = right.mod.load as () => Promise<unknown>;
  const values = await Promise.all([loadLeft(), loadRight()]);
  expect(values[0]).toBe(jsxRuntime);
  expect(values[1]).toBe(other);
});

it("initializes the resolver only when used and once per execution", async () => {
  const plain = await serializeSource("# Plain");
  const imports = await serializeSource(headingSource);
  const modules = { "@app/heading": heading };
  const create = vi.spyOn(moduleRegistry, "createModuleResolution");
  try {
    const withoutImports = hydrate({ ...plain, modules });
    expect(withoutImports.error).toBeUndefined();
    expect(create).not.toHaveBeenCalled();

    const withImports = hydrate({ ...imports, modules });
    expect(withImports.error).toBeUndefined();
    expect(withImports.mod.original).toBe(heading);
    expect(create).toHaveBeenCalledExactlyOnceWith(modules);
  } finally {
    create.mockRestore();
  }
});

it("protects the internal runtime argument before import lookup and after preparation", async () => {
  const source = 'import "pkg";';
  const compiled = await serializeSource(source);
  const conflict = 'Scope conflicts with the internal runtime argument: "runMdxOptions"';
  const lookup = vi.fn(() => heading);
  const modules = Object.defineProperty({}, "pkg", { get: lookup });
  expect(
    hydrate({ ...compiled, scope: { runMdxOptions: {} }, modules }).error?.message,
  ).toContain(conflict);
  const rsc = await evaluate({
    source,
    options: {
      modules,
      vfileDataIntoScope: "runMdxOptions",
      mdxOptions: {
        remarkPlugins: [
          () => (_tree: unknown, file: VFile) => {
            file.data.runMdxOptions = "collision";
          },
        ],
      },
    },
  });
  expect(rsc.error?.message).toContain(conflict);
  expect(lookup).not.toHaveBeenCalled();

  const scope: Record<string, unknown> = {};
  const lateLookup = vi.fn(() => {
    scope.runMdxOptions = "collision";
    return heading;
  });
  const afterPreparation = await evaluate({
    source,
    options: { modules: Object.defineProperty({}, "pkg", { get: lateLookup }), scope },
  });
  expect(afterPreparation.error?.message).toContain(conflict);
  expect(lateLookup).toHaveBeenCalledOnce();
});
