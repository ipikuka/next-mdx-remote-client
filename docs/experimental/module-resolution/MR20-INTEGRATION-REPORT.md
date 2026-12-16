# MR20 — Standalone AST composition integration

Status: implementation candidate; full local validation pending.

## Baseline and dependency

Reconstructed the source from the supplied MR18D archive and MR19 implementation, documentation and format-test ZIPs. Local changes made after those archives are not available. Preserve the maintainer's package version, dependency versions, Git state and other worktrees.

The upstream `mdast-util-compose` v1.0.0 Git tag was inspected:

- https://github.com/ipikuka/mdast-util-compose/blob/v1.0.0/src/index.js
- https://github.com/ipikuka/mdast-util-compose/blob/v1.0.0/src/clone.js

Its `composeMdast`, `getSourceId`, original-node resolver, `false` traversal boundary, and `maxDepth`, `maxOccurrences`, `maxNodes` options support the adapter. The npm registry was not reachable (EAI_AGAIN); the published tarball could not be installed or compared byte-for-byte against the tag. Install the exact release locally:

```sh
npm install --save-exact mdast-util-compose@1.0.0
```

This command updates the real package.json and package-lock.json without guessing integrity metadata. Neither file is overwritten by the ZIP. Keep `unified` as a direct runtime dependency: NMRC still owns the composed Unified processor.

## Implementation

- Replace the recursive occurrence assembly/cloning loop in the CAST engine with `composeMdast`. Supply captured roots, document-local verified source spans and the original opaque JSX traversal boundary. Remove ESM from detached snapshots only; keep compiler evidence and executable ASTs intact.
- Keep capture-time descriptor/proxy/shared-memory validation and native snapshot cloning. The utility's public API does not expose its clone validator, and its browser-compatible safety rules do not provide the established NMRC Node-specific proxy/prototype checks. The two operations occur at different lifecycle stages: capture during ordinary compilation; composition after child execution. Preserve deferred capture errors, child failure priority and the existing cumulative metadata budget. Unused errored captures must not fail analysis.
- Keep the existing effective ceilings: 64 source levels, 9,999 child expansions (formerly 10,000 including root), cumulative 250,000 captured entries, with an explicit 250,000 output-node ceiling. Package defaults and internal validation remain independent. Package errors retain their diagnostic within the NMRC CAST prefix.
- Root-origin ordinary mdast, ordinary hast and composed mdast nodes have undefined document identity. Child identity remains the exact resolved registry key. The root URL/path remains usable for module resolution and capture diagnostics. Copy the utility's output source associations into the existing private NMRC WeakMap before plugins run. This avoids an eager dependency in the public accessor or exposing IDs of unrelated standalone compositions. No new public exports, no changes to MRF/SCF dispatch, raw preparation, compiler observers, plugin routing or scope/metadata transfer.
- The utility is imported only by the lazily loaded CAST engine. The existing SCF and CAST activation boundaries remain unchanged.

## Size and trade-off

The previous local recursive assembly is removed. The adapter, ESM filtering, error handling and identity bridge retain integration-specific behavior. The engine does not become smaller by raw line count in this first integration: 432 lines in the MR19 archive versus 465 lines in this candidate (before local formatting). Capture-time safety validation remains local for behavioral parity. Do not claim a net size or performance improvement until measured. Further reducing capture code would require a supported detached-clone API or a deliberate change to the existing capture safety contract; neither is included in MR20. The independent utility now owns the general composition algorithm rather than NMRC.

## Regression tests

Existing assertions are preserved except for intentional changes to root identity and the delegated depth diagnostic. Extend the current activation test to track actual utility module loading; compare the two public identity accessors on composed nodes; check repeated shared structural nodes, root capture error labels, and absence of the utility from non-CAST dependency graphs. The existing eight format tests retain their behavior except for the intentional root identity change. No coverage thresholds, Vitest version or configuration changes.

## Verification performed

- Global TypeScript syntax/transpilation diagnostics: 83 TS/TSX files passed. This was not a semantic typecheck against installed dependencies.
- Transpiled static dependency graph: the standalone utility is imported by the lazy CAST engine only; six inactive entry graphs do not reach it.
- Isolated adapter probe with an explicitly independent test double for the documented utility API: nested/repeated source mapping, opaque subtree, ESM filtering, identity, deferred capture error and cumulative metadata budget passed. This is not a test of the published package.
- npm registry access failed (EAI_AGAIN), and the environment lacks the installed project dependencies and supported Node version. No full build/type coverage/Vitest/V8/React matrix, actual package runtime, performance/memory or production bundler result is claimed.

## Maintainer validation

```sh
npm install --save-exact mdast-util-compose@1.0.0
npm run prettier
npm run build
npx tsc --noEmit
npx vitest run tests/test.mrf-composed-ast.spec.tsx tests/test.scf-activation.spec.tsx tests/test.scf-format.spec.tsx tests/test.mrf-isolation.spec.ts
npm run test-coverage
npm run lint
npm run test:react18
git diff --check
```

Expected full suite count is 487 if the 485-test MR19+format baseline is retained (two additional tests). Actual output and 100% coverage must be confirmed locally. Prior MR18E recma snapshot and classic JSX questions remain separate. Next.js packed Webpack/Turbopack, performance and retained-memory verification are pending. No version, commit, push or publish performed.
