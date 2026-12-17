# MR23 — CAST consolidation

**Status:** Implementation candidate; full local regression gate pending. Performance/memory audit deferred to after MR24.

## Decisions and implementation

- MR23B: remove the JSX host whitelist. Traverse children of all nodes, including arbitrary HTML and custom components and raw uses with authored bodies. Expand only eligible empty-body raw default flow JSX; preserve inline JSX and authored bodies. Strip ESM from analysis snapshots at all traversed levels.
- MR23C: remove root and child layout exclusion and layout detection. A layout does not prevent static mdast composition. Deferred capture errors still surface only for the root or contributing child snapshots, and child execution errors keep precedence.
- MR23D: remove the composed Unified processor. `routeComposedPlugins` keeps the ordinary list's native registration semantics and collects enabled wrapped occurrences in order, including nested presets. Settings are ignored in the composed phase. Each tuple is independent: false skips that occurrence, true becomes undefined, no inherited options, deduplication or merging. Options are passed by reference; ordinary Unified registration can still mutate shared option objects. Attachers initialize once per composed occurrence, with no processor context; those returning no transformer are ignored. `transform` from `unified-ast-transform@1.0.0` executes the resulting same-type remark transformers on the assembled mdast and fresh analysis VFile. Final VFile data and messages are committed as previously; metadata precedence and root scope integration remain unchanged.
- MR23E: README, SCF guide, current specification, active architecture contract, roadmap, status and research index updated. Historical reports retained.
- MR23F: regression tests adapted to the new contract, plus tests for duplicate order, nested presets, ordinary option merging, context-dependent attacher failure, tree/VFile replacements, traversal of arbitrary JSX containers, and dependency isolation. No performance measurements now.

No HAST composition, recma composition, public API additions, MRF/SCF evaluator or compiler changes, version bump or changes to other worktrees. The root/child identity contract and the three existing observers remain unchanged. The new utility's runtime import is confined to the existing lazy CAST engine.

## Dependency installation

Apply this ZIP from the experimental worktree root, then run:

```sh
npm install --save-exact unified-ast-transform@1.0.0
```

The manifest and lockfile are deliberately excluded to retain the maintainer's current versions and npm-generated integrity information. Keep the existing `mdast-util-compose@1.1.0`. NMRC has no direct Unified runtime imports after this change. Keep the explicit `unified` install dependency for public declaration resolution; the package is also a transitive dependency of MDX and the transformer utility. Do not rely on hoisting for declarations. No claim is made that Unified is absent from the overall installed graph.

## Verification performed

- Reconstructed the source tree using the available MR18D–MR22 ZIPs; local formatting changes and other subsequent local edits are not available.
- Inspected the public GitHub `ipikuka/unified-ast-transform` main `package.json` (1.0.0), `src/index.js` and README, confirming the `transform(tree, file, transformers)` API and dependencies. npm tarball installation was not possible because registry DNS resolution returned `EAI_AGAIN`.
- Used available TypeScript 5.8.3 for syntax/transpilation of all 83 source/test TS/TSX files. This is not a full typecheck or type-coverage run.
- Checked static imports in emitted JS: no direct `unified` runtime import in NMRC, and both composition and transformation utilities reachable only through the lazy CAST engine, not the static entry graphs.
- Executed the actual transpiled router in isolation on Node 22.16.0. Confirmed nested preset order, disabled/true tuples, independent repeats, unchanged ordinary list, option identity, marker errors and activation. No real compiler or utility execution is claimed by this probe.
- No full build, Prettier, lint, Vitest, type coverage, V8 coverage, React 18/19 or installed Next.js validation: dependencies are not installed, registry DNS failed, and the available Node version is below the project's declared floor. Run the local gates below. Performance and Next.js consumer work remain deferred.

## Maintainer regression gate

```sh
npm run prettier
npm run build
npx tsc --noEmit
npm run test-coverage
npm run lint
npm run test:react18
git diff --check
```

Review the diff, particularly if docs or tests have been edited since MR22. No coverage thresholds were changed. The MR21 manual fix in `test.scf-format.spec.tsx` is untouched. MR23 acceptance follows successful local regression verification; then discuss MR24 Composed HAST.
