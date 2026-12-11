# Staged roadmap and validation gates

See [STATUS.md](STATUS.md) for the latest accepted milestone and the next stage. Completed stage rows record their original scope. Apply the proportional validation and milestone workflow in [AGENTS.md](../../../AGENTS.md).

| Stage | Deliverable | Gate |
|---|---|---|
| MR4B | Internal compiler plugins, specifier/baseUrl decisions, artifact format, generated identifier policy | Real TypeScript compiler tests, authored await retained, import/re-export shapes, no-import parity, stable tree untouched. If runtime wiring needed for a test, stage narrowly scoped internal stub or test harness only; no production fake. |
| MR4C | Optional modules types and runtime wiring RSC/CSR, sync static and preloaded dynamic lookup | Real experimental APIs execute preloaded modules, exact/relative keys, no fallback, original refs, invalid inputs/errors, optional modules, serialization shape unchanged. |
| MR4D | Lifecycle/cache/isolation and regression tests | Full build/type coverage/tsc/lint/test, cache and rerender/lazy parity, stable import graph, no Node/compiler in CSR, independent cache. |
| MR4E | Local pack and artifact inspection | `3.1.0-beta.0` tarball installs cleanly, three exports and stable exports present, no internal research artifacts shipped. |
| MR5A–F | Next.js/Turbopack consumer with an installed tarball | Basic and relative imports, canonical URLs, real image namespaces, public URLs, eager asset discovery, and media/import-rewrite plugin compatibility. See STATUS for the scenarios and the environments exercised. |
| MR5G.1 | MDX-to-MDX imports with consumer-only `@next/mdx` | NMRC compiles the remote document. The bundler compiles imported local MDX namespaces. Verify default and named exports, relative and nested imports, layouts, props and component providers. |
| MR5G.2 | Loader-free MDX-to-MDX imports via experimental `evaluate().mod` | Test namespace preparation using the current NMRC compiler and runtime without `@next/mdx` or another loader. |
| MR5G.3A | Experimental MDX module object | Return the compiled default component with named exports and preserve the existing rendered element. Verify direct reuse in the loader-free consumer. |
| MR5G.3B | Compiler dependency collection | Collect canonical static registry keys from the existing compiler transform. |
| MR5G.3C | Internal automatic MDX preparation | Verify per-document `baseUrl`, shared compiler options, reachability, identity and cycles. Document CSR limitations. |
| MR5G.4 | Direct `@mdx-js/loader` integration with Turbopack | Compare a consumer-configured loader rule with the `@next/mdx` baseline. |
| MR5G.5 | Compare MDX module preparation approaches | Review architecture, developer experience, cost model and plugin compatibility from existing results. Measurements belong to MR7. |
| MR5G.6 | Unified RSC `modules` and automatic MDX preparation | Accept raw MDX strings by canonical URL alongside preloaded namespaces. Preserve the namespace-only CSR and runtime contracts. Verify mixed registry values with the newly packed consumer. |
| MR5H | Consumer discovery of raw MDX sources | Populate experimental RSC `modules` with discovered source text keyed by canonical URL. Verify nested imports and pickup of a new source without a manual registry entry. Keep discovery in the application and use the existing preparation API. |
| MR6 | Asset discovery and MDX/plugin composability | Address remaining interaction gaps between discovered MDX, asset namespaces and the verified media/import-rewrite plugins. Reuse MR5 evidence for recursion, duplicate asset names, new assets, metadata, public URLs and plugin behavior. Exercise only combinations or regressions that prior evidence does not cover. |
| MR6.1A | Experimental compiler architecture and code quality | Centralize plugin composition, separate the three compiler passes and keep the artifact and runtime contracts intact. Run the required production quality gates using existing tests. |
| MR6.1B | Experimental code quality and optimization audit | Separate safe cleanup from changes that require measurement and from existing behavior that needs to be preserved. |
| MR6.1C | Safe experimental code cleanup | Strengthen CSR isolation coverage and remove unused code and redundant typing without changing behavior. Run the required production quality gates. |
| MR7 | Benchmark and performance/memory audit | Stable unchanged; experimental cost separately measured; no leak or registry retention. |
| MR7G.2 | Lazy resolver and targeted final compiler pass simplification | Eliminate artifact metadata and condition proof-dependent final recma work. Validate correctness under the existing production gates. |
| MR7G.3 | Matched compiler benchmarks | Compare MR6.1C, the A-only build and the final MR7G.2 build with the same targeted compiler workloads and compatible harness. |
| MR8 | Limited experimental README and final validation | Document verified behavior and CSR limits without rewriting stable examples. Consider a production example that discovers only reusable MDX partials and passes the root document directly. Meet required final quality gates and reuse applicable accepted checks. Publishing and release decisions stay with the maintainer. |

