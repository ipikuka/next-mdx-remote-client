# Staged roadmap and validation gates

See [STATUS.md](STATUS.md) for the latest accepted milestone and the next stage. Completed stage rows record their original scope. Apply the proportional validation and milestone workflow in [AGENTS.md](../../../AGENTS.md).

| Stage   | Deliverable                                                                                          | Gate                                                                                                                                                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MR4B    | Internal compiler plugins, specifier/baseUrl decisions, artifact format, generated identifier policy | Real TypeScript compiler tests, authored await retained, import/re-export shapes, no-import parity, stable tree untouched. If runtime wiring needed for a test, stage narrowly scoped internal stub or test harness only; no production fake.                                                                            |
| MR4C    | Optional modules types and runtime wiring RSC/CSR, sync static and preloaded dynamic lookup          | Real experimental APIs execute preloaded modules, exact/relative keys, no fallback, original refs, invalid inputs/errors, optional modules, serialization shape unchanged.                                                                                                                                               |
| MR4D    | Lifecycle/cache/isolation and regression tests                                                       | Full build/type coverage/tsc/lint/test, cache and rerender/lazy parity, stable import graph, no Node/compiler in CSR, independent cache.                                                                                                                                                                                 |
| MR4E    | Local pack and artifact inspection                                                                   | `3.1.0-beta.0` tarball installs cleanly, three exports and stable exports present, no internal research artifacts shipped.                                                                                                                                                                                               |
| MR5A–F  | Next.js/Turbopack consumer with an installed tarball                                                 | Basic and relative imports, canonical URLs, real image namespaces, public URLs, eager asset discovery, and media/import-rewrite plugin compatibility. See STATUS for the scenarios and the environments exercised.                                                                                                       |
| MR5G.1  | MDX-to-MDX imports with consumer-only `@next/mdx`                                                    | NMRC compiles the remote document. The bundler compiles imported local MDX namespaces. Verify default and named exports, relative and nested imports, layouts, props and component providers.                                                                                                                            |
| MR5G.2  | Loader-free MDX-to-MDX imports via experimental `evaluate().mod`                                     | Test namespace preparation using the current NMRC compiler and runtime without `@next/mdx` or another loader.                                                                                                                                                                                                            |
| MR5G.3A | Experimental MDX module object                                                                       | Return the compiled default component with named exports and preserve the existing rendered element. Verify direct reuse in the loader-free consumer.                                                                                                                                                                    |
| MR5G.3B | Compiler dependency collection                                                                       | Collect canonical static registry keys from the existing compiler transform.                                                                                                                                                                                                                                             |
| MR5G.3C | Internal automatic MDX preparation                                                                   | Verify per-document `baseUrl`, shared compiler options, reachability, identity and cycles. Document CSR limitations.                                                                                                                                                                                                     |
| MR5G.4  | Direct `@mdx-js/loader` integration with Turbopack                                                   | Compare a consumer-configured loader rule with the `@next/mdx` baseline.                                                                                                                                                                                                                                                 |
| MR5G.5  | Compare MDX module preparation approaches                                                            | Review architecture, developer experience, cost model and plugin compatibility from existing results. Measurements belong to MR7.                                                                                                                                                                                        |
| MR5G.6  | Unified RSC `modules` and automatic MDX preparation                                                  | Accept raw MDX strings by canonical URL alongside preloaded namespaces. Preserve the namespace-only CSR and runtime contracts. Verify mixed registry values with the newly packed consumer.                                                                                                                              |
| MR5H    | Consumer discovery of raw MDX sources                                                                | Populate experimental RSC `modules` with discovered source text keyed by canonical URL. Verify nested imports and pickup of a new source without a manual registry entry. Keep discovery in the application and use the existing preparation API.                                                                        |
| MR6     | Asset discovery and MDX/plugin composability                                                         | Address remaining interaction gaps between discovered MDX, asset namespaces and the verified media/import-rewrite plugins. Reuse MR5 evidence for recursion, duplicate asset names, new assets, metadata, public URLs and plugin behavior. Exercise only combinations or regressions that prior evidence does not cover. |
| MR6.1A  | Experimental compiler architecture and code quality                                                  | Centralize plugin composition, separate the three compiler passes and keep the artifact and runtime contracts intact. Run the required production quality gates using existing tests.                                                                                                                                    |
| MR6.1B  | Experimental code quality and optimization audit                                                     | Separate safe cleanup from changes that require measurement and from existing behavior that needs to be preserved.                                                                                                                                                                                                       |
| MR6.1C  | Safe experimental code cleanup                                                                       | Strengthen CSR isolation coverage and remove unused code and redundant typing without changing behavior. Run the required production quality gates.                                                                                                                                                                      |
| MR7     | Benchmark and performance/memory audit                                                               | Stable unchanged; experimental cost separately measured; no leak or registry retention.                                                                                                                                                                                                                                  |
| MR7G.2  | Lazy resolver and targeted final compiler pass simplification                                        | Eliminate artifact metadata and condition proof-dependent final recma work. Validate correctness under the existing production gates.                                                                                                                                                                                    |
| MR7G.3  | Matched compiler benchmarks                                                                          | Compare MR6.1C, the A-only build and the final MR7G.2 build with the same targeted compiler workloads and compatible harness.                                                                                                                                                                                            |
| MR8     | Public documentation and finalization                                                                | Add a short README introduction and a [public guide](../../module-resolution.md) with verified usage, CSR limits, partials-only discovery and a concise React 19 benchmark summary. Reuse completed validation. Publishing and release decisions stay with the maintainer.                                               |

