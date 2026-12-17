# MR25B.1 — Performance and memory audit

## Environment

The audit targets the maintainer-validated MR25A.4 revision `34b96322d2dd7f74e66c9d7c06c9e454db80be5f` in the `experimental` worktree. The initial build declares NMRC `3.1.0-beta.4`. Commit `5f531192343775aa51ef9841dfb742d0c3d7c573` changes the declaration to `3.1.0-beta.5` and leaves the source, compiler configuration and dependency versions identical. The benchmark imports the production RSC entry found in the package export map and uses the worktree's installed lockfile dependencies.

| Component             | Version or configuration                                     |
| --------------------- | ------------------------------------------------------------ |
| Host                  | macOS 26.7.3 (25G342), Darwin 25.6.0, x86_64                 |
| CPU and RAM           | Intel Core i7-9750H at 2.60 GHz, 12 logical CPUs, 16 GiB RAM |
| Node and npm          | Node 24.22.3, npm 12.2.3                                     |
| Rendering             | React and React DOM 19.3.1, `NODE_ENV=production`            |
| MDX and Unified       | `@mdx-js/mdx` 3.1.1, `unified` 11.0.5                        |
| Clone and composition | `mdast-util-compose` 1.1.0, `hast-util-compose` 1.0.0        |
| Transformer runner    | `unified-ast-transform` 1.1.0                                |

## Methodology

- **Warm** uses three independent processes per primary cell with 12 discarded warm-up evaluations and 32 samples each. Each primary sample times evaluation and then `renderToStaticMarkup` separately. The paired total includes both. A separate evaluation-only control excludes rendering. The driver serializes the processes and interleaves configurations with a fixed seed.
- **Cold** uses one measured evaluation and render per fresh process, with 21 independent processes per cell. The evaluation timer starts after importing the NMRC RSC entry, loading the SSR renderer and constructing the fixture inputs. The initial evaluator dispatch, active CAST imports and first timed raw compilation are inside the evaluation timer. The entry import, scenario setup and whole-process wall time are retained separately in the raw records.
- **Memory** uses separate processes with `--expose-gc`. The worker captures a setup checkpoint and discards 15 warm-ups. It then evaluates each workload 36 to 180 times, recording post-GC heap and RSS at six equally spaced checkpoints. Two follow-up workloads extend the measured sequence to 240 and 480 calls. The worker discards evaluation results, takes pre-GC snapshots at each interval and skips SSR rendering. Peak RSS is the OS process high-water mark from `process.resourceUsage().maxRSS`, so it includes setup, warm-up and collections. Heap deltas are post-GC retained-heap indicators.
- **Attribution** runs separately with 6 warm-ups and 12 samples in each of three processes per cell. Node module load hooks add clocks in memory to the exact emitted NMRC module and installed utility modules. Each tally is inclusive of its named operation. In particular, `assemble` includes utility composition and output identity registration, and utility composition includes its own validation and native cloning. Main timing and memory workers use unmodified production modules.
- **Counting** uses ordinary remark and rehype observers in separate untimed evaluations. It counts visited input AST nodes, visited composed output nodes and one compiler pass per reached document. The ordinary node counts include ESM and formatting nodes present at the observation point. Composed output excludes ESM at snapshot assembly. All counts include the tree root.
- **Follow-up controls** alternate SCF, flag-only and disabled-tuple evaluations in a balanced order within each of three processes to reduce process-level noise for small inactive costs. These runs exclude SSR from the measured iterations. A separate tail run records overlaps between evaluation windows and Node GC performance entries and repeats three cold cells with unusually long samples.
- **Heap attribution** examines V8 heap snapshots after the final memory checkpoint in separate processes with a restricted environment. The probe identifies `WeakMap` backing tables and their named context retainers. It records aggregate shallow sizes and discards the snapshots. Snapshot capture occurs after the reported RSS and heap checks.

Median is the midpoint of the sorted sample distribution. P95 is the nearest-rank 95th percentile. Raw records also contain independent-process medians, enabling comparisons with process-to-process variability. Latency is wall time on a single host. Memory values are converted from bytes or KiB to MiB.

The completed audit recorded 1,068 independent processes in 295 configuration cells across 13 workloads. The 26-process smoke batch is archived separately from these results.

The timed transformer is either an empty function or a heading collector that traverses the stage tree, extracts fixture heading text in order and writes it to the analysis VFile. Counting checks confirm the collected headings match the expected output count. The no-op path measures the architecture around an effective registration. The phase probe separately times the collector body.

## Workloads and equivalence

