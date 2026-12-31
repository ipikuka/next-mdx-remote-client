/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Program } from "estree-jsx";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { hydrate, type Modules } from "../../src/csr/index.js";
import { serialize, type SerializeOptions } from "../../src/csr/serialize.js";
import { evaluate } from "../../src/rsc/index.js";

async function executeBoth(
  source: string,
  modules: Modules,
  mdxOptions?: SerializeOptions["mdxOptions"],
  disableNativeImports?: boolean,
) {
  const [serialized, rsc] = await Promise.all([
    serialize({ source, options: { enableModuleResolution: true, mdxOptions } }),
    evaluate({
      source,
      options: {
        modules,
        mdxOptions,
        disableNativeImports,
      },
    }),
  ]);
  // A missing binding must not prevent serialization.
  if ("error" in serialized) throw serialized.error;
  return { serialized, rsc, csr: hydrate({ ...serialized, modules }) };
}

const format = () => "2025-01-02";
const dateFns = { format };

it.each([
  ['import { addDays } from "date-fns";', "addDays"],
  ['import { addDays as shift } from "date-fns";', "addDays"],
  ['import { format, addDays } from "date-fns";', "addDays"],
  ['import formatter from "date-fns";', "default"],
  ['import formatter, { format } from "date-fns";', "default"],
  ['import formatter, * as dateFns from "date-fns";', "default"],
  ['export { addDays as shift } from "date-fns";', "addDays"],
  ['export { "not-a-binding" as missing } from "date-fns";', "not-a-binding"],
  ['export { default, format as formatDate } from "date-fns";', "default"],
  ['export { absentLayout as default } from "date-fns";', "absentLayout"],
  ['import { toString } from "date-fns";', "toString"],
])("checks %s even without rendering", async (source, name) => {
  const { rsc, csr } = await executeBoth(source, { "date-fns": dateFns });
  const hint =
    name === "default"
      ? '. If you imported it with "import X", use "import * as X", or register { default: X }.'
      : "";
  const message = `[module resolution in mdx] "${name}" is not registered for module "date-fns"${hint}`;
  for (const result of [rsc, csr]) {
    expect(result.error?.message).toBe(message);
    expect(result.mod).toEqual({});
  }
});

it("accepts named and default own exports with undefined values and keeps original names", async () => {
  const source = `import formatter, { format as formatDate, pending } from "date-fns";
export { formatter, formatDate, pending };
export { format as reexported } from "date-fns";

{formatDate()}`;
  const namespace = Object.defineProperty({ format, default: undefined }, "pending", {
    value: undefined,
  });
  Object.defineProperty(namespace, "unrequested", {
    enumerable: true,
    get() {
      throw new Error("An unrequested export was read");
    },
  });
  const { rsc, csr } = await executeBoth(source, { "date-fns": namespace });
  for (const result of [rsc, csr]) {
    expect(result.error).toBeUndefined();
    expect(result.mod).toMatchObject({
      formatter: undefined,
      pending: undefined,
      formatDate: format,
      reexported: format,
    });
    expect(renderToStaticMarkup(result.content)).toBe("2025-01-02");
  }
});

it("reports a missing exact module key before checking its bindings", async () => {
  const { rsc, csr } = await executeBoth(
    'import { enUS } from "date-fns/locale";',
    { "date-fns": dateFns },
    undefined,
    true,
  );
  for (const result of [rsc, csr]) {
    expect(result.error?.message).toBe(
      '[module resolution in mdx] Module "date-fns/locale" is not registered',
    );
  }
});

it("keeps namespace, side-effect, wildcard re-export and dynamic lookup behavior", async () => {
  const source = `import * as dateFns from "date-fns";
import "side-effect";
export * from "star";
export const missing = dateFns.addDays;
export { dateFns };
export const load = () => import("date-fns");
export const loadMissing = () => import("date-fns/locale");`;
  const { rsc, csr, serialized } = await executeBoth(
    source,
    { "date-fns": dateFns, "side-effect": {}, star: { flag: true } },
    undefined,
    true,
  );
  for (const key of ["date-fns", "side-effect", "star"]) {
    expect(serialized.compiledSource).toContain(`resolveStatic("${key}")`);
  }

  for (const result of [rsc, csr]) {
    expect(result.error).toBeUndefined();
    expect(result.mod.dateFns).toBe(dateFns);
    expect(result.mod.missing).toBeUndefined();
    expect(result.mod.flag).toBe(true);
    await expect((result.mod.load as () => Promise<unknown>)()).resolves.toBe(dateFns);
    await expect((result.mod.loadMissing as () => Promise<unknown>)()).rejects.toThrow(
      '[module resolution in mdx] Module "date-fns/locale" is not registered',
    );
  }
});

it("passes late import names to the same resolver without exposing authored Error bindings", async () => {
  const addImport = () => (tree: Program) => {
    tree.body.unshift({
      type: "ImportDeclaration",
      source: { type: "Literal", value: "date-fns" },
      attributes: [],
      specifiers: [
        { type: "ImportDefaultSpecifier", local: { type: "Identifier", name: "Error" } },
        { type: "ImportNamespaceSpecifier", local: { type: "Identifier", name: "namespace" } },
      ],
    });
  };

  const source = "export const selected = namespace;";
  const mdxOptions = { recmaPlugins: [addImport] };
  const missing = await executeBoth(source, { "date-fns": dateFns }, mdxOptions);
  const namespace = { format, default: undefined };
  const present = await executeBoth(source, { "date-fns": namespace }, mdxOptions);
  for (const result of [missing.rsc, missing.csr]) {
    expect(result.error?.message).toBe(
      '[module resolution in mdx] "default" is not registered for module "date-fns". If you imported it with "import X", use "import * as X", or register { default: X }.',
    );
  }

  for (const result of [present.rsc, present.csr]) {
    expect(result.error).toBeUndefined();
    expect(result.mod.selected).toBe(namespace);
  }
});

it("validates binding names on raw MDX namespaces and their nested dependencies in RSC", async () => {
  const baseUrl = "https://content.example/root.mdx";
  const childUrl = new URL("./child.mdx", baseUrl).href;
  const leafUrl = new URL("./leaf.mdx", baseUrl).href;
  const modules = {
    [childUrl]: 'export { title } from "./leaf.mdx";\n\n# Child',
    [leafUrl]: 'export const title = "Leaf";',
  };
  const options = { sources: modules, mdxOptions: { baseUrl } };
  const source = 'import Child, { title } from "./child.mdx";\nexport { title };\n\n<Child />';
  const present = await evaluate({ source, options });
  expect(present.error).toBeUndefined();
  expect(present.mod.title).toBe("Leaf");
  expect(renderToStaticMarkup(present.content)).toBe("<h1>Child</h1>");

  const missingChild = await evaluate({
    source: source.replaceAll("title", "absent"),
    options,
  });
  expect(missingChild.error?.message).toBe(
    `[module resolution in mdx] "absent" is not registered for module "${childUrl}"`,
  );
  const missingLeaf = await evaluate({
    source,
    options: { ...options, sources: { ...modules, [leafUrl]: "# Leaf" } },
  });
  expect(missingLeaf.error?.message).toBe(
    `[module resolution in mdx] "title" is not registered for module "${leafUrl}"`,
  );
});
