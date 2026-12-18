# MR25B.1c — Composed AST provenance delegation

## Scope and implementation

The earlier audit found three module-scoped WeakMap backing tables, one in NMRC and one in each composition utility. NMRC duplicated every source-origin composed node's identity by walking the composed tree after assembly. The repeated-source workload retained about 16 MiB in the NMRC table alone.

This change removes the post-composition identity walk and keeps the NMRC WeakMap for ordinary mdast and HAST nodes only. Each effective stage dynamically imports its composition utility and registers the utility's module-scoped `getSourceId` function. `getNodeDocumentId` checks ordinary identity first, then the loaded mdast and HAST getters, short-circuiting on a defined ID. It never inspects the AST shape or retains a composition invocation. An already identified node is not reassigned, including an empty-string ID.

The public signature, root identity, exact source keys, repeated occurrence semantics, independent compilation, analysis-only composition, and stage activation rules are unchanged. Retained nodes remain identifiable across evaluations. Newly constructed nodes do not inherit identity. No consumer-facing dependencies or package version were changed.

One deliberate scope adjustment: after NMRC has loaded an effective stage, independently composed nodes from the **same utility module instance** also become identifiable through NMRC. Before that stage is loaded their identity is unknown to NMRC. This is a consequence of delegating to the existing utility-owned WeakMap rather than copying its entries. It is not an occurrence identity API.

## Reproduction

- Source baseline: GitHub experimental/beta.5 commit `5f531192343775aa51ef9841dfb742d0c3d7c573` plus the earlier MR25B.1a registry optimization. The remote branch still resolved to this commit at verification.
- Node v24.24.0, V8 13.6.233.17-node.66, Linux x64.
- Both builds use the same locally built root-validation optimized composition utilities from MR25B.1b. The installed metadata remains mdast-util-compose 1.1.0 and hast-util-compose 1.0.0; the optimized dist files were copied into the isolated installation. The proposed successor versions were not available through the npm registry during verification. No package version or lockfile change is included. Results isolate NMRC provenance delegation, not the dependency optimizations.
- Reconstructed repeat-48 fixture: one child with nine headings, emphasized paragraphs and links, expanded 48 times. Both composed stages run. The root and child compile normally. Each stage queries identity for every output AST node.
- Two independent processes per variant; 15 warm-up evaluations, followed by 600 evaluations per process. Results are discarded; call GC twice at warm-up and every 100 evaluations. Peak RSS is measured before writing the heap snapshot. Backing table sizes are taken from the V8 heap snapshot's context bindings and internal table edges.
- The reconstructed fixture is not the exact original MR25B.1 audit fixture. The measurements are workload-specific; they do not establish a general leak or a guaranteed memory saving for every consumer. GC timing and V8 table capacity may differ across executions and environments. Timing is diagnostic only, since other validation work overlapped some processes.
- Scripts and compact JSON measurements are under `archive/mr25-probes/mr25b1c/` in the delivered archive. Build the baseline and candidate with the same installed dependencies; preserve each dist under that directory. Run `node --expose-gc archive/mr25-probes/mr25b1c/benchmark.mjs <entry-js> <output-json>` in a fresh process per sample and `node archive/mr25-probes/mr25b1c/inspect-snapshot.mjs <output-json>.heapsnapshot`. Snapshot files are intentionally omitted. A candidate process initially failed to start because a final rebuild briefly removed dist; it was rerun from an immutable copied dist; only completed runs contribute measurements.

## Output and identity parity

Separate baseline/candidate processes produced identical rendered HTML SHA-256 and identical hashes for every ordered (node type, document ID) sequence in all four stages. The fixture rendered 432 headings; composed trees and ordinary source identity counts:

| Stage          | Identified nodes per evaluation |
| -------------- | ------------------------------: |
| Ordinary mdast |                              91 |
| Ordinary HAST  |                             108 |
| Composed mdast |                           4,320 |
| Composed HAST  |                           5,136 |

NMRC formerly duplicated 9,456 source-origin composed registrations per evaluation. It now registers only the 199 ordinary source nodes, a 97.94% reduction in NMRC's logical identity registrations for this fixture. The composition utilities retain their existing provenance.

## Memory measurement

| Process     | Heap after GC at 600 (MiB) | Peak RSS (MiB) | NMRC table | Utility tables (combined MiB) |
| ----------- | -------------------------: | -------------: | ---------: | ----------------------------: |
| Baseline 1  |                      48.02 |         453.14 |  16.00 MiB |                         16.00 |
| Baseline 2  |                      47.97 |         453.28 |  16.00 MiB |                         16.00 |
| Candidate 1 |                      32.04 |         401.48 |  16.04 KiB |                         16.00 |
| Candidate 2 |                      32.10 |         403.44 |  16.04 KiB |                         16.00 |

Both baseline NMRC backing tables were 16,777,256 bytes and both candidate ordinary-only tables were 16,424 bytes, a 99.90% reduction in NMRC table capacity. Both utility tables were 8,388,648 bytes each in every process; their capacity is unchanged. Mean final GC heap decreased from 47.99 MiB to 32.07 MiB (33.2%). Mean peak RSS decreased from 453.21 MiB to 402.46 MiB (11.2%). Heap checkpoints stabilized across the later intervals in all runs. Peak RSS includes the runtime and all other allocations, not just AST data.

The results reproduce the audit's backing-table attribution and demonstrate the intended memory reduction. This is capacity retention by weak collections, not evidence that dropped AST nodes remain strongly reachable. The candidate only removes duplicate provenance. It does not change V8 or the utility tables' behavior. Do not interpret the wall-clock values as a controlled latency benchmark.

## Validation

- Targeted lazy activation and identity tests: 17/17.
- Production build and type coverage: 4,682/4,682 (100%).
- Strict TypeScript check: passed.
- ESLint: passed with repository Prettier configuration.
- Full V8 coverage: 43 test files, 513/513 tests, 100% lines, statements, functions and branches.
- Identical output and identity hashes, as described above.
- Package dry-run: 159 entries, including the expected compiled provenance modules.
- No changes to compiler behavior, utility packages, occurrence features or consumer projects.

No package publication, Git commit or new consumer production build was performed. The next milestone remains subject to maintainer review.