Each block is a heading followed by a paragraph containing emphasis, inline code and a link. The generator includes single documents, independent imports, repeated occurrences, nested chains and a diamond where a shared leaf is rendered twice. Relative specifiers resolve to canonical fixture file URLs. Raw child sources and precompiled child modules are generated from the same MDX.

Standard MDX uses native imports of the precompiled child modules. MRF uses registered precompiled namespaces, with a native-fallback control that loads the same precompiled files as Standard MDX. SCF and all CAST variants compile raw children during each evaluation. The single-document rows avoid this difference. Across a graph the output can be compared, while timing also reflects whether child compilation happens inside the request. Cold MRF preloading is recorded as setup. Standard MDX and MRF native fallback load child modules at the first timed import. Their warm runs use the native module cache.

Unused-registry controls use 0, 10,000 and 100,000 unreachable entries, constructed outside the timer. Additional untimed checks make these entries throw on value access. A combined SCF + explicit MRF control exercises the duplicate-key validation path. The runtime function cache is enabled by default. Separate cache-off measurements leave MDX compilation in place and bypass constructed-function reuse.

Every workload produced the same HTML hash across its tested rendering scenarios. The 48-independent and 48-repeated graphs both produced 4,366 composed mdast nodes and 5,287 composed HAST nodes. Their SCF compiler counts were 49 and 2, respectively, including the root. In the diamond the shared leaf contributed to two of the four source occurrences with four compilations in total. The 100,000-entry count probes left unreachable values unread and kept the diamond at four compilations.

## Reproduction

Run these commands from the worktree root with its installed lockfile dependencies.

```sh
npm run build
node archive/mr25-probes/mr25b1/run.mjs quick repro-quick
for suite in warm cold counts controls phases memory tail paired retention heap; do
  node archive/mr25-probes/mr25b1/run.mjs "$suite" "repro-$suite" || exit
done
node archive/mr25-probes/mr25b1/summarize.mjs \
  repro-warm repro-cold repro-counts repro-controls repro-phases repro-memory repro-tail +  repro-paired repro-retention repro-heap
node archive/mr25-probes/mr25b1/tables.mjs
```

The benchmark scripts, generated local fixtures, raw JSONL and summary JSON are under the Git-ignored `archive/mr25-probes/mr25b1/` directory. The run driver refuses to overwrite an existing JSONL. The manifest in each run records the candidate commit, lockfile hash, emitted engine hash and package versions. Set `MR25_DIST` to a private copy of the production `dist` directory to insulate a run from concurrent builds.

The initial memory batch stopped after 55 of 66 processes when a file was missing from the shared `dist` directory. The remaining 11 jobs ran from an isolated copy of the beta.5 build. The resume guard confirmed identical source, compiler configuration, emitted CAST hash and dependency versions. `memory-resume.json` and the resumed JSONL rows record the boundary and revision.

## Performance results

### Fixture sizes

Document counts include the root. Occurrence counts exclude it. Each SCF variant compiled the listed document count per evaluation. Standard and MRF compiled only the root during evaluation.

| Workload      | Input KiB | Documents | Occurrences | Depth | mdast nodes in → out | HAST nodes in → out |
| ------------- | --------- | --------- | ----------- | ----- | -------------------- | ------------------- |
| single-small  | 0.36      | 1         | 0           | 0     | 61 → 61              | 72 → 72             |
| single-medium | 2.90      | 1         | 0           | 0     | 481 → 481            | 576 → 576           |
| single-large  | 17.52     | 1         | 0           | 0     | 2881 → 2881          | 3456 → 3456         |
| wide-4        | 2.72      | 5         | 4           | 1     | 419 → 406            | 504 → 491           |
| wide-16       | 10.10     | 17        | 16          | 1     | 1535 → 1486          | 1848 → 1799         |
| wide-48       | 29.85     | 49        | 48          | 1     | 4511 → 4366          | 5432 → 5287         |
| repeat-4      | 0.91      | 2         | 4           | 1     | 143 → 406            | 174 → 491           |
| repeat-16     | 1.04      | 2         | 16          | 1     | 155 → 1486           | 198 → 1799          |
| repeat-48     | 1.39      | 2         | 48          | 1     | 187 → 4366           | 262 → 5287          |
| flat-12       | 7.64      | 13        | 12          | 1     | 1163 → 1126          | 1400 → 1363         |
| nested-4      | 2.72      | 5         | 4           | 4     | 419 → 406            | 504 → 491           |
| nested-12     | 7.64      | 13        | 12          | 12    | 1163 → 1126          | 1400 → 1363         |
| diamond       | 2.15      | 4         | 4           | 2     | 327 → 406            | 394 → 491           |

### Warm evaluation — median / P95 ms