## Integrated module resolution

| Stage   | Deliverable                                                                         | Gate                                                                                                                                                                                                                                |
| ------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MR10A   | Opt-in RSC, serialization and synchronous CSR on the existing entry points          | Unchanged v3.0.0 tests and standard output, experimental reference parity, separate MRF tests and compiler/runtime isolation.                                                                                                       |
| MR10A.1 | Keep the integrated implementation and remove the duplicate beta entry points       | Migrate distinct beta regressions, verify stable tests unchanged and inspect the clean package.                                                                                                                                     |
| MR10A.2 | Close remaining coverage gaps                                                       | Add focused coverage for the consolidated implementation. Preserve the original tests and coverage rules.                                                                                                                           |
| MR10B   | [Measure the cost of integrated module resolution](MR10B-COST-ANALYSIS.md)          | Compare stable v3.0.0, the published experimental v3.1.0-beta.0, integrated OFF and integrated ON. Measure module loading, dependency graphs, tree shaking, initial bundles, async chunks, total output, compilation and execution. |
| MR10C   | [Final integrated feature audit](STATUS.md#mr10c-final-audit)                       | Audit the approved contracts, stable test changes, packed package, and public documentation. Close MR10 after resolving audit blockers.                                                                                             |
| MR11    | [Validate explicit static export bindings](STATUS.md#mr11-static-export-validation) | Check named and default binding availability in RSC and CSR, retain namespace behavior, and compare targeted costs with MR10.                                                                                                       |
| MR12    | [Reduce opted-in resolver setup cost](MR12-GETTER-COST.md)                          | Compare import-free, static and dynamic execution against beta.1. Preserve compiled output, invocation isolation and lazy initialization.                                                                                           |
| MR13A   | [Validate RSC hybrid resolution](MR13A-RSC-HYBRID.md)                               | Compare the beta.2 standard path and prototype on Node.js and both Next.js bundlers. Record native referrers, evaluation order and deployment limits.                                                                               |
| MR13B   | [Implement ordered RSC-only native fallback](MR13B-HYBRID-VALIDATION.md)            | Preserve MR11 validation, the MR12 resolver, and CSR and serialization contracts. Verify ordered execution, registry-only behavior under `disableImports`, and Node.js and Next.js compatibility.                                   |
| MR13C   | [Audit RSC hybrid resolution for beta.3](MR13C-RELEASE-AUDIT.md)                    | Complete. Fresh packed consumer, deployment, performance, CSR isolation, and release workflow checks passed. Release versioning and publication remain with the maintainer.                                                         |

## Deferred research

- B01 covers on-demand loaders, including potential client-side loading. A custom loader also remains a research option and requires a separate decision.
- B02 covers a possible shared core after maturity, subject to maintainer approval.
- The historical B03 benchmark item is scheduled as MR7.

## Composed MDX analysis

- [MR18 final architecture contract](MR18-FINAL-CONTRACT.md) is approved. It defines the RSC opt-in, detached mutable analysis, document identity and root metadata commit. [MR18A–C](RESEARCH-INDEX.md) remain historical research.
- [MR18D](STATUS.md#mr18d-composed-ast-implementation) implemented the approved architecture and recorded the production checks. MR19 reworked it before it shipped in beta.5.
- MR18E was completed only as a source audit. MR19 superseded it; the MR29 performance audit and the beta.6 consumer audit cover its remaining performance and production checks.
- MR18F is covered by the beta.6 consumer audit, which used packed Next.js consumers with the published `rehype-flexible-slug@1.0.0`, `rehype-flexible-toc@1.0.1` and `remark-flexible-toc@1.4.1`. The companion packages remain independent of NMRC.

## Test priorities

Compiler: default, named, aliased, namespace, combined, side-effect imports; re-exports/default layout, export-star with upstream limits; bare/scoped/subpath without baseUrl, aliases, node/absolute URL; relative with/without base, nested paths, protocol-relative and root policy, literal/computed dynamic specifiers; import.meta.url coexistence; disableImports/disableExports; no-import parity; authored top-level and nested awaits; plugin-generated awaits without source positions; late raw imports, cloned/mutated nodes, legitimate recma asset replacement; upstream helper and generated AST binding collisions. Use actual MDX compiler, not just archived AST replay. Keep diagnostics/source positions meaningful.

Runtime: own keys incl. `__proto__`, `constructor`, `toString`; empty/absent registry; missing module; namespace identity, real callable then export, proxy without enumeration/then access; reject loader/Promise misuse without invoking it; dynamic rejection and coercion; lazy resolver creation and runtime scope integrity; same function different registry, concurrent requests; no extra module cache. React: unrelated rerenders and components change, registry changes, scope/frontmatter changes, lazy cancellation, imported layout, error boundaries, RSC references/hydration. Inspect actual v3 implementation and preserve its lifecycle. Do not loosen tests for compatibility.

For production implementation milestones, run targeted tests followed by the required build, strict TypeScript, ESLint, full regression and 100% type-coverage gates in AGENTS.md. The full suite includes `tests/test.mrf-isolation.spec.ts`, which checks the emitted export targets, conditional compiler loading and exclusion of compiler and Node dependencies from CSR. MR4–MR9 kept stable source, tests and workflows isolated. MR10A integrates opt-in behavior into the existing entry points and preserves the original test files. MR10A.1 retains `v3.1.0-beta.0` as an external historical benchmark reference. Use read-only Git comparisons against the stable baseline when investigating a change or regression. Consumer-only and documentation-only stages use the validation scope defined in AGENTS.md.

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

## MR19 — MRF / SCF / CAST architectural separation

The [revised contract](MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md) supersedes the mixed registry and general CAST orchestration decisions. MR18D is the implementation reference; MR18E findings remain historical validation work.

| Stage | Deliverable                                                     | Status                                          |
| ----- | --------------------------------------------------------------- | ----------------------------------------------- |
| MR19A | Contract and impact analysis                                    | Released in beta.5                              |
| MR19B | Explicit activation and namespace/source registry separation    | Released in beta.5                              |
| MR19C | Independent SCF evaluator                                       | Released in beta.5                              |
| MR19D | CAST relocation and two public wrappers                         | Released in beta.5                              |
| MR19E | Separate MRF and SCF documentation                              | Released in beta.5                              |
| MR19F | Regression, coverage, runtime, performance and bundle isolation | Released in beta.5; performance audited in MR29 |
| MR19G | Packed Next.js and companion integration                        | Covered by the beta.6 consumer audit            |

Released in `v3.1.0-beta.5`. See [MR19 implementation report](MR19-IMPLEMENTATION-REPORT.md).

## MR20–MR26 — CAST consolidation and release

| Stage   | Deliverable                                                                    | Status / gate                                |
| ------- | ------------------------------------------------------------------------------ | -------------------------------------------- |
| MR20    | Standalone mdast composition and root identity                                 | Integrated; superseded by MR21–22            |
| MR21    | Delegate snapshot cloning and safeguards                                       | Maintainer reported all local checks passed  |
| MR22    | Final mdast authority, remove cross-stage reconciliation                       | Maintainer accepted; formatting fixes local  |
| MR23A   | Source architecture audit                                                      | Complete                                     |
| MR23B–C | Remove container whitelist and layout exclusion                                | Implemented in MR23 candidate                |
| MR23D   | Processor-free transformer execution                                           | Maintainer confirmed local checks            |
| MR23E   | Current documentation and contract consolidation                               | Complete                                     |
| MR23F   | Full regression and dependency isolation                                       | Maintainer confirmed all checks passed       |
| MR24    | Composed HAST with `hast-util-compose`                                         | Maintainer confirmed local checks            |
| MR25A.1 | Findings A/B and dependency review                                             | Implemented                                  |
| MR25A.3 | Direct dependency and declaration consolidation; remaining lint fixes          | Maintainer confirmed local checks            |
| MR25A.4 | Remove Unified peer dependency via published type re-exports                   | Released in beta.5                           |
| MR25B   | Performance/memory audit and Next.js consumer integration                      | B.1a, B.1c in beta.6; audits: MR29, beta.6   |
| MR26    | Release preparation                                                            | Superseded by beta.5–beta.9; no stable 3.1.0 |
| MR27    | [AST traversal optimizations](MR27-AST-TRAVERSAL-OPTIMIZATION.md)              | Released in beta.7                           |
| MR28    | Rename `getNodeDocumentId` to `getSourceId`                                    | Released in beta.7                           |
| MR29    | [beta.7 performance audit](MR29-BETA7-PERFORMANCE-AUDIT.md)                    | Complete                                     |
| MR30    | [Pages Router composition contract](MR30-PAGES-ROUTER-COMPOSITION-CONTRACT.md) | Complete                                     |
| MR31A   | SCF in `serialize`, bundled program                                            | Complete                                     |
| MR31B   | CAST for SCF in `serialize`                                                    | Complete                                     |
| MR31C   | SICF in `serialize`, with CAST                                                 | Complete                                     |
| MR31D   | Public guides and Next.js Pages Router audit                                   | Complete; README done in MR35                |
| MR31E   | [Upgrade gates against published 3.0.0](MR31E-UPGRADE-GATES.md)                | Complete; break fixed in MR33                |
| MR32    | Clear errors for imports missing from `sources`                                | Complete                                     |
| MR33    | Non-enumerable `mod.default`                                                   | Complete                                     |
| MR34    | Feature abbreviations in source file names                                     | Complete                                     |
| MR35    | README update for MRF, SCF and SICF                                            | Complete                                     |
| MR36    | `getSourceContext` for plugins, see CURRENT-SPEC §9                            | Complete                                     |
| MR37    | Consistent source identity utilities, see CURRENT-SPEC §10                     | Complete                                     |
| MR38    | [Simpler options without `enable*` flags](MR38-OPTIONS-CONTRACT.md)            | Complete; published in beta.10               |
| MR39    | Source identity after a plugin rebuilds the tree, see CURRENT-SPEC §9          | Complete; published in beta.11               |
| MR40    | CAST wrappers run as ordinary plugins without `sources`                        | Complete; published in beta.13               |
| MR41    | The original error in `error.cause`, see CURRENT-SPEC                          | Complete; published in beta.14               |
| MR42    | `getSourceDeclarations` for plugins, see CURRENT-SPEC §9                       | Complete; published in beta.15               |
| MR43    | One tree walk per plugin in `getSourceDeclarations`, see STATUS                | Complete; published in beta.16               |
| MR44    | The exact place of MDX errors in the code frame, see CURRENT-SPEC              | Complete; published in beta.16               |
| MR45    | The file name and the line of the file in compile errors, see CURRENT-SPEC     | Complete; published in beta.17               |
| MR46    | `debug.nativeImports` prints the imports loaded by Node.js, see CURRENT-SPEC   | Complete; published in beta.18               |
| MR47    | `getSourceId` for documents that SICF does not place, see CURRENT-SPEC         | Complete; published in beta.18               |
| MR48    | Copy `scope` instead of writing into the object of the caller                  | Complete; published in beta.19               |
| MR49    | Return invalid frontmatter as `error`, with the name of the document           | Complete; published in beta.19               |
| MR50    | Names of an imported document win over `scope`; explain the clash in the root  | Complete; published in beta.19               |
| MR51    | A tag with children is a use in SICF; its children replace `{props.children}`  | Complete; published in beta.20               |
| MR52    | The same composed AST rule for a tag with children in SCF                      | Complete; published in beta.20               |
| MR53    | Suggest a similar key of `sources` when an import is missing                   | Complete; published in beta.21               |
| MR54    | Report a missing export of a natively loaded module                            | Complete; published in beta.21               |
| MR55    | Compile `.md` sources as Markdown with `format: "detect"`                      | Complete; published in beta.21               |
| MR56    | Return the given `scope` with a `serialize` error in SCF and SICF              | Complete; not published                      |

No composed ESTree work without a concrete need. See [MR23 report](MR23-IMPLEMENTATION-REPORT.md).

## SICF — independent source instance composition

| Stage                    | Deliverable                                                                                   | Status                      |
| ------------------------ | --------------------------------------------------------------------------------------------- | --------------------------- |
| SICF research            | Static per-occurrence instantiation and ordinary Composition Zones                            | Maintainer accepted         |
| SICF Core                | Independent evaluator, private instance resolution, public zone accessor and regression tests | Maintainer accepted         |
| SICF readable zones      | Basename IDs, global counters and final-HAST occurrence order                                 | Maintainer accepted         |
| SICF CAST architecture   | Independent occurrence-aware composed mdast and HAST                                          | Maintainer accepted         |
| SICF CAST implementation | Existing wrappers and composition utilities, actual occurrence zones                          | Released                    |
| Beta.6                   | Maintainer review, release preparation and publication                                        | Published                   |
| SICF consumer audit      | Published beta.6, Next.js production Turbopack and Webpack                                    | Accepted on consumer report |
| SICF-Audit A             | SCF/SICF guide corrections and production validation notes                                    | Documentation delivered     |
| SICF-Audit B             | Additional consumer edge-case UI cards (existing regressions cover semantics)                 | Optional; no gate           |
| SICF-Audit C             | Native fallback in isolated standalone output, with ordinary production comparison            | Audit passed; docs updated  |
| SICF performance audit   | Practical performance and memory evaluation                                                   | Complete; see MR29          |

All standard production consumer checks are accepted on the maintainer-supplied beta.6 audit report. Additional SICF edge-case browser cards are optional: existing package regressions and Node SSR checks remain the reference for those semantics. The separate isolated standalone native fallback audit has also passed on the supplied consumer report, including expected loader failures and the tested deployment configuration. It does not establish universal standalone compatibility.

Stable Occurrence Identity is a future research item: consider opt-in author-defined naming or a naming callback, without changing default allocation or promising anchor stability. No API or implementation is approved. The SCF and SICF provenance APIs remain separate.

No changes to runtime behavior or new dependencies in SICF-Audit A or C. See the [SICF guide](../../source-instance-composition.md) and its [SCF CAST versus SICF CAST comparison](../../source-instance-composition.md#should-i-use-it-always).
