/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { createRequire } from "node:module";
import { render, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import { expect, it, vi } from "vitest";
import type { VFile } from "vfile";

import * as heading from "./context/experimental-namespace.js";
import { serialize as stableSerialize } from "../src/csr/serialize.js";
import { hydrate, MDXClient, MDXClientLazy } from "../src/experimental/csr/index.js";
import type { Modules, ModuleNamespace } from "../src/experimental/csr/index.js";
import { serialize } from "../src/experimental/csr/serialize.js";
import { evaluate, MDXRemote } from "../src/experimental/rsc/index.js";
import type { Modules as RSCModules } from "../src/experimental/rsc/index.js";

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
  expect(result.mod).toEqual({ local: heading, root: jsxRuntime, cdn: heading });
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

it("reports incompatible artifacts and late scope collisions before executing imports", async () => {
  const artifact = await serializeSource('import "pkg";');
  const lookup = vi.fn(() => heading);
  const modules = Object.defineProperty({}, "pkg", { get: lookup });
  for (const compiledSource of [
    artifact.compiledSource.replace(":v1 binding=", ":v9 binding="),
    artifact.compiledSource.replace(/\/\* nmrc:experimental:modules:.*\*\/\n$/, ""),
    artifact.compiledSource.replace("const _nmrcModules =", "const _different ="),
  ]) {
    expect(hydrate({ compiledSource, modules }).error?.message).toContain(
      "Incompatible compiled MDX module artifact",
    );
  }
  for (const scope of [{ _nmrcModules: "collision" }, { runMdxOptions: "collision" }]) {
    expect(hydrate({ ...artifact, scope, modules }).error?.message).toContain(
      "Scope conflicts with a generated module resolver binding",
    );
  }
  const rsc = await evaluate({
    source: 'import "pkg";',
    options: {
      modules,
      vfileDataIntoScope: "_nmrcModules",
      mdxOptions: {
        remarkPlugins: [
          () => (_tree: unknown, file: VFile) => {
            file.data._nmrcModules = "collision";
          },
        ],
      },
    },
  });
  expect(rsc.error?.message).toContain('resolver binding: "_nmrcModules"');
  expect(lookup).not.toHaveBeenCalled();

  const stable = await stableSerialize({ source: 'export const load = () => import("pkg");' });
  if ("error" in stable) throw stable.error;
  expect(hydrate(stable).error?.message).toContain("experimental serializer");
});