| Workload      | Standard      | MRF            | SCF             | CAST mdast      | CAST HAST       | CAST both       |
| ------------- | ------------- | -------------- | --------------- | --------------- | --------------- | --------------- |
| single-small  | 1.46 / 2.24   | 1.96 / 2.96    | 1.90 / 2.62     | 3.14 / 4.86     | 3.50 / 5.00     | 4.26 / 5.27     |
| single-medium | 7.45 / 18.04  | 9.62 / 14.49   | 9.76 / 14.70    | 17.83 / 29.51   | 19.70 / 28.46   | 27.71 / 44.01   |
| single-large  | 57.18 / 72.80 | 68.92 / 102.63 | 67.45 / 98.28   | 121.93 / 187.02 | 127.22 / 201.09 | 178.70 / 267.74 |
| wide-4        | 2.49 / 3.45   | 2.98 / 4.14    | 13.93 / 18.47   | 21.65 / 24.98   | 23.31 / 29.00   | 28.12 / 35.90   |
| wide-16       | 3.91 / 5.06   | 4.31 / 6.29    | 43.27 / 75.27   | 73.41 / 120.77  | 77.54 / 148.41  | 102.06 / 163.30 |
| wide-48       | 6.77 / 9.35   | 7.53 / 9.75    | 118.00 / 201.35 | 210.03 / 313.27 | 230.06 / 343.34 | 300.49 / 481.43 |
| repeat-4      | 2.41 / 4.05   | 2.62 / 3.34    | 5.14 / 6.69     | 9.97 / 14.27    | 10.00 / 13.12   | 15.13 / 20.44   |
| repeat-16     | 2.50 / 3.53   | 3.35 / 4.58    | 5.77 / 8.42     | 17.51 / 19.27   | 20.10 / 23.99   | 31.32 / 39.82   |
| repeat-48     | 3.45 / 5.14   | 4.35 / 6.44    | 6.90 / 9.07     | 43.29 / 88.56   | 50.20 / 100.79  | 83.85 / 146.60  |
| flat-12       | 3.25 / 5.06   | 3.81 / 5.35    | 33.90 / 99.91   | 54.62 / 73.87   | 56.75 / 77.73   | 76.06 / 121.26  |
| nested-4      | 2.04 / 3.03   | 2.66 / 3.92    | 14.33 / 26.31   | 22.41 / 32.05   | 23.13 / 27.40   | 30.44 / 47.54   |
| nested-12     | 1.95 / 3.02   | 2.31 / 3.07    | 39.30 / 53.84   | 61.58 / 87.10   | 62.80 / 95.53   | 82.91 / 167.38  |
| diamond       | 2.26 / 3.43   | 2.58 / 3.24    | 12.66 / 16.84   | 18.32 / 23.83   | 18.47 / 22.61   | 25.42 / 39.78   |

### Warm evaluation + SSR — median / P95 ms

| Workload     | Standard      | MRF            | SCF             | CAST mdast      | CAST HAST       | CAST both       |
| ------------ | ------------- | -------------- | --------------- | --------------- | --------------- | --------------- |
| single-small | 1.54 / 2.33   | 2.06 / 3.05    | 1.99 / 2.69     | 3.24 / 4.99     | 3.58 / 5.21     | 4.35 / 5.36     |
| single-large | 57.76 / 73.33 | 69.55 / 103.46 | 68.15 / 98.87   | 122.52 / 187.61 | 127.88 / 201.67 | 179.65 / 268.51 |
| wide-16      | 4.28 / 5.63   | 4.73 / 6.87    | 43.88 / 76.13   | 74.10 / 121.54  | 78.20 / 149.04  | 102.76 / 164.26 |
| wide-48      | 7.69 / 10.32  | 8.51 / 10.89   | 119.66 / 203.03 | 211.59 / 314.90 | 232.34 / 345.17 | 302.17 / 483.09 |
| repeat-48    | 4.28 / 6.45   | 5.24 / 7.92    | 7.84 / 10.56    | 44.11 / 90.09   | 52.20 / 102.26  | 84.68 / 147.42  |
| nested-12    | 2.47 / 3.69   | 2.78 / 3.53    | 39.87 / 54.65   | 62.19 / 87.77   | 63.36 / 97.77   | 83.48 / 167.90  |
| diamond      | 2.48 / 3.88   | 2.80 / 3.48    | 12.93 / 17.12   | 18.56 / 24.14   | 18.70 / 22.84   | 25.75 / 40.03   |

### Cold evaluation and SSR — median / P95 ms

