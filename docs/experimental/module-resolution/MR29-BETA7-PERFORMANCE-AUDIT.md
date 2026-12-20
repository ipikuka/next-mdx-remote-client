# MR29 — beta.7 release and performance audit

Current as of 2026-12-20. Start here for the current release and performance state.

## Release

The maintainer published `v3.1.0-beta.7`. It contains the MR27 optimizations, `mdast-util-compose@1.1.2`, `hast-util-compose@1.0.2` and the MR28 rename of `getNodeDocumentId` to `getSourceId`. Earlier documents that call MR27 or MR28 unreleased, or say that MR27 was not measured, describe the state before this release.

## Audit scope

The audit compared SCF and SICF, with and without CAST, in the published beta.6 and beta.7 packages. It reused the beta.6 audit prompt, fixtures and scripts in isolated projects outside this repository. The full report, scripts and raw data are kept by the maintainer outside this repository. NMRC was not modified.

beta.6 was measured again on the same night as beta.7, and every change below uses that baseline. The same beta.6 package ran about 9–13% faster than in the previous audit, so comparing beta.7 with the earlier report would overstate the gain.

## Results

Median change from beta.6 to beta.7 over 15 workloads per cell:

| Method | CAST off | Composed mdast | Composed HAST |   Both |
| ------ | -------: | -------------: | ------------: | -----: |
| SCF    |    −9.2% |         −12.3% |        −12.7% | −13.1% |
| SICF   |    −8.2% |          −9.8% |        −10.5% | −11.6% |

- beta.7 was faster in all 120 SCF and SICF cases. Standard `evaluate()` without composition, the control, was unchanged (+0.2%).
- In the interleaved comparison of nine key cases, beta.7 was faster in 106 of 108 pairs. The largest gain was one source used 50 times in SCF with both CAST stages: 122.1 to 94.7 ms (−22.3%, 95% interval −25.3% to −17.1%).
- CPU profiles, one per case, show both targeted costs falling. Clone validation (O1) went from 717 to 60 ms in SCF and from 1,100 to 543 ms in SICF with 50 repeated uses and both CAST stages. The self time of the AST walker (O4) fell by about 70% with 50 distinct sources and CAST off.
- The gains of O1 and O4 were not measured separately by end-to-end timing.
- No leak and no confirmed memory regression. With CAST, retained memory varies with garbage collection timing in both versions, so lower values are not claimed as a gain.
- Validation results, rendered output sizes and compilation counts were identical between the versions.

## SCF versus SICF in beta.7

- With distinct sources, SICF is 4–16% slower than SCF.
- With repeated sources, SICF compiles every occurrence by design. One medium source used 50 times took 6.2 ms in SCF and 213.1 ms in SICF with CAST off, and 79.4 ms and 444.9 ms with both stages.

These are results from one laptop with synthetic fixtures. Do not present them as general guarantees.

## Not covered

Heap snapshots with retainer analysis and the inline CPU profile were not repeated. The explanation of retained WeakMap capacity rests on the beta.6 audit.

## Decisions and open candidates

- O1 and O4 are released and measured.
- O2, replacing `structuredClone`: still rejected for now. It is the largest remaining CAST cost, at 57% of the profile for SCF with 50 repeated uses and both stages.
- O3, WeakMap capacity: not planned. Source identity must remain available after evaluation.
- O5, cheaper SICF zone association, and O6, output reuse: not started and not approved. O6 needs an API decision.

## Next step

MR29 is complete. No further optimization stage is approved.
