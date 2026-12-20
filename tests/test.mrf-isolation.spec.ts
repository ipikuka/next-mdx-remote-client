/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { expect, it, vi } from "vitest";

import { hydrate } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

const calls = vi.hoisted(() => ({ compilerLoads: 0, resolvers: 0 }));
const dist = resolve("dist");

vi.mock("../src/lib/module-resolution/compile-with-module-resolution.js", async (original) => {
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

  expect(
    (await evaluate({ source, options: { enableModuleResolution: true, modules: {} } })).error,
  ).toBeUndefined();
  expect(calls).toEqual({ compilerLoads: 1, resolvers: 0 });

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

it("initializes a resolver only at the first lookup, with separate registries per execution", async () => {
  const compiled = await serialize({
    source: 'export const load = () => import("pkg");',
    options: { enableModuleResolution: true },
  });
  if ("error" in compiled) throw compiled.error;

  const initialResolvers = calls.resolvers;
  const firstNamespace = { label: "first" };
  const secondNamespace = { label: "second" };
  const first = hydrate({ ...compiled, modules: { pkg: firstNamespace } });
  const second = hydrate({ ...compiled, modules: { pkg: secondNamespace } });
  expect(first.error).toBeUndefined();
  expect(second.error).toBeUndefined();
  expect(calls.resolvers).toBe(initialResolvers);

  const loadFirst = first.mod.load as () => Promise<unknown>;
  const loadSecond = second.mod.load as () => Promise<unknown>;
  const [left, right, repeated] = await Promise.all([loadFirst(), loadSecond(), loadFirst()]);
  expect(left).toBe(firstNamespace);
  expect(right).toBe(secondNamespace);
  expect(repeated).toBe(firstNamespace);
  expect(calls.resolvers).toBe(initialResolvers + 2);
});

function importsFrom(code: string) {
  return ts.preProcessFile(code, true, true).importedFiles.map(({ fileName }) => fileName);
}

it("emits the existing public export targets in one implementation tree", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    exports: Record<string, { types: string; import: string; default: string }>;
  };
  const entries = {
    ".": "csr/index",
    "./csr": "csr/index",
    "./serialize": "csr/serialize",
    "./rsc": "rsc/index",
    "./utils": "utils/index",
  };
  expect(Object.keys(pkg.exports).sort()).toEqual(Object.keys(entries).sort());
  for (const [name, target] of Object.entries(entries)) {
    const entry = pkg.exports[name];
    expect(entry, name).toEqual({
      types: `./dist/${target}.d.ts`,
      import: `./dist/${target}.js`,
      default: `./dist/${target}.js`,
    });
    for (const file of Object.values(entry)) expect(existsSync(file), file).toBe(true);
  }
  expect(existsSync(resolve(dist, "experimental"))).toBe(false);
  for (const path of readdirSync(dist, { encoding: "utf8", recursive: true })) {
    if (!path.endsWith(".js") && !path.endsWith(".d.ts")) continue;
    const file = resolve(dist, path);
    for (const specifier of importsFrom(readFileSync(file, "utf8"))) {
      const reason = `${path} -> ${specifier}`;
      expect(specifier, reason).not.toMatch(/(?:^|\/)experimental\//);
      if (specifier.startsWith(".")) {
        const target = relative(dist, resolve(dirname(file), specifier));
        expect(target, reason).not.toBe("..");
        expect(target.startsWith(`..${sep}`), reason).toBe(false);
      }
    }
  }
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
      ? importsFrom(code)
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
          /^(?:@mdx-js\/mdx|@babel\/code-frame|unified|vfile(?:-matter)?|mdast-util-compose|hast-util-compose|unified-ast-transform|remark-mdx-remove-esm|serialize-error)(?:\/|$)/,
        );
      }
      if (specifier.startsWith(".")) pending.push(resolve(dirname(file), specifier));
    }
  }
  return [...seen];
}

