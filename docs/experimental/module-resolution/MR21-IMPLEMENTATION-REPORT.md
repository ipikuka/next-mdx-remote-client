# MR21 — CAST Cloning and Safeguards Delegation

Status: implementation candidate, pending installed-package regression validation.
Baseline: supplied MR20 integration ZIP, layered over MR19 and MR18D source archives for static checks. Local changes made after MR20 are not available. The reported non-null assertion at the resolver lookup is removed in this patch.

## Changes

- Use `cloneMdast` from `mdast-util-compose@1.1.0` for the detached ordinary remark snapshot. Preserve capture timing, capture error wrapping/deferral, subsequent ESM filtering and compiler observation.
- Delete the NMRC-specific mdast cloning safety implementation, including `validateClone`, `types.isProxy`, prototype whitelists, descriptor/intrinsic checks, and local clone and cumulative expansion counters.
- Delegate occurrence cloning, expansion safeguards and aggregate metadata accounting to `composeMdast`. No explicit overrides of the utility's expansion defaults remain.
- Use the same registry keys to construct the source document lookup and the tree registry. The resolver's source ID is either undefined (root) or a registered source key under the utility contract. No non-null assertion or silent fallback to the root is required.
- Keep the public identity accessor bridge, wrapper semantics, lazy engine load and composed VFile processing unchanged.
- Keep `isDeepStrictEqual` and both existing ESTree `structuredClone` calls: these belong to cross-stage compiler reconciliation, which is intentionally out of scope until MR22. The direct Unified dependency also remains.

## Resource contract

| Limit                              | MR20                 | MR21 (approved utility contract)                     |
| ---------------------------------- | -------------------- | ---------------------------------------------------- |
| Source depth                       | 64                   | 100                                                  |
| Source occurrences, excluding root | 9,999                | 10,000                                               |
| Output AST nodes                   | 250,000              | 100,000                                              |
| NMRC total capture entries         | 250,000              | Removed                                              |
| Metadata clone safety              | NMRC and utility     | Utility only                                         |
| Aggregate clone entries            | NMRC-specific budget | Utility internal budget (approved 5,000,000 entries) |

Entry-count semantics are not necessarily identical between the old and new implementations. Limits constrain expansion complexity, not total memory usage. Detached snapshots still consume resources in addition to composition; the composition-wide budget is not a budget for the entire MDX compiler or all reached raw documents.

The package deliberately no longer promises Node-specific proxy rejection before any trap runs or rejection based on NMRC's old prototype whitelist. The utility's actual supported metadata contract applies.

## Regression changes

- Added a detached snapshot test: a later rehype transformer mutates the original mdast and its metadata, and the composed plugin must still receive the captured snapshot.
- Preserve unsafe getter, proxy, function, symbol and shared-memory capture failure tests, including deferred errors and unused import success. Remove assertions specific to NMRC's deleted prototype whitelist and the guarantee of no proxy trap calls.
- Update depth diagnostics and the source chain for the utility's default source depth of 100.
- Verify that two occurrences with 180,000 metadata entries each succeed despite exceeding the old NMRC budget, whereas 32 occurrences exceed the approved aggregate utility budget. Metadata is on the heading rather than the source root, so it contributes to the output. Capture itself must not fail in this aggregate case.
- Existing compiler reconciliation assertions remain unchanged.

## Verification performed

- 83 source and test TS/TSX files: TypeScript transpilation with syntax diagnostics passed (not a semantic type check).
- Static import graph: the utility is directly imported only by the lazy CAST engine, not by the standard RSC, MRF, inactive SCF, CSR or serialize static graphs.
- Compared source functions and observer bodies against MR20: cross-stage use-site detection, ESM filtering, later observers and composed VFile finish code are unchanged.
- Verified removal of the local mdast validator and explicit expansion limit options.
- Source size: `composed-ast.ts` 465 -> 369 lines (-96, approximately 20.6%), measured on the archived source before local formatting.

## Pending validation and application

The exact installed v1.1.0 package could not be fetched in this environment (npm registry DNS EAI_AGAIN; public GitHub and npm pages inaccessible). The implementation is based on the maintainer-approved `cloneMdast` and aggregate budget contract, not an independently verified copy of the v1.1.0 implementation. Check the actual package exports, structural cloning behavior (including shared structural references), diagnostics, aggregate accounting and test duration during local validation.

Apply the ZIP in the experimental NMRC worktree and run `npm install --save-exact mdast-util-compose@1.1.0`. The ZIP omits package.json and package-lock.json so npm can update the existing manifests without overwriting unrelated local changes. NMRC version, Vitest version, thresholds, other branches and worktrees are unchanged.

Run `npm run prettier`, `npm run build`, `npx tsc --noEmit`, targeted CAST/SCF tests, `npm run test-coverage`, `npm run lint`, `npm run test:react18`, and `git diff --check`. Build, semantic type checking, Vitest, type coverage, V8 coverage, actual bundle checks and performance tests are not verified here. One new test is added relative to the MR20 archive. Do not treat this candidate as a verified release.