| Workload     | Scenario     | Evaluation      | Evaluation + SSR | RSC entry median | Setup median | Process wall median |
| ------------ | ------------ | --------------- | ---------------- | ---------------- | ------------ | ------------------- |
| single-small | standard     | 22.94 / 24.27   | 28.37 / 30.67    | 198.51           | 0.01         | 344.58              |
| single-small | mrf          | 30.67 / 35.04   | 36.25 / 40.83    | 201.57           | 0.03         | 355.86              |
| single-small | scf          | 31.53 / 35.07   | 36.95 / 52.72    | 194.00           | 0.02         | 356.09              |
| single-small | mdast        | 40.35 / 47.28   | 45.81 / 54.25    | 201.62           | 0.13         | 376.06              |
| single-small | hast         | 39.95 / 48.79   | 45.57 / 105.93   | 192.33           | 0.14         | 363.85              |
| single-small | both         | 45.64 / 54.31   | 51.81 / 62.34    | 203.63           | 0.14         | 380.28              |
| single-small | scf-flag     | 31.81 / 36.17   | 37.36 / 42.54    | 190.38           | 0.02         | 347.31              |
| single-small | scf-disabled | 32.96 / 47.46   | 39.08 / 82.68    | 196.46           | 0.09         | 358.99              |
| wide-16      | standard     | 43.49 / 55.73   | 53.47 / 68.56    | 199.06           | 0.01         | 425.27              |
| wide-16      | mrf          | 48.87 / 96.94   | 59.63 / 124.33   | 194.86           | 8.97         | 396.02              |
| wide-16      | scf          | 125.97 / 226.18 | 136.85 / 240.35  | 197.22           | 0.08         | 470.83              |
| wide-16      | mdast        | 166.12 / 232.82 | 175.96 / 242.65  | 198.66           | 0.19         | 505.90              |
| wide-16      | hast         | 166.26 / 232.25 | 176.17 / 241.72  | 193.66           | 0.19         | 493.13              |
| wide-16      | both         | 204.37 / 232.67 | 215.07 / 244.90  | 199.31           | 0.19         | 553.59              |
| wide-16      | scf-flag     | 126.71 / 181.84 | 137.10 / 193.50  | 196.57           | 0.08         | 453.87              |
| wide-16      | scf-disabled | 126.41 / 194.44 | 136.09 / 204.78  | 197.09           | 0.15         | 456.79              |
| wide-16      | mrf-native   | 57.15 / 69.39   | 68.95 / 80.09    | 202.57           | 0.01         | 394.05              |

### Inactive and heading collection controls — warm evaluation median / P95 ms

| Workload     | SCF           | Flag only      | Disabled tuple | mdast no-op → heading             | HAST no-op → heading              | Both no-op → heading              |
| ------------ | ------------- | -------------- | -------------- | --------------------------------- | --------------------------------- | --------------------------------- |
| single-small | 1.90 / 2.62   | 2.02 / 2.77    | 1.97 / 2.94    | 3.14 / 4.86 → 3.09 / 4.18         | 3.50 / 5.00 → 3.39 / 5.02         | 4.26 / 5.27 → 4.27 / 5.02         |
| single-large | 67.45 / 98.28 | 65.89 / 134.21 | 68.32 / 130.35 | 121.93 / 187.02 → 120.99 / 199.16 | 127.22 / 201.09 → 128.51 / 201.95 | 178.70 / 267.74 → 179.31 / 269.52 |
| wide-16      | 43.27 / 75.27 | 42.50 / 56.22  | 45.75 / 59.77  | 73.41 / 120.77 → 70.57 / 134.10   | 77.54 / 148.41 → 74.43 / 97.68    | 102.06 / 163.30 → 103.64 / 165.11 |
| repeat-48    | 6.90 / 9.07   | 7.33 / 13.38   | 6.82 / 9.13    | 43.29 / 88.56 → 42.12 / 81.66     | 50.20 / 100.79 → 48.42 / 83.35    | 83.85 / 146.60 → 86.67 / 166.76   |

### Paired inactive controls — median and P95 of within-round evaluation deltas, ms

| Workload     | SCF baseline median | Flag-only delta median / P95 | Disabled tuple delta median / P95 |
| ------------ | ------------------- | ---------------------------- | --------------------------------- |
| single-small | 1.64                | -0.02 / 0.72                 | 0.04 / 0.74                       |
| wide-16      | 40.37               | 0.05 / 4.32                  | 0.15 / 5.29                       |

### Unused registry controls — warm evaluation median / P95 ms