it("keeps compiler code, the native runner and Node builtins out of the emitted CSR graph", () => {
  const files = walkImports("dist/csr/index.js", true);
  expect(files.some((file) => file.endsWith("/module-resolution/module-registry.js"))).toBe(
    true,
  );
  for (const file of files) {
    expect(file.replaceAll("\\", "/")).not.toMatch(
      /\/dist\/(?:.*(?:compile|prepare|serialize)[^/]*\.js$|.*\/plugins\/|.*\/run-with-native-module-resolution\.js$)/,
    );
  }
});

it("keeps the MRF compiler and RSC-only modules behind the public async import boundaries", () => {
  for (const entry of ["dist/rsc/index.js", "dist/csr/serialize.js"]) {
    const files = walkImports(entry, false);
    expect(
      files.some((file) =>
        /module-resolution\/plugins\/|(?:-with-module-resolution|-with-source-composition|prepare-raw-mdx-modules|run-with-native-module-resolution|\/composed-ast)\.js$/.test(
          file.replaceAll("\\", "/"),
        ),
      ),
    ).toBe(false);
  }
});

it("isolates SCF and CAST implementation from MRF, CSR and serialization", () => {
  for (const entry of [
    "dist/rsc/evaluate-with-module-resolution.js",
    "dist/csr/index.js",
    "dist/csr/serialize.js",
    "dist/csr/serialize-with-module-resolution.js",
  ]) {
    const files = walkImports(entry, false);
    for (const file of files) {
      expect(file.replaceAll("\\", "/")).not.toMatch(
        // "/serialize" exports the lightweight CAST wrappers and source accessor.
        entry === "dist/csr/serialize.js"
          ? /\/source-composition\/(?!(?:operate-in-composed-ast|source-id)\.js$)|-with-source-composition\.js$|\/prepare-raw-mdx-modules\.js$/
          : /\/source-composition\/|\/evaluate-with-source-composition\.js$|\/prepare-raw-mdx-modules\.js$/,
      );
    }
  }
  // Only the zone accessor of SICF is part of a standard or SCF serialization.
  for (const entry of ["serialize", "serialize-with-source-composition"]) {
    for (const file of walkImports(`dist/csr/${entry}.js`, false)) {
      expect(file.replaceAll("\\", "/")).not.toMatch(
        /\/source-instance-composition\/(?!source-zone\.js$)|-with-source-instance-composition\.js$/,
      );
    }
  }
  const scf = walkImports("dist/rsc/evaluate-with-source-composition.js", false);
  expect(scf.some((file) => file.endsWith("/prepare-raw-mdx-modules.js"))).toBe(true);
  expect(scf.some((file) => file.endsWith("/composed-ast.js"))).toBe(false);
  expect(scf.some((file) => file.endsWith("/evaluate-with-module-resolution.js"))).toBe(false);
});

it("keeps standalone composition and transformer utilities behind the CAST loading boundary", () => {
  for (const entry of [
    "dist/rsc/index.js",
    "dist/rsc/evaluate-with-module-resolution.js",
    "dist/rsc/evaluate-with-source-composition.js",
    "dist/csr/index.js",
    "dist/csr/serialize.js",
    "dist/csr/serialize-with-module-resolution.js",
    "dist/csr/serialize-with-source-composition.js",
    "dist/csr/serialize-with-source-instance-composition.js",
  ]) {
    for (const file of walkImports(entry, false)) {
      const imports = importsFrom(readFileSync(file, "utf8"));
      expect(imports, file).not.toContain("mdast-util-compose");
      expect(imports, file).not.toContain("hast-util-compose");
      expect(imports, file).not.toContain("unified-ast-transform");
    }
  }
  const engine = readFileSync(resolve(dist, "lib/source-composition/composed-ast.js"), "utf8");
  expect(importsFrom(engine)).toContain("mdast-util-compose");
  expect(importsFrom(engine)).toContain("hast-util-compose");
  const staticImports = ts
    .createSourceFile("engine.js", engine, ts.ScriptTarget.ESNext)
    .statements.flatMap((node) =>
      ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)
        ? [node.moduleSpecifier.text]
        : [],
    );
  expect(staticImports).not.toContain("mdast-util-compose");
  expect(staticImports).not.toContain("hast-util-compose");
  expect(importsFrom(engine)).toContain("unified-ast-transform");
  expect(importsFrom(engine)).not.toContain("unified");
});
