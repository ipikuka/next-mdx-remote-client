/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MDXClient } from "../../src/csr/index.js";
import { serialize } from "../../src/csr/serialize.js";
import type { Modules } from "../../src/lib/mrf/module-registry.js";
import { evaluate } from "../../src/rsc/index.js";

const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>);

/** Returns the content or the error message as HTML, the same in the three ways to run. */
async function run(source: string, modules: Modules): Promise<string> {
  const native = await evaluate({ source, options: { modules } });
  const strict = await evaluate({ source, options: { modules, disableNativeImports: true } });
  const mdxSource = await serialize({ source, options: { enableModuleResolution: true } });
  if ("error" in mdxSource) throw new Error("serialize failed");

  const results = [native, strict].map(({ content, error }) => html(error?.message ?? content));
  const onClient = html(
    <MDXClient {...mdxSource} modules={modules} onError={({ error }) => error.message} />,
  );

  expect(results).toEqual([onClient, onClient]);
  return onClient;
}

const dayjs = (date: string) => `on ${date}`;
const site = { name: "My blog" };
const logo = { src: "/logo.png", height: 40, width: 120 };

describe.each<[key: string, value: object, mdx: string, content: string, message: string]>([
  [
    "dayjs",
    dayjs,
    '{x("Monday")}',
    "on Monday",
    '[module resolution in mdx] Expected a preloaded namespace for "dayjs". Import it with "import * as X", or register { default: X } for a default import, { X } for a named import.',
  ],
  [
    "@/lib/site",
    site,
    "{x.name}",
    "My blog",
    '[module resolution in mdx] "default" is not registered for module "@/lib/site". If you imported it with "import X", use "import * as X", or register { default: X }.',
  ],
  [
    "@/assets/logo.png",
    logo,
    "{x.src}",
    "/logo.png",
    '[module resolution in mdx] "default" is not registered for module "@/assets/logo.png". If you imported it with "import X", use "import * as X", or register { default: X }.',
  ],
])("a default export of %s in modules", (key, value, mdx, content, message) => {
  const source = `import x from "${key}"\n\n${mdx}`;

  it("gives an error that tells how to register it", async () => {
    expect(await run(source, { [key]: value })).toBe(html(message));
  });

  it("works as { default: X }", async () => {
    expect(await run(source, { [key]: { default: value } })).toBe(content);
  });
});

it("tells how to register a named import", async () => {
  const source = 'import { format } from "date-fns"\n\n{format("Monday")}';

  expect(await run(source, { "date-fns": dayjs })).toBe(
    html(
      '[module resolution in mdx] Expected a preloaded namespace for "date-fns". Import it with "import * as X", or register { default: X } for a default import, { X } for a named import.',
    ),
  );
  expect(await run(source, { "date-fns": { format: dayjs } })).toBe("on Monday");
});

it("gives no hint for another missing export", async () => {
  const source = 'import { addDays } from "date-fns"\n\n{addDays}';

  expect(await run(source, { "date-fns": { format: dayjs } })).toBe(
    html('[module resolution in mdx] "addDays" is not registered for module "date-fns"'),
  );
});