| Workload     | Unused keys | SCF           | SCF + MRF (0 namespaces) | SCF + MRF (1 namespace) |
| ------------ | ----------- | ------------- | ------------------------ | ----------------------- |
| single-small | 0           | 1.97 / 2.82   | 2.07 / 3.39              | 1.99 / 3.66             |
| single-small | 10000       | 2.09 / 4.35   | 4.38 / 5.60              | 4.14 / 5.15             |
| single-small | 100000      | 1.84 / 2.89   | 41.69 / 52.46            | 42.82 / 54.50           |
| diamond      | 0           | 11.46 / 15.22 | 11.25 / 15.51            | 11.95 / 16.63           |
| diamond      | 10000       | 10.80 / 14.14 | 13.75 / 19.34            | 13.68 / 19.86           |
| diamond      | 100000      | 11.26 / 13.30 | 52.00 / 68.28            | 52.57 / 75.67           |

### Matched native import control — warm evaluation median / P95 ms

| Workload  | Standard native | MRF native fallback | MRF preloaded namespaces |
| --------- | --------------- | ------------------- | ------------------------ |
| wide-16   | 3.91 / 5.06     | 4.75 / 7.33         | 4.31 / 6.29              |
| nested-12 | 1.95 / 3.02     | 2.48 / 3.15         | 2.31 / 3.07              |

### Runtime function cache control — warm evaluation median / P95 ms

| Workload     | Scenario | Cache enabled   | Cache disabled  |
| ------------ | -------- | --------------- | --------------- |
| single-small | scf      | 1.90 / 2.62     | 1.92 / 3.18     |
| single-small | both     | 4.26 / 5.27     | 4.19 / 5.22     |
| single-large | scf      | 67.45 / 98.28   | 75.76 / 135.79  |
| single-large | both     | 178.70 / 267.74 | 187.74 / 260.67 |
| wide-16      | scf      | 43.27 / 75.27   | 41.59 / 91.95   |
| wide-16      | both     | 102.06 / 163.30 | 100.72 / 148.65 |

### Separate evaluation-only process control — median / P95 ms

| Workload     | Scenario | Evaluation with SSR after timer | Evaluation-only process |
| ------------ | -------- | ------------------------------- | ----------------------- |
| single-small | scf      | 1.90 / 2.62                     | 1.88 / 2.94             |
| single-small | both     | 4.26 / 5.27                     | 4.17 / 5.07             |
| repeat-48    | scf      | 6.90 / 9.07                     | 7.02 / 9.82             |
| repeat-48    | both     | 83.85 / 146.60                  | 86.87 / 149.14          |

### Phase attribution — median per evaluation, ms

Snapshot and assembly are inclusive. The native clone and validation columns sum component medians from both capture and assembly for each stage. Root children validation is part of the validation column. Heading body time comes from the separate heading-collection phase run.

| Workload     | Stage in dual-stage CAST | Snapshot | Assembly | Native clone | Clone validation | Root children validation | Heading body |
| ------------ | ------------------------ | -------- | -------- | ------------ | ---------------- | ------------------------ | ------------ |
| single-small | mdast                    | 0.48     | 0.57     | 0.52         | 0.41             | 0.08                     | 0.01         |
| single-small | hast                     | 0.51     | 0.74     | 0.62         | 0.51             | 0.09                     | 0.01         |
| single-large | mdast                    | 24.89    | 29.45    | 22.64        | 26.15            | 5.46                     | 0.13         |
| single-large | hast                     | 26.68    | 35.92    | 26.03        | 32.28            | 6.35                     | 0.19         |
| wide-16      | mdast                    | 14.36    | 12.88    | 13.47        | 10.18            | 0.10                     | 0.09         |
| wide-16      | hast                     | 15.40    | 15.79    | 14.92        | 11.96            | 0.13                     | 0.13         |
| repeat-48    | mdast                    | 1.53     | 30.22    | 16.17        | 9.09             | 0.17                     | 0.29         |
| repeat-48    | hast                     | 2.33     | 35.62    | 19.28        | 11.56            | 0.23                     | 0.37         |
| nested-12    | mdast                    | 10.30    | 8.93     | 9.72         | 6.76             | 0.07                     | 0.09         |
| nested-12    | hast                     | 11.03    | 10.96    | 10.98        | 7.66             | 0.07                     | 0.13         |
| diamond      | mdast                    | 3.05     | 3.63     | 3.35         | 2.46             | 0.07                     | 0.02         |
| diamond      | hast                     | 3.36     | 4.02     | 3.65         | 2.62             | 0.08                     | 0.04         |

## Memory results

### Memory after forced GC and process peak RSS — median across three processes, MiB

