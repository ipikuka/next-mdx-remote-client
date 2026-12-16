# MR22 — CAST Architecture Simplification

Baseline: MR21 cloning-delegation ZIP layered on the supplied MR18D/MR19/MR20 archives; user reports all MR21 checks green. No version or dependency changes. The user's local `test.scf-format.spec.tsx` mock typing fix is not overwritten.

## Contract and implementation

Final ordinary mdast (after ordinary remark transforms and internal ESM removal) is the authoritative source of CAST analysis. Capture with `cloneMdast`. Read default import names and canonical keys from captured ESM, then strip analysis ESM as before. `composeMdast` resolves eligible empty-body flow JSX directly from the per-document default import table; no position spans, duplicated candidate traversal, or later-stage verification. Retain the existing static grammar, transparent hosts, opaque layout behavior and deferred capture errors. Only raw documents prepared through the existing ordinary dependency lifecycle participate; if a downstream plugin eliminates an import and its source was not otherwise prepared, the use remains opaque. No extra compilation or execution. Root identity remains undefined; ordinary child identity and composed source identity remain registered before their respective plugins.

Removed CAST afterRehype/beforeRecma/afterRecma observers, defaultBinding callback, generated component/prelude snapshots, use-site span matching, order checks, and `node:util` import from the CAST engine. The compiler's own MRF provenance plugins and executable import rewriting remain intact. The only change in recma-module-resolution is removal of the CAST callback and its extraction code. VFile metadata integration, evaluator, activation, wrappers, and lazy import graph remain unchanged. HAST composition and new dependencies are out of scope.

`composed-ast.ts`: 369 -> 213 lines (156 fewer, 42.3%).

## Tests and limitations

Converted existing downstream rewrite tests to assert mdast-stage authority while retaining render assertions. Added three regression tests: final remark order/positionless occurrences, missing prepared snapshot after downstream import removal, and the existing opaque root layout rule. Copied occurrence regression now expects independent expanded nodes. Existing unrelated tests are unchanged.

- 83 TS/TSX files: TypeScript syntax/transpilation passed (not full type-checking).
- Static emitted import graph: utility remains confined to lazy CAST engine; MRF/SCF/CSR entry graphs do not statically reach it.
- Adapter probe with explicit test doubles: snapshot isolation, positionless repeated occurrences, ordinary/composed identity, missing snapshot, observer shape passed. This is not a real utility or compiler integration test.
- `git diff --check`: passed.
- npm registry lookup failed with EAI_AGAIN; dependencies are not installed here. Full build, ESLint, type coverage, V8 coverage, actual MDX runtime/React 18/19 suites, and performance remain unverified in this environment. Run locally before acceptance.

Expected test count: previous MR21 baseline + 3. No changes to thresholds or tool versions. No commit/push/publish to user repository.
