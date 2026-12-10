/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { expect, it } from "vitest";

import * as stableCSR from "../src/csr/index.js";
import { serialize as stableSerialize } from "../src/csr/serialize.js";
import * as experimentalCSR from "../src/experimental/csr/index.js";
import { serialize as experimentalSerialize } from "../src/experimental/csr/serialize.js";
import { getConstructedFunction as experimentalCache } from "../src/experimental/lib/function-cache.js";
import * as experimentalRSC from "../src/experimental/rsc/index.js";
import { getConstructedFunction as stableCache } from "../src/lib/function-cache.js";
import * as stableRSC from "../src/rsc/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = resolve(root, "dist");
const experimentalDist = resolve(dist, "experimental");
const options = () => ({
  source: "---\ntitle: Hello\n---\n\nexport const answer = 42;\n\n# {frontmatter.title} {name}",
  options: { parseFrontmatter: true, scope: { name: "World" } },
});

it("keeps the stable package exports and emits all experimental entry points", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
    exports: Record<string, { types: string; import: string; default: string }>;
  };
  const entries = {
    ".": "csr/index",
    "./csr": "csr/index",
    "./serialize": "csr/serialize",
    "./rsc": "rsc/index",
    "./utils": "utils/index",
    "./experimental/csr": "experimental/csr/index",
    "./experimental/serialize": "experimental/csr/serialize",
    "./experimental/rsc": "experimental/rsc/index",
  };
  expect(Object.keys(pkg.exports).sort()).toEqual(Object.keys(entries).sort());
  for (const [name, target] of Object.entries(entries)) {
    const entry = pkg.exports[name];
    expect(entry, name).toEqual({
      types: `./dist/${target}.d.ts`,
      import: `./dist/${target}.js`,
      default: `./dist/${target}.js`,
    });
    for (const path of Object.values(entry))
      expect(existsSync(resolve(root, path)), path).toBe(true);
  }
});

it("exposes independent experimental APIs without the async CSR entry points", () => {
  for (const key of ["hydrate", "hydrateLazy", "MDXClient", "MDXClientLazy"] as const) {
    expect(experimentalCSR[key]).toBeTypeOf("function");
    expect(experimentalCSR[key]).not.toBe(stableCSR[key]);
  }
  expect(experimentalCSR).not.toHaveProperty("hydrateAsync");
  expect(experimentalCSR).not.toHaveProperty("MDXClientAsync");
  expect(experimentalSerialize).not.toBe(stableSerialize);
  expect(experimentalRSC.evaluate).not.toBe(stableRSC.evaluate);
  expect(experimentalRSC.MDXRemote).not.toBe(stableRSC.MDXRemote);
});

it("preserves imports-free serialization, hydration and component output", async () => {
  const stable = await stableSerialize(options());
  const experimental = await experimentalSerialize(options());
  if ("error" in stable) throw stable.error;
  if ("error" in experimental) throw experimental.error;
  expect(experimental).toEqual(stable);

  const stableHydrated = stableCSR.hydrate(stable);
  const hydrated = experimentalCSR.hydrate(experimental);
  expect(stableHydrated.error).toBeUndefined();
  expect(hydrated.error).toBeUndefined();
  expect(hydrated.mod).toEqual({ ...stableHydrated.mod, default: hydrated.content.type });
  expect(hydrated.mod.answer).toBe(42);
  const html = renderToStaticMarkup(hydrated.content);
  expect(html).toContain("Hello World");
  expect(html).toBe(renderToStaticMarkup(stableHydrated.content));
  expect(renderToStaticMarkup(createElement(experimentalCSR.MDXClient, experimental))).toBe(
    html,
  );
  expect(renderToStaticMarkup(createElement(experimentalCSR.MDXClientLazy, experimental))).toBe(
    renderToStaticMarkup(createElement(stableCSR.MDXClientLazy, stable)),
  );
});