## Deferred research

- B01 covers on-demand loaders, including potential client-side loading. A custom loader also remains a research option and requires a separate decision.
- B02 covers a possible shared core after maturity, subject to maintainer approval.
- AST-based MDX composition remains a standalone Unified plugin research idea outside NMRC implementation stages. The historical B03 benchmark item is scheduled as MR7.

## Test priorities

Compiler: default, named, aliased, namespace, combined, side-effect imports; re-exports/default layout, export-star with upstream limits; bare/scoped/subpath without baseUrl, aliases, node/absolute URL; relative with/without base, nested paths, protocol-relative and root policy, literal/computed dynamic specifiers; import.meta.url coexistence; disableImports/disableExports; no-import parity; authored top-level and nested awaits; plugin-generated awaits without source positions; late raw imports, cloned/mutated nodes, legitimate recma asset replacement; upstream helper and generated AST binding collisions. Use actual MDX compiler, not just archived AST replay. Keep diagnostics/source positions meaningful.

Runtime: own keys incl. `__proto__`, `constructor`, `toString`; empty/absent registry; missing module; namespace identity, real callable then export, proxy without enumeration/then access; reject loader/Promise misuse without invoking it; dynamic rejection and coercion; lazy resolver creation and runtime scope integrity; same function different registry, concurrent requests; no extra module cache. React: unrelated rerenders and components change, registry changes, scope/frontmatter changes, lazy cancellation, imported layout, error boundaries, RSC references/hydration. Inspect actual v3 implementation and preserve its lifecycle. Do not loosen tests for compatibility.

For production implementation milestones, run targeted tests followed by the required build, strict TypeScript, ESLint, full regression and 100% type-coverage gates in AGENTS.md. The full suite includes `tests/test.experimental-module-isolation.spec.ts`, which checks stable export parity, isolation of emitted graphs and exclusion of compiler and Node dependencies from experimental CSR. Keep stable source, tests and workflows within their existing isolation boundary. Use read-only Git comparisons against the stable baseline when investigating a change or regression. Consumer-only and documentation-only stages use the validation scope defined in AGENTS.md.

## Two-root local pack workflow

Reuse the installed local tarball when it represents the package under test. When a new artifact is required, pack the successful build with `npm pack --pack-destination` into the authorized consumer's `artifacts/` directory, then install that tarball explicitly from `apps/next`. A stage suffix can distinguish artifacts with the same package version. Follow the filesystem, cache and approval rules in AGENTS.md. Consumer evidence uses the packed package, with no registry beta, `npm link` or source alias. Reserve package-content inspection, checksum or integrity checks, and file-by-file comparisons for a concrete risk, problem or explicit stage requirement. MR4E's inventory and checksums remain historical distribution evidence.

## Benchmark plan (MR7, formerly B03)

Use matched groups A (stable v3.0.0), B (beta stable paths), C (beta experimental with no imports), D (beta experimental with preloaded namespaces) and E (beta experimental RSC with automatic MDX preparation). Compare A/B for stable regression, C/D for registry overhead and D/E with equivalent rendered fixtures for the cost of preparing raw MDX. For E, report root evaluation separately from reachable-document compilation and execution where measurable, and cover nested and shared dependencies plus unused source entries. Measure latency and retained heap across repeated calls and concurrency without adding a cache or including discovery I/O in the preparation measurement.

Measure baseline costs for the audit candidates before selecting any optimization:

- AST traversals and allocations on imports-free and import-bearing documents, including optional scans in the final transform.
- Per-document Proxy and Map allocations and registry retention in nested or shared graphs, including exported dynamic import functions.
- Function-cache key and signature construction on cache hits, including representative scope sizes.
- Production CSR bundle contribution from the async function constructor and development JSX runtime, accounting for tree shaking.

Use the same machine, Node/React/compiler/dependency versions, fixtures, warmups, repetitions and production bundler settings. Report raw samples, median and spread. Preserve the planned compilation, function cache hit/miss and opt-out, repeated execution, concurrency, 1,000 rerenders, lazy timing, retained heap, minified/gzip size and browser graph measurements. Investigate meaningful stable regressions. Compare emitted bytes only when relevant to a concrete discrepancy. Benchmark under the authorized consumer root using the historical benchmark repository as a read-only reference. For the 10/100/1,000+ image corpus, measure build and startup time, server and client JS, emitted asset count, metadata and memory. Compare existing proxy or copy methods where practical. Keep stable React 18/19 checks where relevant and use the current stable framework for the experimental consumer.
