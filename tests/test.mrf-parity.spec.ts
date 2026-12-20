/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { hydrate, MDXClient, MDXClientLazy } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

const options = () => ({
  source: "---\ntitle: Hello\n---\n\nexport const answer = 42;\n\n# {frontmatter.title} {name}",
  options: { parseFrontmatter: true, scope: { name: "World" } },
});

it("preserves imports-free serialization, hydration and component output", async () => {
  const input = options();
  const stable = await serialize(input);
  const optedIn = await serialize({
    ...input,
    options: { ...input.options, enableModuleResolution: true },
  });
  if ("error" in stable) throw stable.error;
  if ("error" in optedIn) throw optedIn.error;
  expect(optedIn).toEqual(stable);

  const stableHydrated = hydrate(stable);
  const optedInHydrated = hydrate({ ...optedIn, modules: {} });
  expect(stableHydrated.error).toBeUndefined();
  expect(stableHydrated.mod).toEqual({ answer: 42 });
  expect(stableHydrated.mod.default).toBe(stableHydrated.content.type);
  expect(optedInHydrated.error).toBeUndefined();
  expect(optedInHydrated.mod).toEqual(stableHydrated.mod);
  expect(optedInHydrated.mod.default).toBe(optedInHydrated.content.type);
  expect(optedInHydrated.mod.answer).toBe(42);
  const html = renderToStaticMarkup(optedInHydrated.content);
  expect(html).toContain("Hello World");
  expect(html).toBe(renderToStaticMarkup(stableHydrated.content));
  expect(renderToStaticMarkup(createElement(MDXClient, { ...optedIn, modules: {} }))).toBe(
    html,
  );
  expect(renderToStaticMarkup(createElement(MDXClientLazy, { ...optedIn, modules: {} }))).toBe(
    renderToStaticMarkup(createElement(MDXClientLazy, stable)),
  );
});

it("preserves imports-free RSC evaluation", async () => {
  const input = options();
  const stable = await evaluate(input);
  const optedIn = await evaluate({
    ...input,
    options: { ...input.options, enableModuleResolution: true, modules: {} },
  });
  expect(stable.error).toBeUndefined();
  expect(optedIn.error).toBeUndefined();
  expect(stable.mod).toEqual({ answer: 42 });
  expect(stable.mod.default).toBe(stable.content.type);
  expect(optedIn.mod).toEqual(stable.mod);
  expect(optedIn.mod.default).toBe(optedIn.content.type);
  expect(optedIn.frontmatter).toEqual(stable.frontmatter);
  expect(renderToStaticMarkup(optedIn.content)).toBe(renderToStaticMarkup(stable.content));
});
