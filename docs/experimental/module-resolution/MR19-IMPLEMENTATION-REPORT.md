# MR19 — MRF / SCF / CAST architectural separation

**Status: implementation candidate; full validation pending.**

Reference: maintainer-approved revised architecture contract, MR18D source archive, and MR18E source audit. This report is not a claim of a green release. No user worktree, version, lockfile, dependency range, staging or publication was changed.

## Implementation

- MR19A: Adopted the revised contract and updated current specification, status, roadmap and research index. Historical contracts remain intact.
- MR19B: `modules` is the existing namespace-only type; `sources` is a separate raw string registry. Explicit flags default disabled. Omitted and empty registries are equivalent when enabled. Invalid combinations return existing evaluation error results. Duplicate own registry keys are rejected without reading their values.
- MR19C: Standard, MRF and SCF paths are independently orchestrated. SCF wins dispatch when both flags are enabled. The MRF evaluator no longer imports raw preparation. It retains static registry prefetch and the pre-lookup scope getter ordering. SCF alone uses native fallback for unregistered imports; with MRF also enabled, the MRF native-fallback policy applies. Existing synchronous `disableImports` behavior remains. Both paths reuse the existing compiler and runners.
- MR19D: The three CAST implementation modules move to `lib/source-composition`. Both approved wrappers replace the old target-based wrapper. SCF alone owns CAST capture and completion, and dynamically imports the engine only for effective registrations. Standard compilation no longer installs composition observers. The raw preparation file remains RSC-specific.
- MR19E: README, SCF guide (including CAST and both bundler discovery patterns), and active experimental specifications are updated. The supplied MR18D archive did not contain the current two public MRF guides. Revised MRF-only guide candidates were derived from the older beta.3 guide snapshots, not assumed to be the current files. The patch applies them only if the target is absent or matches that exact older snapshot. Newer files are preserved and reported as requiring reconciliation. The candidates include precompiled and independently evaluated namespaces; raw discovery now belongs in the SCF guide.
- MR19F: Existing test intentions are retained, except deliberately superseded beta API/activation/type assumptions. Tests migrate raw sources out of modules and add activation, conflicting-key, native fallback, alias identity and dependency boundary cases. Independent source-only checks passed as described below; full regression and performance validation is pending.
- MR19G: Consumer migration is specified below; consumer projects were not changed.

## Explicit decisions and remaining risks

The previous raw preparation required a valid root base for reached raw dependencies and canonical URL keys. The revised contract permits exact bare/alias source keys. This candidate preserves the root-base requirement and canonical absolute URL validation; for a bare/alias child its base URL is the configured root base, and its CAST identity is the exact source key. Relative child imports therefore require an appropriate logical document location. No second canonicalization or resolver was introduced. Dynamic-only raw sources fail without reading their raw-value getter; statically prepared sources can be reused dynamically. Registry-only namespace errors retain the MRF diagnostic prefix, raw preparation errors use the SCF prefix.

The preloaded-only evaluator retains the shallow scope read before static prefetch to preserve existing getter ordering. Its timing and complete regression behavior must be checked in the full suite. CAST engine changes are limited to relocation and explicit source-key identity; the MR18E recma snapshot safety (E1) and classic JSX runtime expansion (E2) findings are not resolved by this architectural separation. No claim that those paths are fixed.

The lightweight routing and identity exports remain reachable from the public RSC entry point. Conditional imports isolate runtime loading, not necessarily production bundle emission. No new entry point was introduced. Webpack/Turbopack chunk verification remains necessary.

## Actual verification

Environment: Node 22.16.0, npm 10.9.2, global TypeScript 5.8.3. The project requires a newer Node and uses its locked TypeScript 6.0.3 range. Source archive lacks installed dependencies and the referenced `vitest-setup-tests.js`. Online registry resolution returned EAI_AGAIN; `npm ci --offline --ignore-scripts --no-audit --no-fund` failed with ENOTCACHED for zwitch 2.0.4.

- Source syntax: 82 TS/TSX files parsed without diagnostics. Production sources transpiled without syntax/transpilation errors. This is **not** semantic type checking.
- Static and dynamic internal import graphs of emitted probe JS: no SCF/CAST in MRF evaluator, CSR entry or serialize. Static RSC entry graph excludes both opt-in evaluators, raw preparation and CAST engine. Static SCF graph includes raw preparation, excludes CAST engine and the MRF evaluator.
- Actual dependency preparation function with a stub document evaluator: shared namespace identity, scope snapshot, order, alias base, getter counts, dynamic-only rejection and root cycle passed.
- Actual wrapper routing and node identity utilities: option reference, ordinary/composed placement, inactive and invalid registration, identity retention passed.

Reproduction: `node archive/mr19-probes/mr19-source-probes.cjs` after dependencies are installed (or specify `TYPESCRIPT_PATH` to use an available TypeScript). The recorded probe log is included. These are isolated probes, not full MDX/Unified/React integration or production bundler measurements.

## Maintainer validation gates

Use the existing local Node and dependencies. Run `npm run format`, `npm run build`, `npx tsc --noEmit`, `npm test`, `npm run test-coverage`, `npm run test:react18`, and `git diff --check`. Preserve the existing 100% type and V8 coverage targets, test inputs and Vitest versions. Review any newly uncovered paths rather than lowering thresholds. Verify the packed Node 22/24 and React 18/19 matrix including react-server. Compare inactive, MRF-only, SCF-only, combined and CAST-active runtime, performance, concurrency and heap retention with beta.4. Independently test MR18E E1/E2. These gates were not run here; formatting may need local correction.

## Next.js consumer migration (MR19G)

Use the existing latest-stable consumer application and a locally packed candidate. Do not publish just to test. `/precompiled` and `/evaluated`: supply namespaces with `enableModuleResolution: true`. `/raw` and `/raw-glob`: put raw strings in `sources`, set `enableSourceComposition: true`, leave MRF off unless actual preloaded namespaces are supplied. `/checks`: split mixed registries; enable both only when needed. For CAST, also enable SCF and CAST and replace old wrappers with `operateInComposedAst` or `operateOnlyInComposedAst`. Test canonical URL and bare/alias keys, scopes, layouts, shared dependencies, native fallback, invalid flags, and no duplicate source initialization. Run development, production, streaming/hydration, both Webpack and Turbopack, and published companion plugin TOC/heading ID integration. Check actual module graphs and lazy chunks, not only runtime dispatch. No consumer execution is claimed here.

## Acceptance

The patch is ready for maintainer application and local verification, not release acceptance. Resolve any local failures and public-guide drift before closing MR19. Version and Git decisions remain maintainer-owned.