it("preserves imports-free RSC evaluation", async () => {
  const stable = await stableRSC.evaluate(options());
  const experimental = await experimentalRSC.evaluate(options());
  expect(stable.error).toBeUndefined();
  expect(experimental.error).toBeUndefined();
  expect(experimental.mod).toEqual({ ...stable.mod, default: experimental.content.type });
  expect(experimental.frontmatter).toEqual(stable.frontmatter);
  expect(renderToStaticMarkup(experimental.content)).toBe(renderToStaticMarkup(stable.content));
});

it("uses independent constructed-function caches", () => {
  const stable = stableCache("sync", [], "return 42;", false);
  const experimental = experimentalCache("sync", [], "return 42;", false);
  expect(experimental).not.toBe(stable);
  expect(stableCache("sync", [], "return 42;", false)).toBe(stable);
  expect(experimentalCache("sync", [], "return 42;", false)).toBe(experimental);
  expect(stable()).toBe(42);
  expect(experimental()).toBe(42);
});

function importsFrom(file: string): string[] {
  return ts
    .preProcessFile(readFileSync(file, "utf8"), true, true)
    .importedFiles.map(({ fileName }) => fileName);
}

function inside(file: string, directory: string): boolean {
  const path = relative(directory, file);
  return path !== ".." && !path.startsWith(`..${sep}`);
}

it("keeps the emitted stable and experimental JavaScript trees isolated", () => {
  const files = readdirSync(dist, { encoding: "utf8", recursive: true }).filter((file) =>
    file.endsWith(".js"),
  );
  expect(files).toContain(["csr", "index.js"].join(sep));
  expect(files).toContain(["experimental", "csr", "index.js"].join(sep));
  for (const path of files) {
    const file = resolve(dist, path);
    const experimental = inside(file, experimentalDist);
    for (const specifier of importsFrom(file)) {
      const reason = `${path} -> ${specifier}`;
      if (specifier.startsWith(".")) {
        const target = resolve(dirname(file), specifier);
        expect(inside(target, dist), reason).toBe(true);
        expect(inside(target, experimentalDist), reason).toBe(experimental);
      } else if (
        specifier === "next-mdx-remote-client" ||
        specifier.startsWith("next-mdx-remote-client/")
      ) {
        expect(specifier.startsWith("next-mdx-remote-client/experimental/"), reason).toBe(
          experimental,
        );
      }
    }
  }
});

it("keeps the compiler and Node builtins out of the emitted experimental CSR graph", () => {
  const compilerOnlyPackages = [
    "@babel/code-frame",
    "@mdx-js/mdx",
    "remark-mdx-remove-esm",
    "serialize-error",
    "unified",
    "vfile",
    "vfile-matter",
  ];
  const visited = new Set<string>();
  const pending = [resolve(experimentalDist, "csr/index.js")];
  for (const file of pending) {
    if (visited.has(file)) continue;
    visited.add(file);
    expect(inside(file, experimentalDist), file).toBe(true);
    const relativeFile = relative(experimentalDist, file).replaceAll(sep, "/");
    expect(relativeFile, file).not.toMatch(
      /(?:^|\/)(?:compile|prepare|serialize|module-provenance|module-resolution|module-specifier)\.js$/,
    );
    expect(relativeFile, file).not.toMatch(/^lib\/(?:plugins\/|util\.js$)/);
    for (const specifier of importsFrom(file)) {
      expect(isBuiltin(specifier), `${file} -> ${specifier}`).toBe(false);
      expect(
        compilerOnlyPackages.some(
          (name) => specifier === name || specifier.startsWith(`${name}/`),
        ),
        `${file} -> ${specifier}`,
      ).toBe(false);
      if (specifier.startsWith(".")) pending.push(resolve(dirname(file), specifier));
      if (specifier.startsWith("next-mdx-remote-client/experimental/")) {
        const name = specifier.split("/").at(-1);
        const target = name === "serialize" ? "csr/serialize.js" : `${name}/index.js`;
        pending.push(resolve(experimentalDist, target));
      }
    }
  }
});
