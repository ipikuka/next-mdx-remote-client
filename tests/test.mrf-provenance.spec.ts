/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type {
  AwaitExpression,
  ExportNamedDeclaration,
  ImportDeclaration,
  ImportExpression,
  Program,
} from "estree-jsx";
import type { Root } from "hast";
import { VFile } from "vfile";
import { describe, expect, it, vi } from "vitest";

import {
  compile,
  type ModuleCompilation,
} from "../src/lib/module-resolution/compile-with-module-resolution.js";
import { recmaModuleProvenance } from "../src/lib/module-resolution/plugins/recma-module-provenance.js";
import { recmaModuleResolution } from "../src/lib/module-resolution/plugins/recma-module-resolution.js";
import { rehypeModuleProvenance } from "../src/lib/module-resolution/plugins/rehype-module-provenance.js";
import { evaluate } from "../src/rsc/evaluate.js";

const walks = vi.hoisted(() => ({ count: 0 }));
vi.mock("../src/lib/module-resolution/plugins/mdx-module-ast.js", async (original) => {
  const module =
    await original<typeof import("../src/lib/module-resolution/plugins/mdx-module-ast.js")>();
  return {
    ...module,
    visit(...args: Parameters<typeof module.visit>) {
      walks.count++;
      module.visit(...args);
    },
  };
});

function loweredImport(): ImportExpression {
  return {
    type: "ImportExpression",
    source: {
      type: "CallExpression",
      callee: { type: "Identifier", name: "_resolveDynamicMdxSpecifier" },
      arguments: [{ type: "Literal", value: "pkg" }],
      optional: false,
    },
  };
}

function program(...body: Program["body"]): Program {
  return { type: "Program", sourceType: "module", body };
}

function hast(estree: Program): Root {
  const data: NonNullable<Root["data"]> & { estree: Program } = {
    estree,
  };

  return { type: "root", children: [], data };
}

