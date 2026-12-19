# MR27 — AST traversal and composition optimizations

Current as of 2026-12-19. Start here for the performance work that followed `v3.1.0-beta.6`.

## Background

A performance audit of beta.6 compared SCF and SICF and listed optimization candidates O1–O6. The audit report is kept by the maintainer outside this repository. MR27 covers the reviewed candidates.

| Stage  | Candidate                                           | Repository                                | Status                               |
| ------ | --------------------------------------------------- | ----------------------------------------- | ------------------------------------ |
| MR27A  | O4: reduce allocations in the MRF AST walker        | NMRC                                      | Committed in `62e27cd`               |
| MR27B  | O4: skip the final MRF walk when nothing can change | NMRC                                      | Committed in `d5cc7c2`               |
| Linked | O1: skip post-clone validation of plain AST data    | `mdast-util-compose`, `hast-util-compose` | Published; NMRC updated in `d34e14b` |

## MRF tree walks

All walks use `visit` in `src/lib/module-resolution/plugins/mdx-module-ast.ts`.

| Walk | Function                             | Position                                               |
| ---- | ------------------------------------ | ------------------------------------------------------ |
| 1    | `captureProvenance`                  | Final HAST, before MDX lowers it to ESTree             |
| 2    | `observeLowering`                    | After lowering, before user recma plugins              |
| 3    | `resolveModules`, main walk          | After user recma plugins                               |
| 4    | `resolveModules`, final verification | After NMRC edits, only with imports                    |
| —    | `resolveModules`, base URL check     | Only when MDX emitted its base URL pair                |
| —    | `planInstances`                      | Only when SICF plans a repeated occurrence of a source |

These walks cannot be merged in general. MDX, user recma plugins and NMRC edits change the tree between them. Subtrees cannot be skipped safely either, because `import()` can appear in almost any expression.

## MR27A — walker allocation

`visit` iterates `Object.keys` and reads each value when it is reached, instead of allocating an entry pair per field with `Object.entries`. Visit order, children-first replacement, `data.estree` handling, metadata exclusions and errors are unchanged.

A visitor must not change an unvisited field of the node being walked: the later value read would observe the change. Current visitors only collect data or defer their edits until the walk ends.

## MR27B — conditional final walk

`recmaModuleResolution` returns before walk 3 when both conditions hold:

- Walk 2 found no import, so `state.proof` is unset. Static, dynamic and generated classic JSX imports all set it.
- The caller supplied no user recma plugins.

Nothing runs between walks 2 and 3 in that case, so the tree is unchanged.

| Imports in the document | User recma plugins | Walk 3  |
| ----------------------- | ------------------ | ------- |
| No                      | No                 | Skipped |
| No                      | Yes                | Runs    |
| Yes                     | No                 | Runs    |
| Yes                     | Yes                | Runs    |

- This is a narrow, maintainer-approved exception to the MR7G.2 decision to keep the post-user recma traversal. Late imports added by user recma plugins are still lowered to registry lookups.
- SICF registers its internal `checkLateImports` plugin only when user recma plugins exist. Only they can add late imports, and an unconditional internal plugin would disable the skip.
- In the skipped case, a raw export left by MDX itself would surface as a syntax error when the code runs, not as the MRF compile error. Plugin-added exports are still rejected at compile time.

## Linked composition utility change

Both utilities skip the second validation after `structuredClone` when the first pass proved that the data contains only arrays and plain objects. The change is published in `mdast-util-compose@1.1.2` and `hast-util-compose@1.0.2`, and NMRC depends on those versions since `d34e14b`. Only CAST users benefit.

## Performance evidence

Shares of active CPU time from the beta.6 audit profiles, before MR27:

| Workload                             | All `visit` walks | `resolveModules` walks only |
| ------------------------------------ | ----------------: | --------------------------: |
| SCF, 50 distinct sources, CAST off   |             13.4% |                        6.1% |
| SICF, 50 distinct sources, CAST off  |             13.7% |                        6.5% |
| SCF, 50 repeated sources, both CAST  |              1.2% |                        0.6% |
| SICF, 50 repeated sources, both CAST |              6.5% |                        3.2% |

These are upper bounds, not measured savings. The maintainer chose not to run new measurements. Do not quote a speedup for MR27 without measuring it.

## Validation

- MR27A: build, `tsc --noEmit` and ESLint passed with 100% type coverage (6622/6622). The full suite passed 564/564 tests with 100% V8 coverage. An earlier full run on a heavily loaded machine hit the 20-second timeout in the SICF CAST test "wraps composition utility expansion errors". That test took about 6 seconds alone with both the old and the new walker.
- MR27B: the same gates passed with 100% type coverage (6632/6632). The full suite passed 566/566 tests with 100% V8 coverage. Two new tests in `tests/test.mrf-provenance.spec.ts` count walks for MRF and SICF.
- Updated composition utilities: build, `tsc --noEmit` and the full suite passed again (566/566 tests, 100% type and V8 coverage).
- MR27A and MR27B changed no dependencies or package metadata. No consumer builds or packaging were run.

## Decisions and open candidates

- O2, replacing `structuredClone` with custom cloning: rejected for now. The added complexity outweighs the expected gain.
- O3, WeakMap capacity in the composition utilities: not planned.
- O5, cheaper SICF zone association, and O6, output reuse: not started and not approved.

## Next step

MR27 is complete and unreleased: `v3.1.0-beta.6` does not contain it. Versioning and publication remain with the maintainer. No further MR27 stage is approved.
