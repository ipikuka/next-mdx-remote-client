/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { createRequire } from "node:module";
import { act, render, renderHook, screen, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import { expect, expectTypeOf, it, vi } from "vitest";
import type { VFile } from "vfile";

import * as heading from "./context/module-namespace.js";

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
import { evaluate, MDXRemote, type Modules as RSCModules } from "../src/rsc/index.js";

async function compile(source: string, options: SerializeOptions = {}) {
  const result = await serialize({
    source,
    options: { ...options, enableModuleResolution: true },
  });
  if ("error" in result) throw result.error;
  return result;
}

it("exposes the same RSC export shape with an empty, omitted or undefined registry", async () => {
  const source = "export const value = 7;\n\n# Heading";
  const [off, explicitOff, on] = await Promise.all([
    evaluate({ source }),
    evaluate({ source, options: { modules: undefined } }),
    evaluate({
      source,
      options: { enableModuleResolution: true, modules: {}, disableImports: true },
    }),
  ]);

  expect(off.mod).toEqual({ value: 7 });
  expect(off.mod.default).toBe(off.content.type);
  expect(explicitOff.mod).toEqual(off.mod);
  expect(explicitOff.mod.default).toBe(explicitOff.content.type);
  expect(on.mod.default).toBe(on.content.type);
  expectTypeOf(on.mod.default).toEqualTypeOf<MDXContent | undefined>();
  expect(renderToStaticMarkup(on.content)).toBe(renderToStaticMarkup(off.content));

  const sourceWithImport = 'import "node:path";';
  const registryOnly = {
    enableModuleResolution: true,
    modules: {},
    nativeModuleImportFallback: false,
  };
  const failed = await evaluate({ source: sourceWithImport, options: registryOnly });
  expect(failed.error?.message).toContain('Module "node:path" is not registered');
  await expect(MDXRemote({ source: sourceWithImport, options: registryOnly })).rejects.toThrow(
    'Module "node:path" is not registered',
  );
  const handled = await MDXRemote({
    source: sourceWithImport,
    options: registryOnly,
    onError: ({ error }) => <span>{error.message}</span>,
  });
  expect(renderToStaticMarkup(handled)).toContain(
    "Module &quot;node:path&quot; is not registered",
  );
});

it("preserves namespace identity without enumerating the registry", async () => {
  const namespace = { value: "Alpha" };
  const options = {
    enableModuleResolution: true,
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
  const standard = hydrate(compiled);
  expect(standard.mod).toEqual({ value: 7 });
  expect(standard.mod.default).toBe(standard.content.type);
  expect(renderToStaticMarkup(standard.content)).toBe("<h1>Heading</h1>");
  const explicitOff = hydrate({ ...compiled, modules: undefined });
  expect(explicitOff.mod).toEqual({ value: 7 });
  expect(explicitOff.mod.default).toBe(explicitOff.content.type);
  expect(hydrate({ ...compiled, modules: {} }).mod.default).toBeTypeOf("function");
});

it("reports missing static and dynamic imports at execution even with no registry provided", async () => {
  const staticImport = await compile('import "missing";');
  for (const [modules, diagnostic] of [
    [undefined, "No module registry supplied"],
    [{}, 'Module "missing" is not registered'],
  ] as const) {
    const failed = hydrate({ ...staticImport, modules });
    expect(failed.error?.message).toContain(diagnostic);
    expect(failed.mod).toEqual({});
    expect(renderToStaticMarkup(failed.content)).toBe('<div class="mdx-empty"></div>');
  }

  const removed = await evaluate({
    source: 'import "missing";\n\n# Plain',
    options: { enableModuleResolution: true, modules: {}, disableImports: true },
  });
  expect(removed.error).toBeUndefined();
  expect(renderToStaticMarkup(removed.content)).toBe("<h1>Plain</h1>");

  const dynamic = await compile('export const load = () => import("missing");');
  const noRegistry = hydrate(dynamic);
  const emptyRegistry = hydrate({ ...dynamic, modules: {} });
  expect(noRegistry.error).toBeUndefined();
  expect(emptyRegistry.error).toBeUndefined();
  await expect((noRegistry.mod.load as () => Promise<unknown>)()).rejects.toThrow(
    "No module registry supplied",
  );
  await expect((emptyRegistry.mod.load as () => Promise<unknown>)()).rejects.toThrow(
    'Module "missing" is not registered',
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
    options: { enableModuleResolution: true, modules: null as unknown as Modules },
  });
  expect(rsc.error?.message).toContain("Expected a registry");
});

it("uses promise resolution for dynamic coercion, URL normalization and then exports", async () => {
  // Load synchronously so the test runner's async module loader does not
  // assimilate the namespace before the runtime receives it.
  const thenNamespace = createRequire(import.meta.url)(
    "./context/module-then.mjs",
  ) as typeof import("./context/module-then.mjs");
  const artifact = await compile("export const load = key => import(key);", {
    mdxOptions: { baseUrl: "https://example.test/docs/page.mdx" },
  });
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
  const staticArtifact = await compile('import * as ns from "thenNamespace";\nexport { ns };');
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
  await expect(load("unregistered")).rejects.toThrow('Module "unregistered" is not registered');
});

it("keeps dynamic errors at invocation and runs authored awaits on the RSC path", async () => {
  const artifact = await compile('export const load = () => import("./later");');
  const result = hydrate({ ...artifact, modules: {} });
  const load = result.mod.load as () => Promise<unknown>;
  expect(result.error).toBeUndefined();
  await expect(load()).rejects.toThrow(/valid mdxOptions.baseUrl/);

  const source = 'export const loaded = await import("pkg");';
  const rsc = await evaluate({
    source,
    options: { enableModuleResolution: true, modules: { pkg: jsxRuntime } },
  });
  expect(rsc.error).toBeUndefined();
  expect(rsc.mod.loaded).toBe(jsxRuntime);
  const sync = hydrate({ ...(await compile(source)), modules: { pkg: jsxRuntime } });
  expect(sync.error).toBeInstanceOf(SyntaxError);
});

it("keeps request-local registries with a reused compiled source", async () => {
  const artifact = await compile('export const load = () => import("pkg");');
  // Use namespaces without a callable then export for identity in the promise result.
  const other = await import("../src/csr/index.js");
  const left = hydrate({ ...artifact, modules: { pkg: jsxRuntime } });
  const right = hydrate({ ...artifact, modules: { pkg: other } });
  const loadLeft = left.mod.load as () => Promise<unknown>;
  const loadRight = right.mod.load as () => Promise<unknown>;
  const values = await Promise.all([loadLeft(), loadRight()]);
  expect(values[0]).toBe(jsxRuntime);
  expect(values[1]).toBe(other);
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
      enableModuleResolution: true,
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
    options: { enableModuleResolution: true, modules: neverRead, scope: nativeScope },
  });
  expect(invalidScope.error?.message).toContain("Scope conflicts");

  const lookup = vi.fn(() => heading);
  const vfileConflict = await evaluate({
    source: 'import "pkg";',
    options: {
      enableModuleResolution: true,
      modules: Object.defineProperty({}, "pkg", { get: lookup }),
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
  expect(vfileConflict.error?.message).toContain("Scope conflicts");
  expect(lookup).not.toHaveBeenCalled();

  const scope: Record<string, unknown> = {};
  const lateLookup = vi.fn(() => {
    scope.runMdxOptions = "collision";
    return heading;
  });
  const afterPreparation = await evaluate({
    source: 'import "pkg";',
    options: {
      enableModuleResolution: true,
      modules: Object.defineProperty({}, "pkg", { get: lateLookup }),
      scope,
    },
  });
  expect(afterPreparation.error?.message).toContain("Scope conflicts");
  expect(lateLookup).toHaveBeenCalledOnce();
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
  const artifact = await compile(headingSource);
  expect(Object.keys(artifact).sort()).toEqual(["compiledSource", "frontmatter", "scope"]);
  const csr = hydrate({ ...artifact, modules });
  const rsc = await evaluate({
    source: headingSource,
    options: { enableModuleResolution: true, modules: rscModules },
  });
  expect(csr.error).toBeUndefined();
  expect(rsc.error).toBeUndefined();
  expect(csr.mod.original).toBe(heading);
  expect(rsc.mod.original).toBe(heading);
  expect(csr.mod.label).toBe(heading.label);
  expect(rsc.mod.label).toBe(heading.label);
  expect(renderToStaticMarkup(csr.content)).toBe("Preloaded heading");
  const remote = await MDXRemote({
    source: headingSource,
    options: { enableModuleResolution: true, modules },
  });
  expect(renderToStaticMarkup(remote)).toBe("Preloaded heading");
});

it("renders the same imported component through both client entry points", async () => {
  const artifact = await compile(headingSource);
  const modules = { "@app/heading": heading };
  const eager = render(<MDXClient {...artifact} modules={modules} />);
  const lazy = render(<MDXClientLazy {...artifact} modules={modules} />);
  expect(eager.container).toHaveTextContent("Preloaded heading");
  expect(await within(lazy.container).findByText("Preloaded heading")).toBeInTheDocument();
});

it("hydrates lazy SSR markup with a static registry import", async () => {
  const compiled = await compile(headingSource);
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
  const artifact = await compile(source, { mdxOptions: { baseUrl } });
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
  });
  expect(result.mod.default).toBe(result.content.type);
  const wrongRoot = hydrate({
    ...artifact,
    modules: { "https://example.test/docs/heading": heading, "/heading": jsxRuntime },
  });
  expect(wrongRoot.error?.message).toContain(
    'Module "https://example.test/heading" is not registered',
  );
});

