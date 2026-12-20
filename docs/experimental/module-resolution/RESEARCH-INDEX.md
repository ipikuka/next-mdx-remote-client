# Research index and evidence handling

[MR9 Next.js Webpack compatibility](WEBPACK-COMPATIBILITY.md) records the accepted consumer investigation and configuration. The [public Webpack guide](../../module-resolution-webpack.md) follows those results.

The published [`v3.1.0-beta.0` release](https://github.com/ipikuka/next-mdx-remote-client/releases/tag/v3.1.0-beta.0) is the experimental reference for the MR10B comparison. See [CURRENT-SPEC.md](CURRENT-SPEC.md) for the integrated contracts.

The [MR10B cost analysis](MR10B-COST-ANALYSIS.md) compares the two published releases with integrated OFF and ON. The local `../nmrc-module-resolution/benchmarks/mr10b/` workspace holds the reproduction scripts, artifacts, timing samples, module-load traces and production bundle evidence for Vite, Turbopack and Webpack.

The [MR11 cost check](MR11-COST-CHECK.md) compares the static binding validation with the accepted MR10 implementation using targeted Vite builds, synchronous execution, and compiled-source byte counts.

The [MR12 resolver setup study](MR12-GETTER-COST.md) compares runtime adapter candidates with `v3.1.0-beta.1` using warmed execution, V8 allocation samples, and production Vite bundles.

[MR13A RSC hybrid resolution](MR13A-RSC-HYBRID.md) records the beta.2 native import matrix, the actual Node and Next.js referrers, eager versus ordered evaluation, and the decision gate for MR13B.

[MR13B hybrid validation](MR13B-HYBRID-VALIDATION.md) records execution ordering, real Node.js and Next.js tests, deployment traces, compiled output parity, and targeted cost relative to beta.2.

[MR13C release audit](MR13C-RELEASE-AUDIT.md) covers the final packed artifact, engine floors, browser matrix, standalone deployment, performance and allocation evidence, and the beta publication guard.

[MR18 final architecture contract](MR18-FINAL-CONTRACT.md) records the maintainer-approved design and supersedes conflicting earlier proposals. The [MR18D implementation plan](MR18D-IMPLEMENTATION-PLAN.md) maps it to the existing compiler and RSC lifecycle.

[MR18A composed MDX AST](MR18A-COMPOSED-MDX-AST.md) is the historical record of beta.4 capture, JSX occurrence order, wrapper, TOC and VFile experiments.

[MR18B mutable composed MDX AST](MR18B-MUTABLE-COMPOSED-MDX-AST.md) is the historical record of executable projection, rendered heading ID parity and its lifecycle limits.

[MR18C architecture and public API audit](MR18C-FINAL-ARCHITECTURE-AUDIT.md) is the historical record of real dual-target Unified execution, detached mutable trees, scope behavior and performance.

MR18D implementation and validation are recorded in [STATUS.md](STATUS.md#mr18d-composed-ast-implementation). The [production regression tests](../../../tests/test.mrf-composed-ast.spec.tsx) cover routing, compilation evidence, detached mutation, metadata and scope.

Keep runnable MR18 research probes in the Git-ignored local folder `archive/mr18-probes/`. The historical reports record the commands and local paths.

Historical research, PoCs and the separate source and result ZIPs remain in the [local evidence directory](../../../archive/nmrc-module-resolution-handoff/evidence/). Links to the archive refer to Git-ignored, local-only material. A fresh Git clone does not contain these files. Consult them only for a specific historical question. Use `unzip -l` or `unzip -p` for targeted reads, and keep any necessary extraction in an authorized scratch directory away from the source tree. [CURRENT-SPEC.md](CURRENT-SPEC.md) governs accepted decisions and [STATUS.md](STATUS.md) records real-package validation.

| Evidence                                                                                                     | Findings                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Initial brief (local)](../../../archive/nmrc-module-resolution-handoff/evidence/original-project-brief.txt) | Original goal and v3 stable architecture; older branch plan, public API proposals superseded.                                                                                                                                                                            |
| MR2A                                                                                                         | 12 tests; 68 compiler cases, 66 compiled, 2 parser failures. Generated awaits vs authored position, ESM lowering, helper shape and layout.                                                                                                                               |
| MR2B                                                                                                         | 42 cumulative tests, async static/dynamic transformation.                                                                                                                                                                                                                |
| MR2C                                                                                                         | 66 cumulative tests, sync lowering and provenance.                                                                                                                                                                                                                       |
| MR2D                                                                                                         | 95 cumulative tests, 136 replay cases, 27 independent runtime cases. Boxed static namespace avoids then assimilation; sync static now needs no box; dynamic then assimilation native-like; identifier var risk; strict plugin ownership.                                 |
| MR2E                                                                                                         | 6 registry Node, 8 browser tests, Vite dev/prod user logs, compiler excluded from client bundle, lazy literal chunks and namespace identity.                                                                                                                             |
| MR2F + testfix1                                                                                              | Actual RSC Client Component references, sync/async, HTTP isolation, Turbopack/Webpack dev/prod, 16 browser tests, 11 validation stages, 14 audit assertions. Original build failed TS declarations; testfix1 TS6 and ambient types solved.                               |
| MR3C.1                                                                                                       | Reported 11/11 runtime, 68/68 archived AST expected outcomes (37 transformed, 6 unchanged, 21 expected missing baseUrl, 4 known upstream issues), 4 simulated plugin checks. No live results. Relative requires baseUrl, root mapping candidate, plugin removal support. |
| MR3C.2                                                                                                       | Reported 12/12 bridge/media AST tests, including late media imports, glob key normalization and exclusion of public image URLs. The archive did not verify live glob or plugin behavior. The installed consumer supplied that evidence in MR5D–F.                        |
| MR4A                                                                                                         | Bootstrap and skeleton tests, with maintainer-reported GREEN. Both temporary scripts were retired during MR4B. See STATUS for the permanent isolation suite and its results.                                                                                             |

Paths such as `src/mr2c/provenance.mjs`, `src/mr2d/{compile,transform,runtime,replay,capture}.mjs`, `src/mr3c1/{compile,specifier,runtime}.mjs`, `src/mr3c1/plugins/transform.mjs`, `src/mr3c2/plugins/media-resolution.mjs` and `src/mr3c2/compile.mjs` are entries inside the local ZIPs. MR2E/F and MR3C.1/C.2 contain historical consumer fixtures. The original multi-ZIP PoC used MR2A as the base and layered B/C/D/E/F/testfix1 and later C.1/C.2 on top. The [historical research notes (local)](../../../archive/nmrc-module-resolution-handoff/evidence/nmrc-module-resolution-research-and-future-work.md) preserve the original async loader protocol, namespace and RSC observations, benchmark notes and superseded implementation proposals.

Reference repositories (read only, outside authorized writes):

- https://github.com/ipikuka/next-mdx-remote-client (stable v3.0.0)
- https://github.com/ipikuka/next-mdx-remote-client/discussions/13
- https://github.com/ipikuka/next-mdx-remote-client/issues/4#issuecomment-3446513874
- https://github.com/talatkuyuk/nextjs-nmrc-import-in-mdx
- https://github.com/talatkuyuk/nextjs-nmrc-import-in-mdx-export
- https://github.com/talatkuyuk/next-mdx-remote-client-consumers
- https://github.com/talatkuyuk/next-mdx-remote-client-benchmarks

For later compatibility questions, prefer the installed compiler, plugin and bundler versions and the relevant package or consumer evidence. The historical notes about glob and context APIs do not establish compatibility outside the configurations documented in STATUS.

[MR18E independent production source audit](MR18E-PRODUCTION-AUDIT.md) records the actual MR18D source review, isolated helper probes, static dependency graph, synthetic assembly measurements, and remaining integrated validation gates. The isolated probe and captured output are in `archive/mr18-probes/mr18e/`. This is a partial audit, not a fresh packed runtime or bundler PASS.

## MR19 — MRF / SCF / CAST architecture

- [Revised architecture contract](MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md) — supersedes mixed registry and general CAST activation decisions.
- [Implementation report](MR19-IMPLEMENTATION-REPORT.md) — candidate source changes, offline validation and pending local gates.
- [Source composition feature guide](../../source-composition.md) — RSC sources, combined MRF/SCF and CAST examples.

## MR20–MR23 — CAST simplification

- [MR20 integration](MR20-INTEGRATION-REPORT.md) — initial standalone composition and root identity.
- [MR21 cloning delegation](MR21-IMPLEMENTATION-REPORT.md) — utility-owned cloning and resource safeguards.
- [MR22 architecture simplification](MR22-IMPLEMENTATION-REPORT.md) — stage-local mdast authority.
- [MR23 consolidation](MR23-IMPLEMENTATION-REPORT.md) — layout/container policy, transformer execution, current local validation gates.

The [current specification](CURRENT-SPEC.md) supersedes contradictory historical decisions. Performance and bundle measurements are deferred until after MR24.

## MR24 — Composed HAST

- [MR24 implementation report](MR24-IMPLEMENTATION-REPORT.md) — stage-local HAST composition, activation, identity and shared VFile execution.

## MR25A — Findings and dependency consolidation

- [Findings A/B and dependency audit](MR25A-FINDINGS-AND-DEPENDENCY-AUDIT.md).
- [MR25A.3 dependency consolidation](MR25A3-DEPENDENCY-CONSOLIDATION.md) — type-only changes, lint fixes and packed declaration verification.
- [MR25A.4 Unified type re-exports](MR25A4-UNIFIED-TYPE-REEXPORTS.md) — removal of the Unified peer dependency and packed declaration verification.

## SICF — independent source instances

- [SICF guide](../../source-instance-composition.md) — SCF/SICF comparison and public contract.
- [SICF Core implementation report](SICF-CORE-IMPLEMENTATION.md) — implementation and validation evidence.

## MR27 — AST traversal optimizations

- [MR27 report](MR27-AST-TRAVERSAL-OPTIMIZATION.md) — MRF walk inventory, walker and final walk optimizations, linked composition utility change, and rejected candidates.

## MR29 — beta.7 performance audit

- [MR29 report](MR29-BETA7-PERFORMANCE-AUDIT.md) — beta.7 release contents, SCF/SICF comparison with beta.6, limits and open optimization candidates.

## MR30 — Pages Router composition

- [MR30 contract](MR30-PAGES-ROUTER-COMPOSITION-CONTRACT.md) — cost policy, 3.0.0 upgrade baseline, API, bundled program versus document graph, and maintainer decisions.
