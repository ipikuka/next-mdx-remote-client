# Research index and evidence handling

The reports of completed milestones (most `MR…` files and the SICF Core report) are no longer in the current tree. Links to them open the tag `v3.1.0-beta.22` on GitHub. Local copies are in the Git-ignored folder `archive/mr-reports/`. They describe the state at their time; [CURRENT-SPEC.md](CURRENT-SPEC.md) is authoritative.

[MR9 Next.js Webpack compatibility](contracts-and-reports/WEBPACK-COMPATIBILITY.md) records the accepted consumer investigation and configuration. The [public Webpack guide](../module-resolution-webpack.md) follows those results.

The published [`v3.1.0-beta.0` release](https://github.com/ipikuka/next-mdx-remote-client/releases/tag/v3.1.0-beta.0) is the experimental reference for the MR10B comparison. See [CURRENT-SPEC.md](CURRENT-SPEC.md) for the integrated contracts.

The [MR10B cost analysis](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR10B-COST-ANALYSIS.md) compares the two published releases with integrated OFF and ON. The local `../../nmrc-projects/nmrc-module-resolution/benchmarks/mr10b/` workspace holds the reproduction scripts, artifacts, timing samples, module-load traces and production bundle evidence for Vite, Turbopack and Webpack.

The [MR11 cost check](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR11-COST-CHECK.md) compares the static binding validation with the accepted MR10 implementation using targeted Vite builds, synchronous execution, and compiled-source byte counts.

The [MR12 resolver setup study](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR12-GETTER-COST.md) compares runtime adapter candidates with `v3.1.0-beta.1` using warmed execution, V8 allocation samples, and production Vite bundles.

[MR13A RSC hybrid resolution](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13A-RSC-HYBRID.md) records the beta.2 native import matrix, the actual Node and Next.js referrers, eager versus ordered evaluation, and the decision gate for MR13B.

[MR13B hybrid validation](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13B-HYBRID-VALIDATION.md) records execution ordering, real Node.js and Next.js tests, deployment traces, compiled output parity, and targeted cost relative to beta.2.

[MR13C release audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13C-RELEASE-AUDIT.md) covers the final packed artifact, engine floors, browser matrix, standalone deployment, performance and allocation evidence, and the beta publication guard.

[MR18 final architecture contract](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18-FINAL-CONTRACT.md) records the maintainer-approved design and supersedes conflicting earlier proposals. The [MR18D implementation plan](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18D-IMPLEMENTATION-PLAN.md) maps it to the existing compiler and RSC lifecycle.

[MR18A composed MDX AST](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18A-COMPOSED-MDX-AST.md) is the historical record of beta.4 capture, JSX occurrence order, wrapper, TOC and VFile experiments.

[MR18B mutable composed MDX AST](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18B-MUTABLE-COMPOSED-MDX-AST.md) is the historical record of executable projection, rendered heading ID parity and its lifecycle limits.

[MR18C architecture and public API audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18C-FINAL-ARCHITECTURE-AUDIT.md) is the historical record of real dual-target Unified execution, detached mutable trees, scope behavior and performance.

MR18D implementation and validation are recorded in [STATUS.md](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/STATUS.md#mr18d-composed-ast-implementation). The [production regression tests](../../tests/cast/test.mrf-composed-ast.spec.tsx) cover routing, compilation evidence, detached mutation, metadata and scope.

The probe scripts of MR18, MR19 and MR25, the original PoC ZIPs and the handoff notes were deleted on 2026-12-29. They existed only locally, so the commands and paths in the reports can no longer be run. The reports keep the findings.

Two early documents remain in the Git-ignored folder `archive/mr-reports/`: the [initial brief](../../archive/mr-reports/original-project-brief.txt) and the [research notes and future work](../../archive/mr-reports/nmrc-module-resolution-research-and-future-work.md), which include the research for B01 (on-demand loaders). A fresh Git clone does not contain them. [CURRENT-SPEC.md](CURRENT-SPEC.md) governs accepted decisions and [STATUS.md](STATUS.md) records real-package validation.

| Evidence                                                                     | Findings                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Initial brief (local)](../../archive/mr-reports/original-project-brief.txt) | Original goal and v3 stable architecture; older branch plan, public API proposals superseded.                                                                                                                                                                            |
| MR2A                                                                         | 12 tests; 68 compiler cases, 66 compiled, 2 parser failures. Generated awaits vs authored position, ESM lowering, helper shape and layout.                                                                                                                               |
| MR2B                                                                         | 42 cumulative tests, async static/dynamic transformation.                                                                                                                                                                                                                |
| MR2C                                                                         | 66 cumulative tests, sync lowering and provenance.                                                                                                                                                                                                                       |
| MR2D                                                                         | 95 cumulative tests, 136 replay cases, 27 independent runtime cases. Boxed static namespace avoids then assimilation; sync static now needs no box; dynamic then assimilation native-like; identifier var risk; strict plugin ownership.                                 |
| MR2E                                                                         | 6 registry Node, 8 browser tests, Vite dev/prod user logs, compiler excluded from client bundle, lazy literal chunks and namespace identity.                                                                                                                             |
| MR2F + testfix1                                                              | Actual RSC Client Component references, sync/async, HTTP isolation, Turbopack/Webpack dev/prod, 16 browser tests, 11 validation stages, 14 audit assertions. Original build failed TS declarations; testfix1 TS6 and ambient types solved.                               |
| MR3C.1                                                                       | Reported 11/11 runtime, 68/68 archived AST expected outcomes (37 transformed, 6 unchanged, 21 expected missing baseUrl, 4 known upstream issues), 4 simulated plugin checks. No live results. Relative requires baseUrl, root mapping candidate, plugin removal support. |
| MR3C.2                                                                       | Reported 12/12 bridge/media AST tests, including late media imports, glob key normalization and exclusion of public image URLs. The archive did not verify live glob or plugin behavior. The installed consumer supplied that evidence in MR5D–F.                        |
| MR4A                                                                         | Bootstrap and skeleton tests, with maintainer-reported GREEN. Both temporary scripts were retired during MR4B. See the archived STATUS for the permanent isolation suite and its results.                                                                                |

The table summarizes the deleted PoCs. The [research notes (local)](../../archive/mr-reports/nmrc-module-resolution-research-and-future-work.md) preserve the original async loader protocol, namespace and RSC observations, benchmark notes and superseded implementation proposals.

Reference repositories (read only, outside authorized writes):

- https://github.com/ipikuka/next-mdx-remote-client (stable v3.0.0)
- https://github.com/ipikuka/next-mdx-remote-client/discussions/13
- https://github.com/ipikuka/next-mdx-remote-client/issues/4#issuecomment-3446513874
- https://github.com/talatkuyuk/nextjs-nmrc-import-in-mdx
- https://github.com/talatkuyuk/nextjs-nmrc-import-in-mdx-export
- https://github.com/talatkuyuk/next-mdx-remote-client-consumers
- https://github.com/talatkuyuk/next-mdx-remote-client-benchmarks

For later compatibility questions, prefer the installed compiler, plugin and bundler versions and the relevant package or consumer evidence. The historical notes about glob and context APIs do not establish compatibility outside the configurations documented in the archived STATUS.

[MR18E independent production source audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18E-PRODUCTION-AUDIT.md) records the actual MR18D source review, isolated helper probes, static dependency graph, synthetic assembly measurements, and remaining integrated validation gates. This is a partial audit, not a fresh packed runtime or bundler PASS.

## MR19 — MRF / SCF / CAST architecture

- [Revised architecture contract](contracts-and-reports/MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md) — supersedes mixed registry and general CAST activation decisions.
- [Implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR19-IMPLEMENTATION-REPORT.md) — candidate source changes, offline validation and pending local gates.
- [Source composition feature guide](../source-composition.md) — RSC sources, combined MRF/SCF and CAST examples.

## MR20–MR23 — CAST simplification

- [MR20 integration](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR20-INTEGRATION-REPORT.md) — initial standalone composition and root identity.
- [MR21 cloning delegation](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR21-IMPLEMENTATION-REPORT.md) — utility-owned cloning and resource safeguards.
- [MR22 architecture simplification](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR22-IMPLEMENTATION-REPORT.md) — stage-local mdast authority.
- [MR23 consolidation](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR23-IMPLEMENTATION-REPORT.md) — layout/container policy, transformer execution, current local validation gates.

The [current specification](CURRENT-SPEC.md) supersedes contradictory historical decisions. Performance and bundle measurements are deferred until after MR24.

## MR24 — Composed HAST

- [MR24 implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR24-IMPLEMENTATION-REPORT.md) — stage-local HAST composition, activation, identity and shared VFile execution.

## MR25A — Findings and dependency consolidation

- [Findings A/B and dependency audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A-FINDINGS-AND-DEPENDENCY-AUDIT.md).
- [MR25A.3 dependency consolidation](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A3-DEPENDENCY-CONSOLIDATION.md) — type-only changes, lint fixes and packed declaration verification.
- [MR25A.4 Unified type re-exports](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A4-UNIFIED-TYPE-REEXPORTS.md) — removal of the Unified peer dependency and packed declaration verification.

## SICF — independent source instances

- [SICF guide](../source-instance-composition.md) — SCF/SICF comparison and public contract.
- [SICF Core implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/SICF-CORE-IMPLEMENTATION.md) — implementation and validation evidence.

## MR27 — AST traversal optimizations

- [MR27 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR27-AST-TRAVERSAL-OPTIMIZATION.md) — MRF walk inventory, walker and final walk optimizations, linked composition utility change, and rejected candidates.

## MR29 — beta.7 performance audit

- [MR29 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR29-BETA7-PERFORMANCE-AUDIT.md) — beta.7 release contents, SCF/SICF comparison with beta.6, limits and open optimization candidates.

## MR30 — Pages Router composition

- [MR30 contract](contracts-and-reports/MR30-PAGES-ROUTER-COMPOSITION-CONTRACT.md) — cost policy, 3.0.0 upgrade baseline, API, bundled program versus document graph, and maintainer decisions.