it.each(["constructor", "toString", "__proto__"])(
  "resolves only the own key %s",
  async (key) => {
    const artifact = await compile(
      `import * as namespace from ${JSON.stringify(key)};\nexport { namespace };`,
    );
    const inherited = Object.create({ [key]: heading }) as Modules;
    expect(hydrate({ ...artifact, modules: inherited }).error?.message).toContain(
      `Module ${JSON.stringify(key)} is not registered`,
    );
    expect(hydrate({ ...artifact, modules: { [key]: heading } }).mod.namespace).toBe(heading);
  },
);

it("preserves a static namespace reference without reading then or enumerating exports", async () => {
  const artifact = await compile('import * as ns from "virtual";\nexport { ns };');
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

it.each([undefined, {}])(
  "reuses the compiled RSC default with its layout, props and components (registry: %s)",
  async (modules) => {
    const local = await evaluate({
      source: `export const label = "Named export";
export default function Layout({ children }) { return <aside>{children}</aside>; }

# {props.title ?? "Original"}`,
      options: { enableModuleResolution: modules !== undefined, modules },
      components: { h1: ({ children }) => <h2>{children}</h2> },
    });
    if (local.error) throw local.error;
    expectTypeOf(local.mod.default).toEqualTypeOf<MDXContent | undefined>();
    expect(local.mod.default).toBeTypeOf("function");
    expect(local.mod.default).toBe(local.content.type);
    expect(renderToStaticMarkup(local.content)).toBe("<aside><h2>Original</h2></aside>");

    const imported = await evaluate({
      source: `import Local, { label } from "local";

{label}

<Local title="Imported" components={localComponents} />`,
      options: {
        enableModuleResolution: true,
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
  },
);

it("exposes the compiled default from eager and ready lazy hydration", async () => {
  const artifact = await compile("export const answer = 42;\n\n# Hydrated");
  const hydrated = hydrate({ ...artifact, modules: {} });
  if (hydrated.error) throw hydrated.error;
  expectTypeOf(hydrated.mod.default).toEqualTypeOf<MDXContent | undefined>();
  expect(hydrated.mod.default).toBe(hydrated.content.type);

  const requestIdle = vi.fn<(callback: IdleRequestCallback) => number>(() => 1);
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", vi.fn());

  try {
    const { result, unmount } = renderHook(() => hydrateLazy({ ...artifact, modules: {} }));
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