| Workload     | Scenario         | Heap warm | Heap end | Heap Δ warm → end | Heap Δ midpoint → end | RSS warm | RSS end | Peak RSS (range)       |
| ------------ | ---------------- | --------- | -------- | ----------------- | --------------------- | -------- | ------- | ---------------------- |
| single-small | standard         | 13.04     | 13.15    | 0.10              | 0.08                  | 79.27    | 83.46   | 83.46 (81.92–85.63)    |
| single-small | mrf              | 13.23     | 13.38    | 0.14              | 0.08                  | 81.32    | 83.40   | 83.40 (82.50–83.81)    |
| single-small | scf              | 13.27     | 13.42    | 0.14              | 0.08                  | 80.74    | 84.01   | 84.01 (81.81–84.52)    |
| single-small | mdast            | 13.51     | 13.67    | 0.16              | 0.10                  | 79.98    | 98.65   | 98.65 (98.47–100.19)   |
| single-small | hast             | 13.51     | 13.66    | 0.16              | 0.09                  | 80.25    | 98.30   | 98.30 (98.27–99.68)    |
| single-small | both             | 13.61     | 13.80    | 0.19              | 0.13                  | 81.02    | 99.68   | 99.68 (99.21–99.69)    |
| single-small | scf-flag         | 13.27     | 13.42    | 0.14              | 0.08                  | 80.27    | 82.74   | 82.74 (82.49–83.10)    |
| single-small | scf-disabled     | 13.28     | 13.43    | 0.14              | 0.08                  | 80.24    | 82.00   | 82.00 (81.91–82.52)    |
| single-large | scf              | 13.66     | 13.78    | 0.12              | 0.16                  | 291.45   | 296.51  | 301.55 (301.27–305.19) |
| single-large | mdast            | 13.89     | 14.01    | 0.11              | 0.20                  | 292.78   | 299.84  | 309.68 (307.84–311.94) |
| single-large | hast             | 15.06     | 14.04    | -1.04             | 0.22                  | 295.05   | 301.74  | 311.17 (309.52–314.88) |
| single-large | both             | 14.02     | 14.13    | 0.11              | 0.22                  | 269.02   | 296.73  | 310.07 (303.66–322.29) |
| single-large | both (cache off) | 14.01     | 14.13    | 0.13              | 0.22                  | 289.84   | 294.49  | 308.58 (308.27–315.67) |
| wide-16      | scf              | 14.45     | 14.68    | 0.23              | 0.18                  | 108.96   | 143.26  | 143.54 (143.20–144.70) |
| wide-16      | mdast            | 14.96     | 15.32    | 0.36              | 0.21                  | 147.81   | 215.25  | 215.59 (214.21–219.11) |
| wide-16      | hast             | 15.08     | 15.32    | 0.24              | 0.21                  | 152.83   | 216.44  | 216.63 (216.46–218.86) |
| wide-16      | both             | 15.35     | 15.57    | 0.23              | 0.21                  | 152.35   | 225.20  | 225.80 (224.26–227.34) |
| wide-16      | both (cache off) | 15.24     | 15.55    | 0.30              | 0.23                  | 151.57   | 224.75  | 225.15 (225.14–227.34) |
| repeat-48    | scf              | 13.99     | 14.02    | 0.03              | 0.05                  | 84.44    | 102.28  | 102.54 (101.62–103.85) |
| repeat-48    | both             | 17.87     | 19.48    | 1.61              | 0.13                  | 203.89   | 244.12  | 244.52 (242.53–247.00) |
| wide-48      | scf              | 15.40     | 15.20    | -0.20             | 0.24                  | 157.37   | 218.36  | 218.36 (215.80–219.28) |
| wide-48      | both             | 18.26     | 18.09    | -0.16             | 0.26                  | 256.30   | 259.51  | 259.75 (258.64–281.68) |

### Extended retained-heap control — median across three processes, MiB

| Workload     | Scenario | Evaluations per process | Heap warm | Heap midpoint | Heap end | Heap Δ midpoint → end | Peak RSS |
| ------------ | -------- | ----------------------- | --------- | ------------- | -------- | --------------------- | -------- |
| single-small | scf      | 480                     | 13.29     | 13.45         | 13.59    | 0.14                  | 103.11   |
| single-small | both     | 480                     | 13.63     | 13.82         | 13.99    | 0.16                  | 103.77   |
| repeat-48    | scf      | 240                     | 14.01     | 14.25         | 14.36    | 0.11                  | 138.98   |
| repeat-48    | both     | 240                     | 17.87     | 34.60         | 42.59    | 0.18                  | 388.00   |

The extended `repeat-48` dual-stage workers ended between 34.59 and 42.64 MiB after forced GC. The reported midpoint-to-end delta is calculated within each worker before taking the median. One worker jumped by about 8 MiB after the midpoint, while the other two changed by at most 0.18 MiB.

