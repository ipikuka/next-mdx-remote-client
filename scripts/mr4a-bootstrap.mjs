/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const root = realpathSync(git("rev-parse", "--show-toplevel"));
assert.equal(realpathSync(process.cwd()), root, "Run from the new worktree root");
assert.equal(basename(root), "next-mdx-remote-client-experimental", "Wrong worktree directory");
assert.equal(git("branch", "--show-current"), "experimental", "Wrong branch");
assert.notEqual(
  git("rev-parse", "--git-dir"),
  git("rev-parse", "--git-common-dir"),
  "Use a linked worktree",
);
assert.equal(
  git("rev-parse", "HEAD"),
  git("rev-parse", "refs/tags/v3.0.0^{commit}"),
  "Expected the v3.0.0 baseline",
);
const ownFiles = new Set([
  "scripts/mr4a-bootstrap.mjs",
  "scripts/test-experimental-skeleton.mjs",
]);
for (const line of git("status", "--porcelain=v1", "--untracked-files=all")
  .split("\n")
  .filter(Boolean)) {
  assert(
    line.startsWith("?? ") && ownFiles.has(line.slice(3)),
    `Unexpected working tree change: ${line}`,
  );
}
for (const p of ownFiles) assert(existsSync(join(root, p)), `Missing patch file: ${p}`);
const pkgPath = join(root, "package.json");
const lockPath = join(root, "package-lock.json");
const oldPkg = readFileSync(pkgPath, "utf8");
const oldLock = readFileSync(lockPath, "utf8");
const pkg = JSON.parse(oldPkg);
const lock = JSON.parse(oldLock);
assert.equal(pkg.name, "next-mdx-remote-client");
assert.equal(pkg.version, "3.0.0");
assert.equal(lock.version, "3.0.0");
assert.equal(lock.packages?.[""]?.version, "3.0.0");
assert(!existsSync(join(root, "src/experimental")), "Experimental tree already exists");
const version = "3.1.0-beta.0";
const paths = {
  "./experimental/csr": "./dist/experimental/csr/index",
  "./experimental/serialize": "./dist/experimental/csr/serialize",
  "./experimental/rsc": "./dist/experimental/rsc/index",
};
for (const [key, stem] of Object.entries(paths)) {
  assert(!Object.hasOwn(pkg.exports, key), `Existing export: ${key}`);
  pkg.exports[key] = { types: `${stem}.d.ts`, import: `${stem}.js`, default: `${stem}.js` };
}
pkg.version = version;
lock.version = version;
lock.packages[""].version = version;

// Copy only tracked source files from the clean v3.0.0 worktree. No runtime sharing.
const excluded = new Set(["csr/hydrateAsync.tsx", "csr/MDXClientAsync.tsx"]);
const files = git("ls-files", "src/csr", "src/rsc", "src/lib", "src/utils")
  .split("\n")
  .filter(Boolean);
const planned = new Map();
for (const file of files) {
  const relative = file.slice("src/".length);
  if (excluded.has(relative)) continue;
  assert(lstatSync(join(root, file)).isFile(), `Not a regular tracked file: ${file}`);
  planned.set(relative, readFileSync(join(root, file), "utf8"));
}
for (const p of [
  "csr/index.ts",
  "csr/types.ts",
  "csr/serialize.ts",
  "rsc/index.ts",
  "lib/function-cache.ts",
  "lib/mdx-types.ts",
]) {
  assert(planned.has(p), `Missing expected baseline source: ${p}`);
}
function removeExact(text, snippet) {
  assert.equal(text.split(snippet).length, 2, `Expected one occurrence: ${snippet}`);
  return text.replace(snippet, "");
}
let csr = planned.get("csr/index.ts");
for (const snippet of [
  'export { hydrateAsync } from "./hydrateAsync.js";\n',
  'export { MDXClientAsync } from "./MDXClientAsync.js";\n',
  "  // below are experimantal\n",
  "  HydrateAsyncProps,\n",
  "  HydrateAsyncOptions,\n",
  "  MDXClientAsyncProps,\n",
  "  MDXClientAsyncOptions,\n",
])
  csr = removeExact(csr, snippet);
planned.set("csr/index.ts", csr);
let types = planned.get("csr/types.ts");
const asyncStart = types.indexOf("export type HydrateAsyncProps");
assert(
  asyncStart >= 0 && types.includes("export type MDXClientAsyncOptions = HydrateAsyncOptions;"),
);
types = removeExact(
  types.slice(0, asyncStart).trimEnd() + "\n",
  "  RunOptions as OriginalRunOptions,\n",
);
planned.set(
  "csr/types.ts",
  types.replace(
    'import type {\n  CompileOptions as OriginalCompileOptions,\n} from "@mdx-js/mdx";',
    'import type { CompileOptions as OriginalCompileOptions } from "@mdx-js/mdx";',
  ),
);
// One global MDX JSX augmentation per TypeScript program; this is type-only,
// not a dependency on stable compiler, runtime, lifecycle or cache code.
const mdxTypes = planned.get("lib/mdx-types.ts");
assert(mdxTypes.includes('declare module "mdx/types.js"'));
planned.set(
  "lib/mdx-types.ts",
  mdxTypes.slice(0, mdxTypes.indexOf("import * as React")) +
    "// Reuse only the existing ambient JSX type augmentation. No runtime import.\n" +
    'export type { MDXComponents, MDXContent, MDXProps, MDXModule } from "../../lib/mdx-types.js";\n',
);
for (const [p, text] of planned) {
  assert(
    !/from\s+["'][^"']*(?:hydrateAsync|MDXClientAsync)\.js["']/.test(text),
    `Unexpected async dependency: ${p}`,
  );
}
const experimental = join(root, "src/experimental");
let created = false;
try {
  mkdirSync(experimental);
  created = true;
  for (const [p, text] of planned) {
    const dest = join(experimental, p);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, text, { flag: "wx" });
  }
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + "\n");
} catch (err) {
  if (created) rmSync(experimental, { recursive: true, force: true });
  writeFileSync(pkgPath, oldPkg);
  writeFileSync(lockPath, oldLock);
  throw err;
}
console.log(
  `MR4A: ${planned.size} experimental source files, ${version}, three additive exports.`,
);
console.log(
  "No module resolution feature yet. No install, publish, commit, push or changes to other worktrees.",
);
