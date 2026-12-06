import { describe, test, expect } from "vitest";
import dedent from "dedent";
import remarkMdxRemoveEsm from "remark-mdx-remove-esm";
import type { Plugin, PluggableList } from "unified";

import { compile } from "../src/lib/compile";
import { prepare } from "../src/lib/prepare";
import type { CompileOptions } from "../src/lib/types";

const source = dedent`
  import dependency from "./dependency.js"
  export const answer = 42

  # Hello
`;

async function compileSource(options?: CompileOptions): Promise<string> {
  const { vfile } = prepare(source);
  const { compiledSource } = await compile(vfile, options);

  return String(compiledSource);
}

function expectEsm(code: string, imports: boolean, exports: boolean): void {
  expect(code.includes("await import(")).toBe(imports);
  expect(code.includes("const answer = 42;")).toBe(exports);
  expect(code).toContain("Hello");
  expect(code).toContain("default: MDXContent");
}

describe("conditional ESM removal", () => {
  test.each([
    { name: "omitted options", options: undefined, imports: true, exports: true },
    { name: "empty options", options: {}, imports: true, exports: true },
    {
      name: "both disabled flags are false",
      options: { disableImports: false, disableExports: false },
      imports: true,
      exports: true,
    },
    {
      name: "only imports disabled",
      options: { disableImports: true },
      imports: false,
      exports: true,
    },
    {
      name: "only exports disabled",
      options: { disableExports: true },
      imports: true,
      exports: false,
    },
    {
      name: "both imports and exports disabled",
      options: { disableImports: true, disableExports: true },
      imports: false,
      exports: false,
    },
  ])("preserves mixed ESM semantics: $name", async ({ options, imports, exports }) => {
    expectEsm(await compileSource(options), imports, exports);
  });

  test.each([undefined, false])(
    "preserves explicit user ESM removal when NMRC flags are %s",
    async (flag) => {
      const remarkPlugins: PluggableList = [[remarkMdxRemoveEsm, "export"]];

      expectEsm(
        await compileSource({
          disableImports: flag,
          disableExports: flag,
          mdxOptions: { remarkPlugins },
        }),
        true,
        false,
      );
    },
  );

  test("retains existing NMRC precedence when a disable flag is active", async () => {
    const remarkPlugins: PluggableList = [[remarkMdxRemoveEsm, "export"]];

    expectEsm(
      await compileSource({ disableImports: true, mdxOptions: { remarkPlugins } }),
      false,
      true,
    );

    // Registering NMRC's options must not change the caller's plugin configuration.
    expect(remarkPlugins).toEqual([[remarkMdxRemoveEsm, "export"]]);
    expectEsm(await compileSource({ mdxOptions: { remarkPlugins } }), true, false);
  });

  test("preserves custom plugin order, list immutability and compilation isolation", async () => {
    const calls: string[] = [];
    const first: Plugin = () => (tree) => {
      calls.push("first");
      expect(JSON.stringify(tree)).toContain('"type":"mdxjsEsm"');
    };
    const second: Plugin = () => (tree) => {
      calls.push("second");
      expect(JSON.stringify(tree)).toContain('"type":"mdxjsEsm"');
    };
    const remarkPlugins: PluggableList = [first, second];
    Object.freeze(remarkPlugins);
    const mdxOptions = { remarkPlugins };

    const initial = await compileSource({ mdxOptions });
    expectEsm(initial, true, true);
    expectEsm(
      await compileSource({ mdxOptions, disableImports: true, disableExports: true }),
      false,
      false,
    );
    expect(await compileSource({ mdxOptions })).toBe(initial);

    expect(calls).toEqual(["first", "second", "first", "second", "first", "second"]);
    expect(remarkPlugins).toEqual([first, second]);
  });
});
