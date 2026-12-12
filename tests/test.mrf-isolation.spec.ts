/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { expect, it, vi } from "vitest";

import { hydrate } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

const calls = vi.hoisted(() => ({ compilerLoads: 0, resolvers: 0 }));

vi.mock("../src/lib/module-resolution/compile.js", async (original) => {
  calls.compilerLoads++;
  return original();
});

vi.mock("../src/lib/module-resolution/module-registry.js", async (original) => {
  const module =
    await original<typeof import("../src/lib/module-resolution/module-registry.js")>();
  return {
    ...module,
    createModuleResolution(registry: Parameters<typeof module.createModuleResolution>[0]) {
      calls.resolvers++;
      return module.createModuleResolution(registry);
    },
  };
});

it("loads the MRF compiler on demand and initializes a resolver only for transformed lookups", async () => {
  const source = "# Hello";
  const off = await serialize({ source, options: { enableModuleResolution: false } });
  if ("error" in off) throw off.error;
  expect((await evaluate({ source, options: { modules: undefined } })).error).toBeUndefined();
  expect(hydrate(off).error).toBeUndefined();

  const probe = {
    compiledSource:
      'return { default: () => null, hasResolver: Object.hasOwn(arguments[0], "moduleResolution") };',
  };
  expect(hydrate(probe).mod.hasResolver).toBe(false);
  expect(calls).toEqual({ compilerLoads: 0, resolvers: 0 });

  const on = await serialize({ source, options: { enableModuleResolution: true } });
  if ("error" in on) throw on.error;
  expect(hydrate({ ...on, modules: {} }).error).toBeUndefined();
  expect(hydrate({ ...probe, modules: {} }).mod.hasResolver).toBe(true);
  expect(calls).toEqual({ compilerLoads: 1, resolvers: 0 });

  const withImports = await serialize({
    source: 'import "pkg";\nimport "pkg/subpath";',
    options: { enableModuleResolution: true },
  });
  if ("error" in withImports) throw withImports.error;
  expect(
    hydrate({ ...withImports, modules: { pkg: {}, "pkg/subpath": {} } }).error,
  ).toBeUndefined();
  expect(calls.resolvers).toBe(1);
});

function walkImports(entry: string, browser: boolean) {
  const seen = new Set<string>();
  const pending = [resolve(entry)];
  while (pending.length > 0) {
    const file = pending.pop();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    const imports = browser
      ? ts.preProcessFile(code, true, true).importedFiles.map(({ fileName }) => fileName)
      : ts.createSourceFile(file, code, ts.ScriptTarget.ESNext).statements.flatMap((node) => {
          if (
            (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
            node.moduleSpecifier &&
            ts.isStringLiteral(node.moduleSpecifier)
          ) {
            return [node.moduleSpecifier.text];
          }
          return [];
        });
    for (const specifier of imports) {
      if (browser) {
        expect(isBuiltin(specifier), `${file} -> ${specifier}`).toBe(false);
        expect(specifier).not.toMatch(
          /^(?:@mdx-js\/mdx|@babel\/code-frame|unified|vfile(?:-matter)?|remark-mdx-remove-esm|serialize-error)$/,
        );
      }
      if (specifier.startsWith(".")) pending.push(resolve(dirname(file), specifier));
    }
  }
  return [...seen];
}

it("keeps compiler code and Node builtins out of the emitted CSR dependency graph", () => {
  const files = walkImports("dist/csr/index.js", true);
  expect(files.some((file) => file.endsWith("/module-resolution/module-registry.js"))).toBe(
    true,
  );
  for (const file of files) {
    expect(file.replaceAll("\\", "/")).not.toMatch(
      /\/dist\/(?:.*(?:compile|prepare|serialize)[^/]*\.js$|.*\/plugins\/)/,
    );
  }
});

it("keeps the MRF compiler behind the public async import boundaries", () => {
  for (const entry of ["dist/rsc/index.js", "dist/csr/serialize.js"]) {
    const files = walkImports(entry, false);
    expect(
      files.some((file) =>
        /module-resolution\/(?:compile|plugins)|prepare-modules|WithModuleResolution/.test(
          file,
        ),
      ),
    ).toBe(false);
  }
});