describe("module lowering provenance", () => {
  const file = new VFile();
  const sourceImport: ImportDeclaration = {
    type: "ImportDeclaration",
    source: { type: "Literal", value: "pkg" },
    specifiers: [],
    attributes: [],
  };

  it("rejects missing provenance, reused source nodes, and missing compiler awaits", () => {
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const observeHast = rehypeModuleProvenance(state);
    const observeEstree = recmaModuleProvenance(state, {});
    const done = vi.fn();
    expect(() => observeEstree(program(), file, done)).toThrow("missing pre-lowering");
    expect(() => observeHast(hast(program(sourceImport, sourceImport)), file, done)).toThrow(
      "shared static source node",
    );
    observeHast(hast(program(sourceImport)), file, done);
    expect(() => observeEstree(program(), file, done)).toThrow(
      "missing its lowered static await",
    );
  });

  it("rejects different layout sources that share an AST location object", () => {
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const loc = {
      start: { line: 1, column: 0 },
      end: { line: 1, column: 5 },
    };
    const exported = { type: "Identifier", name: "default" } as const;
    const declaration = (value: string): ExportNamedDeclaration => ({
      type: "ExportNamedDeclaration",
      source: { type: "Literal", value, loc },
      specifiers: [{ type: "ExportSpecifier", local: exported, exported }],
      attributes: [],
    });
    expect(() =>
      rehypeModuleProvenance(state)(
        hast(program(declaration("one"), declaration("two"))),
        file,
        vi.fn(),
      ),
    ).toThrow("ambiguous layout source location");
  });

  it("rejects missing or incompatible upstream transformations", () => {
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const done = vi.fn();
    rehypeModuleProvenance(state)(hast(program()), file, done);
    const observe = recmaModuleProvenance(state, { jsxRuntime: "classic" });
    const imported = loweredImport();
    const awaited: AwaitExpression = { type: "AwaitExpression", argument: imported };
    const expression = program({ type: "ExpressionStatement", expression: awaited });
    expect(() => observe(program(sourceImport), file, done)).toThrow("raw import survived");
    expect(() =>
      observe(program({ type: "ExpressionStatement", expression: imported }), file, done),
    ).toThrow("unrecognized lowered import");
    expect(() => observe(expression, file, done)).toThrow("cannot match a static await");
    const positioned = { ...awaited, range: [1, 2] as [number, number] };
    expect(() =>
      observe(program({ type: "ExpressionStatement", expression: positioned }), file, done),
    ).toThrow("cannot prove a compiler-generated static await");
    Object.assign(imported, { attributes: [] });
    expect(() => observe(expression, file, done)).toThrow("expected MDX's lowered import");
  });

  it("rejects a single lowered import node reused across multiple awaits", () => {
    const imported = loweredImport();
    if (
      imported.source.type !== "CallExpression" ||
      imported.source.arguments[0].type !== "Literal"
    ) {
      throw new Error("Expected a lowered call with a literal specifier");
    }
    const layout = { type: "Identifier", name: "default" } as const;
    const name = { type: "Identifier", name: "value" } as const;
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const done = vi.fn();
    rehypeModuleProvenance(state)(
      hast(
        program({
          type: "ExportNamedDeclaration",
          source: imported.source.arguments[0],
          specifiers: [
            { type: "ExportSpecifier", local: layout, exported: layout },
            { type: "ExportSpecifier", local: name, exported: name },
          ],
          attributes: [],
        }),
      ),
      file,
      done,
    );
    const statement = {
      type: "ExpressionStatement",
      expression: { type: "AwaitExpression", argument: imported },
    } as const;
    const duplicate = { ...statement, expression: { ...statement.expression } };
    expect(() =>
      recmaModuleProvenance(state, {})(program(statement, duplicate), file, done),
    ).toThrow("shared lowered import node");
  });

  it("rejects late imports with incompatible parser extensions", () => {
    const state: ModuleCompilation = { staticDependencies: new Set() };
    const rewrite = recmaModuleResolution(state, undefined);
    const done = vi.fn();
    for (const extension of [{ assertions: [] }, { phase: "source" }, { importKind: "type" }]) {
      const declaration = { ...sourceImport, ...extension };
      expect(() => rewrite(program(declaration), file, done)).toThrow(
        "expected a late value import",
      );
    }
    const malformed: ImportDeclaration = {
      ...sourceImport,
      specifiers: ["left", "right"].map((name) => ({
        type: "ImportNamespaceSpecifier",
        local: { type: "Identifier", name },
      })),
    };
    expect(() => rewrite(program(malformed), file, done)).toThrow(
      "multiple namespace bindings",
    );
  });

  it("skips the final walk only without imports and user recma plugins", async () => {
    const noop = () => () => {};
    const walksOf = async (source: string, recmaPlugins?: (typeof noop)[]) => {
      walks.count = 0;
      await compile(new VFile(source), { mdxOptions: { recmaPlugins } });
      return walks.count;
    };
    expect(await walksOf("# Hello")).toBe(2);
    expect(await walksOf("# Hello", [])).toBe(2);
    expect(await walksOf("# Hello", [noop])).toBe(3);
    // Imports add the base URL reference walk and the post-transformation check.
    expect(await walksOf('import "pkg"')).toBe(5);
    expect(await walksOf('{import("pkg")}')).toBe(5);
  });

  it("skips the final walk in SICF unless a user recma plugin is present", async () => {
    const noop = () => () => {};
    const walksOf = async (recmaPlugins?: (typeof noop)[]) => {
      walks.count = 0;
      const { error } = await evaluate({
        source: "# Hello",
        options: {
          enableSourceInstanceComposition: true,
          sources: {},
          mdxOptions: { recmaPlugins },
        },
      });
      expect(error).toBeUndefined();
      return walks.count;
    };
    expect(await walksOf()).toBe(2);
    expect(await walksOf([noop])).toBe(3);
  });
});