### WeakMap backing storage on repeat-48

| Scenario                      | Cache | Evaluations after warm-up | Post-GC heap (MiB) | Peak RSS (MiB) | Provenance tables (MiB) |
| ----------------------------- | ----- | ------------------------- | ------------------ | -------------- | ----------------------- |
| Both stages, early checkpoint | On    | 6                         | 17.76              | 184.05         | 3.50                    |
| SCF control                   | On    | 240                       | 14.36              | 138.61         | 0.00                    |
| Both stages                   | Off   | 240                       | 42.58              | 391.05         | 28.00                   |
| Both stages, run 1            | On    | 600                       | 46.02              | 457.46         | 32.00                   |
| Both stages, run 2            | On    | 600                       | 45.94              | 465.03         | 32.00                   |

At checkpoints 400, 500 and 600, both dual-stage runs stayed within 45.85–46.02 MiB after GC. The 240-call cache-off diagnostic still retained 28 MiB in provenance tables. Disabling constructed-function reuse therefore did not prevent the retained table capacity.

## Findings and recommendations

| Finding                                                                                        | Classification           | Evidence and recommendation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MRF adds work even without an import                                                           | Expected cost            | The warm evaluation medians moved from 1.46 to 1.96 ms on the small document, from 7.45 to 9.62 ms on the medium document, and from 57.18 to 68.92 ms on the large document. With the same native precompiled imports, MRF fallback added 0.84 ms on `wide-16` and 0.53 ms on `nested-12`.                                                                                                                                                                                                                                                                                                                                                                                                          |
| SCF scales with the number of unique reachable documents                                       | Expected cost            | The 5-, 17- and 49-document wide graphs took 13.93, 43.27 and 118.00 ms. For the additional six-block documents in these fixtures, the differences correspond to roughly 2.3–2.4 ms per added document. Preloaded MRF remains a lower runtime-cost option when precompilation is available.                                                                                                                                                                                                                                                                                                                                                                                                         |
| CAST stages have substantial content-dependent cost                                            | Expected cost            | On `wide-16`, mdast, HAST and both added 30.14, 34.27 and 58.79 ms over SCF. On `single-large`, both moved the median from 67.45 to 178.70 ms. Enable the specific stage an analysis needs when request latency matters.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| First-use cost includes lazy module loading and cold compilation                               | Expected cost            | On `single-small`, SCF evaluated in 31.53 ms cold and dual-stage CAST in 45.64 ms. Their warm medians were 1.90 and 4.26 ms. The separate RSC entry import was about 190–204 ms at the median across the cold cells. Cold deltas cover the feature's first-use path and do not isolate the loader from compilation or JIT effects.                                                                                                                                                                                                                                                                                                                                                                  |
| Repeated output increases CAST expansion while raw compilation stays bounded by unique sources | Expected cost            | At 4, 16 and 48 uses of a single raw child, SCF took 5.14, 5.77 and 6.90 ms. Dual-stage CAST took 15.13, 31.32 and 83.85 ms. At 48 uses with identical HTML, SCF took 118.00 ms with 48 independent children and 6.90 ms with one repeated child.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Nested graph shape adds moderate overhead in the tested cases                                  | Expected cost            | At 13 unique documents and matched HTML, `flat-12` and `nested-12` took 33.90 and 39.30 ms with SCF, and 76.06 and 82.91 ms with dual-stage CAST. The chain distributes import lowering across multiple documents, which prevents a clean depth-only attribution. The diamond output includes both leaf occurrences while the leaf contributes one compilation.                                                                                                                                                                                                                                                                                                                                     |
| Combined SCF and explicit MRF scan unused source keys                                          | Optimization opportunity | At 100,000 unused keys, the small document stayed below 2 ms with SCF alone. With both flags enabled it took 41.69 ms with no namespace registry and 42.82 ms with one registered namespace, compared with 2.07 and 1.99 ms at zero unused keys. The diamond gained about 41 ms in both combined controls. The value-access probes found zero unreachable reads. The source confirms an own-key enumeration before compilation. Evaluate a fast path for an omitted namespace registry and benchmark checking namespace keys against sources when namespace registries are small. Preserve duplicate-key semantics. [Combined evaluator](../../../src/rsc/evaluate-with-source-composition.tsx#L48) |
| The runtime function cache does not account for the CAST cost                                  | Expected cost            | Cache opt-out left the small dual-stage result around 4.2 ms and `wide-16` around 101–102 ms. On `single-large`, opt-out raised the observed medians from 67.45 to 75.76 ms for SCF and 178.70 to 187.74 ms for both stages. The process ranges overlap at the edges for these larger controls. Raw compilation and AST work remain in scope on either setting.                                                                                                                                                                                                                                                                                                                                     |
| Snapshot capture and expansion explain most of the CAST overhead                               | Expected cost            | The phase probe counted 2 snapshot clones and 49 assembly clones per stage on `repeat-48`. The corresponding `wide-16` counts were 17 and 17. NMRC delegates both sets of copies to the stage utilities. On `single-large`, native cloning and clone validation across both stages totaled roughly 107 ms in the phase runs. The measured remainder in NMRC for import extraction, ESM removal, ordinary and output identity registration, and assembly setup was about 1.8 ms in total for this fixture.                                                                                                                                                                                           |
| The standalone utilities revisit root children during validation                               | Optimization opportunity | Each utility validates root children in `validateTree` and subsequently validates the complete root for the clone budget. The first root-children pass alone measured 5.46 ms for mdast and 6.35 ms for HAST on `single-large`. Benchmark a shared root-validation result upstream while retaining structural, metadata and post-clone checks. The timed pass gives the scale of the opportunity. A speedup requires a prototype and measurement.                                                                                                                                                                                                                                                   |
| Heading collection contributes little to these measured workloads                              | Expected cost            | The collector body cost about 0.32 ms across both stages on `single-large` and 0.66 ms on `repeat-48`. The no-op transformer runner took roughly 0.02 ms per stage there. Independent whole-evaluation runs can show a lower median with the collector because the plugin's own cost is smaller than process-to-process variation.                                                                                                                                                                                                                                                                                                                                                                  |
| Inactive CAST has no material median cost in the tested workloads                              | Expected cost            | The flag-only paired median deltas were −0.02 ms on `single-small` and +0.05 ms on `wide-16`. The disabled-tuple deltas were +0.04 and +0.15 ms and individual process deltas changed sign. For both controls the load probe found only the SCF evaluator. Each active single-stage control loaded the engine, transformer runner and its own stage utility.                                                                                                                                                                                                                                                                                                                                        |
| Active CAST can materially increase process memory footprint                                   | Expected cost            | The measured median peak RSS rose from 143.54 to 225.80 MiB on `wide-16` and from 102.54 to 244.52 MiB on `repeat-48` when both stages were enabled. At the last forced collection the corresponding SCF-to-CAST heap increases were 0.89 and 5.46 MiB. Size memory headroom against representative graphs and actual deployment concurrency.                                                                                                                                                                                                                                                                                                                                                       |
| Repeated dual-stage composition retains provenance table capacity                              | Optimization opportunity | Two 600-call runs ended at 45.94 and 46.02 MiB after forced GC, with 32 MiB in three WeakMap backing tables in each process. V8 attributed 16 MiB to NMRC's `documentIds` and 8 MiB to each utility's `sourceIds`. This accounts for the persistent heap increase without establishing persistent live AST retention. Both runs flattened near 46 MiB after the initial increase. Peak RSS reached 457–465 MiB. Prioritize a provenance-lifetime investigation for repeated dual-stage workloads on memory-constrained servers. Preserve node identity lookup semantics. [NMRC document identity registry](../../../src/lib/source-composition/node-document-id.ts#L6)                              |

## Limitations and release readiness

The workload uses one x86_64 host, one Node/React combination, sequential evaluation and synthetic Markdown content. Local filesystem page caches remain across cold processes. The measured SSR path renders React to static markup. It does not cover React streaming, deployment bundlers, concurrency or application-specific analysis plugins.

The tails are sensitive to process conditions. For example, the initial `flat-12` SCF P95 of 99.91 ms was 41.23 ms in the GC-observed follow-up, which still contained a 119.16 ms evaluation with 3.31 ms of overlapping GC. The small cold HAST and disabled-tuple evaluation-plus-SSR P95s moved from 105.93 and 82.68 ms to 50.74 and 42.42 ms in fresh processes. The small cold SCF control exhibited long samples in the repeat. The outliers are preserved. The follow-up did not establish GC or CAST as their sole cause.

The audit reproduced material CPU and RSS costs for large dual-stage requests. The 600-call runs stabilized near 46 MiB after their last heap allocation step. No release-blocking finding was established for the measured configurations. The observed 457–465 MiB peak RSS warrants comparing real consumer workloads against their deployment memory budget in MR25B.2 before using both stages at this scale.

The production build completed with 100% type coverage (4,657/4,657). The benchmark compiled and counted the expected documents and matched HTML hashes across the rendering scenarios. Production source, public API, tests and dependencies were outside the audit changes. MR25B.2 consumer and bundler work awaits maintainer review.
