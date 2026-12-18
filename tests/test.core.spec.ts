import { test } from "vitest";

import assert from "node:assert/strict";

test("should expose the public apis", async function () {
  assert.deepEqual(Object.keys(await import("../src/csr")).sort(), [
    "MDXClient",
    "MDXClientAsync",
    "MDXClientLazy",
    "MDXProvider",
    "hydrate",
    "hydrateAsync",
    "hydrateLazy",
    "useMDXComponents",
  ]);

  assert.deepEqual(Object.keys(await import("../src/csr/serialize.js")).sort(), ["serialize"]);

  assert.deepEqual(Object.keys(await import("../src/rsc")).sort(), [
    "MDXRemote",
    "evaluate",
    "getNodeDocumentId",
    "getSourceZone",
    "operateInComposedAst",
    "operateOnlyInComposedAst",
  ]);

  assert.deepEqual(Object.keys(await import("../src/utils")).sort(), ["getFrontmatter"]);
});
