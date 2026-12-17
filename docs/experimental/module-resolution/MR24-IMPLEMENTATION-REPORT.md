# MR24 — Composed HAST integration

## Scope

MR23 local checks were confirmed by the maintainer. MR24 extends the existing CAST feature to `rehypePlugins`, without new public flags, wrappers, entry points, recma analysis, executable projection, or cross-stage reconciliation. MR25 owns performance and production Next.js consumer validation.

## Implementation

- RSC dispatch routes both remark and rehype lists, preserving ordinary registration and independent composed registration semantics. Disabled registrations are still unwrapped when CAST is inactive. Recma and non-RSC attachment sites remain unsupported.
- A single small internal stage lifecycle, used for mdast and HAST, captures detached final ordinary trees, builds a default-import table from that same AST's ESM nodes, strips analysis ESM, and delegates assembly and source identity to the corresponding utility. HAST source mapping does not depend on mdast capture or occurrence positions. Both stages expand only eligible empty-body default flow JSX referring to prepared raw sources; inline JSX and authored body occurrences stay opaque but traversal continues.
- `afterRehype` is installed after user rehype plugins and before MRF's existing provenance hook. MRF executable import provenance and recma remain unchanged. Ordinary identity registration remains available on both AST types whenever CAST is effectively active. The new capture hooks are optional and installed only for the active stage.
- `mdast-util-compose` and `hast-util-compose` are dynamically loaded independently; neither is loaded on an inactive stage. `unified-ast-transform` remains behind the lazy CAST boundary. No direct Unified runtime import is added. Type dependencies remain unchanged.
- After ordinary root compilation and dependency preparation/execution, composed remark runs before composed rehype when both are active. Their trees are independently assembled from their own snapshots. A fresh root-facing VFile enters the first active stage; the actual final VFile (including a replacement) flows to the next stage. Only the last VFile's data and messages are committed on success; replacement may discard earlier data/messages. A second-stage failure prevents composed metadata commit; no rollback of transformer side effects or previously executed ordinary work is attempted.
- Root identity remains undefined; raw child identity remains the canonical registry key. Repeated occurrences are independent. Capture failures are deferred to use within each stage. No new safeguards or AST framework.

## Verification

The MR23 archive was reconstructed from the available MR18D–MR23 patch archives; the maintainer's subsequent local formatting changes are not available here. The `hast-util-compose` public repository README, package metadata (version 1.0.0), and source were inspected to confirm the exported clone, compose and identity APIs and compatible resolver shape. The published tarball was not installed: npm registry access failed with EAI_AGAIN. The local Node version is 22.16.0, below the NMRC minimum 22.18.0. Global TypeScript 5.8.3 was used for offline syntax/transpilation only, not a production build.

Actual offline checks:

- Syntax/transpilation of 84 TS/TSX files passed, with no syntax diagnostics.
- Static emitted import graph checks passed (inactive RSC/SCF/MRF paths, CSR graph, separate dynamic composition imports and no direct Unified runtime import in CAST).
- An isolated probe executing the transpiled NMRC stage and routing code passed HAST-only loading, canonical source mapping, repeated occurrences, identity, detached snapshots, dual-stage VFile replacement and deferred capture failure. This probe used test doubles for external composition/transform/VFile packages; it is not an MDX compiler or published-package integration test.
- Added eight HAST regression tests plus HAST-only activation checks in the existing SCF activation test and updated unsupported attachment-site assertions. Tests cover final HAST IDs, repeated/nested sources, identity, isolated mutation, stage-specific activation/capture, replacement VFile forwarding, registration, final rehype occurrence mapping, deferred capture errors, and second-stage failure before metadata commit. These tests have not been executed against actual dependencies here.
- No full build, strict TypeScript project check, Prettier, ESLint, Vitest, React 18/19, type coverage, or V8 coverage results are claimed. Run all local quality gates before accepting MR24. No thresholds, versions, package scripts, or other worktrees were changed.

## Apply

The ZIP contains only changed and new root-relative project files. Install `hast-util-compose@1.0.0` as a regular exact dependency so npm updates the local package and lock file. No package.json or package-lock.json from an older archive is included. Run `npm run prettier`, `npm run build`, `npx tsc --noEmit`, `npm run test-coverage`, `npm run lint`, `npm run test:react18`, and `git diff --check`. Inspect the diff against the actual local MR23 checkout. MR25 performance/memory and packed Next.js Webpack/Turbopack integration remain deferred.
