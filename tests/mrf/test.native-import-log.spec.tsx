/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import * as nodePath from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { evaluate, type EvaluateOptions } from "../../src/rsc/index.js";

vi.mock("../../src/lib/function-cache.js", async (original) => {
  const module = await original<typeof import("../../src/lib/function-cache.js")>();
  const { importFromHost } = createRequire(import.meta.url)(
    "../context/hybrid-host-loader.mjs",
  ) as {
    importFromHost: (key: string) => Promise<unknown>;
  };

  return {
    ...module,
    getConstructedFunction(...args: Parameters<typeof module.getConstructedFunction>) {
      if (args[2] === "return import(specifier);") return importFromHost;
      return module.getConstructedFunction(...args);
    },
  };
});

let log: MockInstance;
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
});

const local = (path: string) => new URL(path, import.meta.url).href;
const line = (key: string) =>
  `[next-mdx-remote-client] native import: "${key}" is not in "modules" or "sources", so Node.js loads it`;
const printed = () => log.mock.calls.map(([message]) => message as string);
const debugNativeImports = true;
const mdxOptions = { baseUrl: import.meta.url };

const run = async (source: string, options: EvaluateOptions = {}) => {
  const result = await evaluate({
    source,
    options: { mdxOptions, debugNativeImports, ...options },
  });
  return { ...result, html: result.error ? "" : renderToStaticMarkup(result.content) };
};

describe.each([
  ["no registry", {}],
  ["modules", { modules: {} }],
  ["compile-once", { sources: {} }],
  ["compile-per-occurrence", { sources: {}, sourcesCompilation: "compile-per-occurrence" }],
] satisfies [string, EvaluateOptions][])("debugNativeImports with %s", (_, feature) => {
  const source =
    'import { sep } from "node:path"\nimport { EOL } from "node:os"\nimport "../context/data.js"\n\n{typeof sep} {typeof EOL}';

  it("prints every natively loaded module and keeps the result", async () => {
    const { error, html } = await run(source, feature);
    expect(error).toBeUndefined();
    expect(html).toContain("string");
    expect(printed()).toEqual([
      line("node:path"),
      line("node:os"),
      line(local("../context/data.js")),
    ]);
  });

  it("prints nothing without the option", async () => {
    // Vitest cannot run the import() of standard MDX.
    if (!("modules" in feature) && !("sources" in feature)) return;
    for (const value of [undefined, false]) {
      const { error } = await run(source, { ...feature, debugNativeImports: value });
      expect(error).toBeUndefined();
    }

    expect(printed()).toEqual([]);
  });

  it("prints a module once for each evaluate call, also for dynamic imports", async () => {
    const twice =
      'import { sep } from "node:path"\nimport { join } from "node:path"\n\nexport const load = () => import("node:path")\n\n{sep}';
    const { mod, error } = await run(twice, feature);
    expect(error).toBeUndefined();
    await (mod.load as () => Promise<unknown>)();
    expect(printed()).toEqual([line("node:path")]);
    await run(twice, feature);
    expect(printed()).toHaveLength(2);
  });

  it("prints the module before its load error", async () => {
    const { error } = await run('import "nmrc-absent-package"', feature);
    expect(error).toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
    expect(printed()).toEqual([line("nmrc-absent-package")]);
  });

  it("prints nothing with disableImports", async () => {
    const { error } = await run('import "node:path"\n\nHi', {
      ...feature,
      disableImports: true,
    });
    expect(error).toBeUndefined();
    expect(printed()).toEqual([]);
  });
});

it("does not print registered modules", async () => {
  const { error } = await run(
    'import { sep } from "node:path"\nimport { EOL } from "node:os"\n\n{typeof sep} {typeof EOL}',
    { modules: { "node:path": nodePath } },
  );
  expect(error).toBeUndefined();
  expect(printed()).toEqual([line("node:os")]);
});

it.each(["compile-once", "compile-per-occurrence"] as const)(
  "prints the modules of imported documents once with %s",
  async (sourcesCompilation) => {
    const { error } = await run(
      'import A from "./a.mdx"\nimport B from "./b.mdx"\nimport "node:path"\n\n<A /> <A /> <B />',
      {
        sourcesCompilation,
        sources: {
          [local("./a.mdx")]: 'import { EOL } from "node:os"\n\n{typeof EOL}',
          [local("./b.mdx")]: 'import { EOL } from "node:os"\n\n{typeof EOL}',
        },
      },
    );
    expect(error).toBeUndefined();
    expect(printed().sort()).toEqual([line("node:os"), line("node:path")]);
  },
);

it("reports a missing module only as an error with disableNativeImportFallback", async () => {
  const { error } = await run('import "node:path"', {
    modules: {},
    disableNativeImportFallback: true,
  });
  expect(error?.message).toContain('Module "node:path" is not registered');
  expect(printed()).toEqual([]);
});

it("does not enable imports without a base URL", async () => {
  const { error } = await run('import "node:path"', { mdxOptions: {} });
  expect(error?.message).toContain("baseUrl");
  expect(printed()).toEqual([]);
});
