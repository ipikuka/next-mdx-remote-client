# Unified v2 to v3.1 performance audit

This comparison measures the published v2.1.14 and v3.0.0 artifacts and a local v3.1.0 release candidate. Measurements were collected on Intel Core i7-9750H CPU @ 2.60GHz (12 logical CPUs, 16 GiB RAM), macOS 26.7.3 x86_64, Node.js v24.22.3 (V8 13.6.233.17-node.63), npm 12.2.3 and React/React DOM 19.3.1. The browser was Chrome 158.0.8127.109. Builds used Vite 7.3.8, Next.js 16.5.1 and its bundled Webpack 5.98.0. Browser measurements used Playwright 1.65.2. Next App Router uses its bundled React 19.3.0-canary-89d7b2b4-20261123 in every Next comparison.

OFF uses the standard APIs with the registry and serialization flag omitted. ON sets `enableModuleResolution: true` for CSR and passes a registry to execution. The RSC ON column uses registry-only resolution for the direct imports-free comparison. Rows labeled hybrid use the default fallback policy. Older releases have N/A for calls requiring the registry or raw MDX preparation.

## Artifacts

| Candidate    | Git commit                                 | Artifact                                  | SHA-256                                                            |
| ------------ | ------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------------ |
| 2.1.14       | `9c45f9e36efa1fa193d20ee14c5e2a9903e2ce7f` | `next-mdx-remote-client-2.1.14.tgz`       | `0079e8e3252e56ea69e79a986d068496505ede2b666f8da6c5cbbe80059c1905` |
| 3.0.0        | `2d5198faddc03e64c510fdf8559d58c559f947a4` | `next-mdx-remote-client-3.0.0.tgz`        | `0a383e0d2ce95200f5faa7ce4f93228565efa9b46ba43d78d0f0e7d630d327c5` |
| 3.1.0-beta.3 | `391f86e14a6bac7e015af8315372e0aa7db2d83a` | `next-mdx-remote-client-3.1.0-beta.3.tgz` | `09d54ae92374b12b74b6ba1b91adc39b481392427c02e736343afaec4832d5f5` |

The two published archives were obtained with `npm pack` from npm. The candidate was built and packed from the experimental worktree without changing the package version. The Node/Vite fixtures use one peer and dependency tree, with the v2 package's Babel 7 dependencies nested in its own extracted package. Next fixtures copy the same dependency tree into independent directories and install the corresponding package archive. Shared MDX compiler and React packages resolve to the same versions. v2 uses `@babel/code-frame@7.29.17`, its matching validator and `js-tokens@4.0.0`. v3 uses `@babel/code-frame@8.1.5`.

## Historical evidence and reproduction

The [original v3 runtime suite](https://github.com/talatkuyuk/next-mdx-remote-client-benchmarks) supplied the repeated-source, changed-input, lifecycle and lazy checkpoints. [MR10B](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR10B-COST-ANALYSIS.md) supplied route-level bundle accounting and isolation checks. [MR12](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR12-GETTER-COST.md) supplied V8 sampling methodology. [MR13C](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13C-RELEASE-AUDIT.md) supplied the native-miss control, raw dependency scenarios and import ordering evidence. All numerical comparisons in this report come from the new runs. Earlier studies used different artifacts, workloads or browser/toolchain versions.

From the NMRC worktree, the harness lives in `../../nmrc-projects/nmrc-module-resolution/benchmarks/unified-v3-audit`. It reuses `benchmarks/shared/core.mjs`, the verified fixtures manifest and the existing browser tools, and reads the existing Next consumer dependencies without writing to that application. Use `NMRC_AUDIT_CANDIDATE_COMMIT` if the packed candidate is from a different commit than the checked-out documentation.

```sh
cd ../../nmrc-projects/nmrc-module-resolution/benchmarks/unified-v3-audit
node setup.mjs
NODE_ENV=production node node-bench.mjs timing
NODE_ENV=production node node-bench.mjs memory
NODE_ENV=production node phase-probes.mjs
NODE_ENV=production node browser-bench.mjs react
NODE_ENV=production node browser-bench.mjs react-confirmation
NODE_ENV=production node browser-bench.mjs vite
NODE_ENV=production node browser-bench.mjs next
node summarize.mjs
```

The `artifacts/` directory holds the three candidate tarballs and v2's nested Babel dependencies. `results/environment.json`, `browser.json` and the pack records hold artifact and environment details. `results/timing-*.json`, `phase-*.json`, `memory-*.json`, `react-*.json`, `vite-*.json` and `next-*.json` retain raw samples, validation counters or file-level measurements. `results/summary.json` retains run medians, pooled IQR, independent-run ranges, reference deltas and paired-delta ranges. Next command and framework output is in `results/next-*-build.log` and `results/next-*-start.log`. The previous public summary is retained separately in `results/prior-migration-benchmark.md`. Do not run timing modes concurrently with each other or with builds.

## Measurement methodology

The imports-free fixtures are 2,048, 10,240 and 51,200 bytes. Compiler-only timing uses a prepared VFile. Public compilation and RSC timing include their normal preparation and output contracts. Execution fixtures append a small exported function that reads scope and frontmatter. The harness verifies matching rendered HTML, option-specific inputs and the v3.1.0 `mod.default` contract outside the timed loops.

Each Node timing case uses five processes per configuration, with rotated release order, 10 warm-up batches and 100 measured samples. The more expensive 50 KiB compilation and cold/unique/churn cases use five warm-ups and 15 samples. The fixed warm batch is 32, 8 or 4 calls for 2, 10 or 50 KiB. Concurrent execution measures eight operations together and normalizes per completed operation. All sampled durations are retained. The primary number is the median of run medians. Dispersion is the pooled sample IQR, with the min–max of independent-run medians in brackets. Percentage deltas use the corresponding release or feature-off median.

Browser timings use `MDXClient` with production React, five new browser pages per release/configuration, two warm-up batches per case and eight sampled batches per page. Browser behavior is checked separately with execution, mount and unmount counters. A direct `hydrate` control checks 100 parent updates. The lazy callback is controlled so timing does not depend on real idle availability. React 18 was outside the primary comparison and was not timed here.

## Timings

### Compilation in milliseconds

| Scenario           | v2.1.14                        | v3.0.0                         | v3.1.0 OFF                     | v3.1.0 ON                      | v3.0 vs v2 | OFF vs v3.0 |
| ------------------ | ------------------------------ | ------------------------------ | ------------------------------ | ------------------------------ | ---------- | ----------- |
| serialize · 2 KiB  | 6.42 / 1.99 [5.70–8.13]        | 6.67 / 1.57 [5.52–7.26]        | 6.83 / 1.14 [5.64–6.99]        | 8.13 / 1.07 [7.18–8.14]        | +3.8%      | +2.3%       |
| serialize · 10 KiB | 34.86 / 6.16 [32.27–40.42]     | 34.07 / 4.27 [30.04–37.27]     | 35.42 / 4.58 [31.97–37.00]     | 44.30 / 4.36 [38.81–46.04]     | -2.3%      | +4.0%       |
| serialize · 50 KiB | 215.40 / 31.98 [190.20–237.72] | 212.58 / 26.38 [195.98–228.83] | 214.21 / 16.86 [196.52–224.97] | 256.76 / 25.37 [237.53–268.26] | -1.3%      | +0.8%       |
| compile · 2 KiB    | 6.60 / 1.95 [5.47–7.55]        | 5.82 / 1.08 [5.47–6.78]        | 6.46 / 1.33 [6.21–7.46]        | 7.63 / 1.27 [6.89–8.61]        | -11.9%     | +11.0%      |
| compile · 10 KiB   | 33.47 / 9.15 [30.55–41.89]     | 33.41 / 3.89 [31.10–36.33]     | 35.36 / 4.28 [30.65–35.68]     | 43.40 / 4.87 [37.21–44.44]     | -0.2%      | +5.8%       |
| compile · 50 KiB   | 213.95 / 67.18 [187.86–315.85] | 211.47 / 19.30 [191.67–218.94] | 219.53 / 31.24 [186.98–236.67] | 255.60 / 19.82 [234.92–264.48] | -1.2%      | +3.8%       |
| evaluate · 2 KiB   | 6.21 / 1.55 [5.55–6.78]        | 6.24 / 1.17 [5.72–7.12]        | 6.42 / 0.98 [6.15–7.20]        | 7.97 / 1.07 [7.43–8.20]        | +0.5%      | +2.8%       |
| evaluate · 10 KiB  | 35.96 / 5.86 [30.41–39.55]     | 34.43 / 3.77 [30.20–35.35]     | 34.67 / 5.57 [30.24–36.86]     | 43.50 / 3.79 [40.47–44.24]     | -4.2%      | +0.7%       |
| evaluate · 50 KiB  | 221.27 / 70.93 [189.73–322.07] | 208.86 / 20.74 [186.51–212.86] | 209.91 / 25.06 [187.83–225.60] | 271.18 / 31.50 [247.41–273.03] | -5.6%      | +0.5%       |

### Execution and cache workload in microseconds per operation

| Scenario                      | v2.1.14                             | v3.0.0                              | v3.1.0 OFF                          | v3.1.0 ON                            | v3.0 vs v2 | OFF vs v3.0 |
| ----------------------------- | ----------------------------------- | ----------------------------------- | ----------------------------------- | ------------------------------------ | ---------- | ----------- |
| cold-function · 2 KiB         | 175.48 / 30.10 [151.77–228.06]      | 227.48 / 39.84 [216.38–291.94]      | 240.18 / 21.94 [226.81–245.77]      | 227.75 / 23.24 [218.81–250.26]       | +29.6%     | +5.6%       |
| cold-function · 10 KiB        | 1089.57 / 650.88 [995.10–2028.94]   | 1277.91 / 528.35 [1180.04–1563.58]  | 1347.09 / 496.61 [1013.32–1361.23]  | 1209.33 / 581.33 [1110.38–1334.84]   | +17.3%     | +5.4%       |
| cold-function · 50 KiB        | 3843.96 / 1551.32 [3090.95–6085.31] | 4459.80 / 643.29 [3632.28–4668.17]  | 4085.19 / 461.16 [3455.06–4512.62]  | 4254.51 / 987.64 [3657.80–5482.84]   | +16.0%     | -8.4%       |
| sync · 2 KiB                  | 37.90 / 6.03 [32.88–47.03]          | 1.06 / 0.32 [0.90–1.27]             | 1.01 / 0.22 [0.99–1.12]             | 1.41 / 0.31 [1.36–1.60]              | -97.2%     | -4.9%       |
| sync · 10 KiB                 | 96.45 / 24.57 [76.97–113.80]        | 1.09 / 0.20 [0.88–1.22]             | 1.05 / 0.19 [0.88–1.17]             | 1.38 / 0.14 [1.29–1.43]              | -98.9%     | -3.0%       |
| sync · 50 KiB                 | 618.89 / 200.57 [537.36–1013.46]    | 1.11 / 0.11 [0.98–1.15]             | 1.04 / 0.14 [0.83–1.05]             | 1.34 / 0.19 [1.28–1.61]              | -99.8%     | -6.3%       |
| async · 2 KiB                 | 39.38 / 3.84 [36.77–39.97]          | 1.36 / 0.35 [1.19–1.72]             | 1.37 / 0.18 [1.27–1.45]             | 1.76 / 0.30 [1.66–2.01]              | -96.5%     | +0.4%       |
| async · 10 KiB                | 99.76 / 25.19 [81.92–116.97]        | 1.38 / 0.25 [1.15–1.55]             | 1.39 / 0.23 [1.25–1.60]             | 1.75 / 0.18 [1.64–1.84]              | -98.6%     | +0.4%       |
| async · 50 KiB                | 620.23 / 215.97 [525.97–838.76]     | 1.46 / 0.14 [1.32–1.52]             | 1.38 / 0.17 [1.09–1.40]             | 1.73 / 0.26 [1.64–1.97]              | -99.8%     | -5.3%       |
| concurrent-async · 2 KiB      | 39.01 / 4.73 [34.36–41.40]          | 1.51 / 0.30 [1.34–1.66]             | 1.44 / 0.25 [1.37–1.64]             | 1.74 / 0.48 [1.73–3.81]              | -96.1%     | -4.5%       |
| concurrent-async · 10 KiB     | 97.55 / 21.13 [81.54–103.74]        | 1.41 / 0.21 [1.10–1.57]             | 1.36 / 0.20 [1.25–1.66]             | 1.79 / 0.19 [1.67–1.90]              | -98.5%     | -3.7%       |
| concurrent-async · 50 KiB     | 642.03 / 179.96 [519.24–758.50]     | 1.46 / 0.14 [1.31–1.50]             | 1.38 / 0.20 [1.12–1.42]             | 1.80 / 0.32 [1.61–2.26]              | -99.8%     | -6.0%       |
| changing-scope · 2 KiB        | 38.85 / 8.00 [32.29–45.91]          | 0.98 / 0.20 [0.83–1.15]             | 0.91 / 0.13 [0.85–1.00]             | 1.32 / 0.20 [1.18–1.40]              | -97.5%     | -7.2%       |
| changing-scope · 10 KiB       | 94.06 / 18.59 [81.03–100.74]        | 0.95 / 0.15 [0.78–1.08]             | 0.91 / 0.13 [0.85–1.01]             | 1.24 / 0.09 [1.17–1.29]              | -99.0%     | -3.8%       |
| changing-scope · 50 KiB       | 575.75 / 96.82 [532.37–669.30]      | 1.08 / 0.15 [0.95–1.12]             | 1.01 / 0.15 [0.83–1.05]             | 1.35 / 0.22 [1.23–1.66]              | -99.8%     | -6.3%       |
| changing-frontmatter · 2 KiB  | 38.92 / 7.12 [35.37–47.15]          | 0.98 / 0.19 [0.89–1.12]             | 0.88 / 0.14 [0.79–0.95]             | 1.23 / 0.17 [1.22–1.40]              | -97.5%     | -9.8%       |
| changing-frontmatter · 10 KiB | 90.84 / 19.00 [75.57–101.70]        | 0.94 / 0.13 [0.77–1.09]             | 0.90 / 0.11 [0.81–1.01]             | 1.23 / 0.08 [1.14–1.28]              | -99.0%     | -3.9%       |
| changing-frontmatter · 50 KiB | 590.59 / 87.66 [518.58–638.70]      | 1.05 / 0.12 [0.92–1.08]             | 0.96 / 0.14 [0.82–1.00]             | 1.32 / 0.19 [1.19–1.53]              | -99.8%     | -8.6%       |
| cache-disabled · 2 KiB        | 44.49 / 9.14 [31.05–45.28]          | 38.47 / 6.34 [36.13–48.11]          | 38.43 / 3.88 [32.54–40.76]          | 36.95 / 6.83 [33.61–41.88]           | -13.5%     | -0.1%       |
| cache-disabled · 10 KiB       | 88.06 / 16.95 [73.95–96.63]         | 85.22 / 10.80 [74.47–98.25]         | 91.07 / 16.32 [80.31–103.34]        | 86.78 / 8.95 [85.82–94.09]           | -3.2%      | +6.9%       |
| cache-disabled · 50 KiB       | 623.41 / 151.62 [519.66–1009.02]    | 615.15 / 117.79 [538.01–681.03]     | 610.86 / 75.89 [531.51–615.21]      | 612.44 / 174.86 [552.98–1110.47]     | -1.3%      | -0.7%       |
| cache-churn · 2 KiB           | 45.13 / 16.36 [32.84–51.29]         | 42.02 / 15.56 [36.81–53.17]         | 38.73 / 9.00 [36.42–45.22]          | 39.98 / 15.31 [37.43–53.41]          | -6.9%      | -7.8%       |
| cache-churn · 10 KiB          | 399.14 / 314.59 [338.67–468.75]     | 492.55 / 333.42 [420.25–623.35]     | 468.79 / 253.93 [420.94–546.28]     | 480.10 / 280.14 [467.67–545.88]      | +23.4%     | -4.8%       |
| cache-churn · 50 KiB          | 5259.68 / 4365.73 [2008.85–5853.97] | 3664.07 / 5594.81 [1980.21–4509.83] | 3514.67 / 5694.60 [2177.18–3842.51] | 3513.76 / 6163.47 [2455.56–11670.73] | -30.3%     | -4.1%       |
| unique-source · 2 KiB         | 172.38 / 50.29 [144.16–212.22]      | 209.32 / 39.00 [183.26–235.71]      | 218.55 / 24.95 [183.09–239.28]      | 217.94 / 46.98 [182.13–237.95]       | +21.4%     | +4.4%       |
| unique-source · 10 KiB        | 1973.33 / 1477.02 [1343.76–2128.70] | 2466.44 / 1649.82 [2037.51–3072.22] | 2435.30 / 1440.77 [1898.11–2595.75] | 2183.79 / 1573.53 [2022.39–2556.45]  | +25.0%     | -1.3%       |
| unique-source · 50 KiB        | 4279.38 / 1074.68 [3534.24–5359.23] | 5679.88 / 1293.70 [4850.11–6958.12] | 5491.55 / 1089.65 [5154.52–6244.20] | 6042.06 / 1879.82 [4806.12–11158.63] | +32.7%     | -3.3%       |

### Constructed function lookup or creation only in microseconds

| Scenario | v2.1.14                        | v3.0.0                         | v3.1.0 OFF                     | v3.1.0 ON                      | v3.0 vs v2 | OFF vs v3.0 |
| -------- | ------------------------------ | ------------------------------ | ------------------------------ | ------------------------------ | ---------- | ----------- |
| repeat   | 37.31 / 9.01 [35.87–65.64]     | 0.94 / 0.21 [0.83–1.03]        | 0.91 / 0.25 [0.86–1.50]        | 0.88 / 0.15 [0.85–0.98]        | -97.5%     | -3.2%       |
| disabled | 38.19 / 12.34 [35.95–98.29]    | 36.65 / 3.91 [35.56–45.41]     | 36.63 / 5.54 [34.64–48.53]     | 36.19 / 4.07 [34.22–39.51]     | -4.1%      | -0.0%       |
| unique   | 179.74 / 92.92 [157.43–457.45] | 207.50 / 40.29 [192.31–312.49] | 213.34 / 55.55 [189.19–269.56] | 227.32 / 40.45 [187.06–246.98] | +15.4%     | +2.8%       |

### React updates in milliseconds per batch

| Scenario                   | v2.1.14                           | v3.0.0                         | v3.1.0 OFF                     | v3.1.0 ON                      | v3.0 vs v2 | OFF vs v3.0 |
| -------------------------- | --------------------------------- | ------------------------------ | ------------------------------ | ------------------------------ | ---------- | ----------- |
| stable · small × 1000      | 41.70 / 7.72 [36.60–45.05]        | 8.40 / 0.80 [8.25–8.65]        | 8.25 / 0.82 [7.70–8.75]        | 8.40 / 1.22 [7.85–9.15]        | -79.9%     | -1.8%       |
| stable · 10 KiB × 100      | 201.55 / 18.75 [196.65–219.85]    | 52.55 / 4.10 [49.35–55.05]     | 52.20 / 5.05 [46.85–55.65]     | 59.55 / 6.20 [51.40–60.85]     | -73.9%     | -0.7%       |
| stable · 50 KiB × 100      | 1050.05 / 74.17 [1028.75–1099.65] | 299.60 / 24.27 [288.95–314.25] | 291.30 / 32.55 [275.40–319.90] | 306.50 / 52.80 [277.60–358.40] | -71.5%     | -2.8%       |
| scope · 10 KiB × 100       | 199.65 / 34.03 [191.65–231.60]    | 194.50 / 17.57 [183.75–198.05] | 191.75 / 13.70 [181.55–196.40] | 238.30 / 42.60 [200.90–250.00] | -2.6%      | -1.4%       |
| frontmatter · 10 KiB × 100 | 209.20 / 23.30 [195.70–225.75]    | 184.30 / 17.25 [178.85–199.55] | 191.85 / 13.25 [182.95–194.10] | 205.40 / 65.48 [180.70–254.00] | -11.9%     | +4.1%       |
| source · 10 KiB × 100      | 259.10 / 25.00 [249.90–266.95]    | 293.25 / 39.20 [286.00–296.90] | 290.10 / 32.97 [279.80–306.65] | 293.90 / 53.12 [284.30–357.45] | +13.2%     | -1.1%       |
| modules · 10 KiB × 100     | N/A                               | N/A                            | N/A                            | 199.80 / 18.43 [186.80–216.45] | N/A        | N/A         |

### Interleaved React follow-up in milliseconds per batch

| Scenario                   | v2.1.14 | v3.0.0 | v3.1.0 OFF                     | v3.1.0 ON                      | v3.0 vs v2 | OFF vs v3.0 |
| -------------------------- | ------- | ------ | ------------------------------ | ------------------------------ | ---------- | ----------- |
| 100 updates, stable props  | N/A     | N/A    | 42.55 / 4.20 [41.40–43.40]     | 43.50 / 7.67 [41.35–54.15]     | N/A        | N/A         |
| 100 updates, changed scope | N/A     | N/A    | 205.55 / 24.38 [194.30–231.70] | 222.60 / 52.52 [200.10–285.55] | N/A        | N/A         |

The first sequential browser run measured a +24.3% change after opting in while changing scope. The follow-up measures the same two production builds on alternating pages and reverses OFF/ON order every other run. The follow-up scope delta is +8.3%, and its independent run ranges overlap. Both sets of samples are retained. The size of the browser cost remains uncertain.

### Equivalent native import workloads in milliseconds

| Scenario                                            | v2.1.14                  | v3.0.0                  | v3.1.0 OFF              | v3.1.0 ON               | v3.0 vs v2 | OFF vs v3.0 |
| --------------------------------------------------- | ------------------------ | ----------------------- | ----------------------- | ----------------------- | ---------- | ----------- |
| One static file import end to end                   | 0.91 / 0.20 [0.68–0.98]  | 0.95 / 0.30 [0.73–1.11] | 0.92 / 0.22 [0.83–1.11] | 1.00 / 0.27 [0.85–1.55] | +5.0%      | -3.2%       |
| File plus Node builtin end to end                   | 1.11 / 0.16 [0.92–1.16]  | 1.13 / 0.22 [0.85–1.22] | 1.07 / 0.17 [0.95–1.24] | 1.42 / 0.50 [1.11–2.55] | +1.3%      | -5.3%       |
| Invoked literal dynamic import, cached host module  | 0.01 / 0.00 [0.01–0.01]  | 0.01 / 0.00 [0.01–0.01] | 0.01 / 0.00 [0.01–0.01] | 0.01 / 0.00 [0.01–0.01] | -7.0%      | -1.0%       |
| Invoked computed dynamic import, cached host module | 0.01 / 0.01 [0.01–0.02]  | 0.01 / 0.01 [0.01–0.02] | 0.01 / 0.01 [0.01–0.02] | 0.01 / 0.01 [0.01–0.01] | +0.3%      | -6.9%       |
| Invoked computed dynamic import, new host URL       | 0.21 / 0.05 [0.19–0.30]  | 0.20 / 0.06 [0.18–0.83] | 0.21 / 0.07 [0.19–0.32] | 0.21 / 0.05 [0.20–0.24] | -4.3%      | +2.5%       |
| One static import end to end, new host URL          | 1.96 / 1.39 [1.36–11.11] | 1.70 / 1.34 [1.61–4.41] | 1.47 / 1.11 [1.34–2.64] | 2.17 / 0.96 [1.71–2.65] | -12.9%     | -13.7%      |

The warm native dynamic rows measure the exported call after compilation. The new-URL rows use a new query per sample and verify one real Node loader load per warm-up and sample. They miss the host module cache in a warm process. They do not estimate a cold service startup. The static new-URL fixture also runs compilation and uses an observable named export to validate the imported value. Registry-only and hybrid RSC lookups are equivalent on registry hits.

### Module resolution workloads in v3.1.0

| Workload                                                              | Unit | Median / IQR [run range]  |
| --------------------------------------------------------------------- | ---- | ------------------------- |
| Hybrid imports-free RSC                                               | ms   | 9.28 / 3.12 [7.62–10.18]  |
| Registry-only RSC, single named import                                | ms   | 1.15 / 0.34 [0.95–1.84]   |
| Hybrid RSC, single named registry hit                                 | ms   | 1.14 / 0.32 [0.99–1.49]   |
| Registry-only RSC, multiple modules, default and aliased named import | ms   | 1.58 / 0.29 [1.28–1.71]   |
| Hybrid RSC, multiple registry hits                                    | ms   | 1.67 / 0.72 [1.28–3.61]   |
| RSC registry-only dynamic import left uncalled                        | ms   | 1.07 / 0.33 [0.83–2.24]   |
| RSC hybrid dynamic import left uncalled                               | ms   | 0.99 / 0.32 [0.82–2.19]   |
| CSR serialize one static import                                       | ms   | 1.40 / 0.61 [1.06–2.61]   |
| CSR serialize multiple static imports                                 | ms   | 1.62 / 0.39 [1.38–1.89]   |
| CSR serialize deferred dynamic import                                 | ms   | 1.03 / 0.28 [0.95–2.43]   |
| CSR execute one registered static import                              | µs   | 1.21 / 0.39 [1.17–2.48]   |
| CSR execute multiple registered static imports                        | µs   | 1.41 / 0.88 [1.21–2.12]   |
| CSR execute with an uncalled dynamic import                           | µs   | 1.08 / 0.36 [1.03–2.37]   |
| Invoke dynamic namespace lookup                                       | µs   | 0.41 / 0.20 [0.37–0.74]   |
| Construct the registry resolver                                       | µs   | 0.03 / 0.01 [0.03–0.05]   |
| Existing resolver, static lookup checking two exports                 | µs   | 0.12 / 0.01 [0.08–0.23]   |
| Shared raw graph, registry-only, end to end                           | ms   | 4.39 / 1.05 [3.79–6.45]   |
| Shared raw graph, native leaf, end to end                             | ms   | 4.75 / 1.46 [4.33–7.41]   |
| Prepare a two-child shared graph with compilation                     | ms   | 1.80 / 1.32 [1.47–3.27]   |
| Prepare the same graph with precompiled children                      | µs   | 11.76 / 4.25 [9.91–18.71] |

For the precompiled-children preparation probe the real raw MDX graph walker still traverses and executes dependencies, but the probe supplies cached compiler outputs to its internal callback. This is a decomposition aid. It does not represent a public persistent compilation cache. The graph verifies that its shared child is prepared once and that both parents render the expected value. Static registry fixtures use selective namespaces and check named/default exports. No large package is injected into the browser benchmark registry.

## Lifecycle and lazy hydration

| Checkpoint                                                   | v2.1.14               | v3.0.0         | v3.1.0 OFF              | v3.1.0 ON               |
| ------------------------------------------------------------ | --------------------- | -------------- | ----------------------- | ----------------------- |
| Executions / mounts / unmounts after 1,000 unrelated updates | 1,001 / 1,001 / 1,000 | 1 / 1 / 0      | 1 / 1 / 0               | 1 / 1 / 0               |
| Local state after the same updates following one click       | 0                     | 1              | 1                       | 1                       |
| Direct hydrate executions after 100 updates                  | 101                   | 101            | 101                     | 101                     |
| Lazy SSR executions / exports                                | 1 / witness           | 1 / witness    | 1 / default, witness    | 1 / default, witness    |
| Client MDX executions before / after lazy callback           | 1 / 1                 | 0 / 1          | 0 / 1                   | 0 / 1                   |
| Exports reported before / after lazy callback                | None / witness        | None / witness | None / default, witness | None / default, witness |
| Mounts before / after lazy callback                          | 0 / 1                 | 0 / 1          | 0 / 1                   | 0 / 1                   |
| Pending callback after unmount before execution              | 0                     | 0              | 0                       | 0                       |
| Browser callback-to-commit median, ms                        | 2.70                  | 2.80           | 3.20                    | 3.10                    |

With stable inputs, v3 preserves the rendered component and its local state. Changing scope, frontmatter, compiled source or the opted-in registry reference reruns MDX in the tested v3 builds. A constructed function can still be reused for changed values because the cache key uses parameter names rather than their values. Lazy hydration executes on the server. In the browser v3 postpones synchronous MDX execution along with rendering. v2 already executed the document before the controlled browser callback, even though exports were withheld until rendering. Both paths cancel the scheduled callback on unmount. No interactivity or paint metric is inferred from these checkpoints.

## Memory

The memory probes use separate Node processes, five per scenario. The retained heap value is the change in `heapUsed` after three explicit GCs before and after each workload, with no profiler running. Inspector allocation sampling runs a separate workload pass using a 1,024-byte average interval and includes objects collected by minor and major GC. The sampled number estimates transient JS heap allocation per operation, excluding native/code-space allocations. Retained deltas include V8 process noise. Small or negative deltas should be interpreted in light of the run range.

| Workload        | Retention / allocation operations | v2.1.14                                              | v3.0.0                                                  | v3.1.0 OFF                                              | v3.1.0 ON                                                  |
| --------------- | --------------------------------- | ---------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| repeat          | 2400 / 2400                       | 56,992 B/op [56,980–57,020], -0.02 MiB [-0.02–-0.02] | 1,028 B/op [1,004–1,052], -0.07 MiB [-0.07–-0.07]       | 1,023 B/op [965–1,033], -0.07 MiB [-0.07–-0.07]         | 1,299 B/op [1,277–1,313], -0.07 MiB [-0.07–-0.07]          |
| unique          | 1500 / 192                        | 59,040 B/op [58,929–59,304], 81.76 MiB [81.76–81.76] | 114,944 B/op [114,860–115,259], 81.76 MiB [81.76–81.76] | 115,022 B/op [114,908–115,302], 81.77 MiB [81.77–81.77] | 115,258 B/op [115,219–115,505], 81.76 MiB [81.76–81.76]    |
| disabled        | 2400 / 2400                       | 56,976 B/op [56,965–56,988], -0.02 MiB [-0.02–-0.02] | 56,914 B/op [56,903–56,939], -0.02 MiB [-0.02–-0.02]    | 56,977 B/op [56,960–57,011], -0.01 MiB [-0.01–-0.01]    | 57,275 B/op [57,237–57,294], -0.01 MiB [-0.02–-0.01]       |
| unique-disabled | 1500 / 192                        | N/A                                                  | 59,043 B/op [59,015–59,272], 81.77 MiB [81.77–81.77]    | 59,028 B/op [58,933–59,160], 81.77 MiB [81.77–81.77]    | 59,398 B/op [59,280–59,557], 81.77 MiB [81.77–81.77]       |
| registry        | 2400 / 2400                       | N/A                                                  | N/A                                                     | N/A                                                     | 1,808 B/op [1,784–1,854], -0.15 MiB [-0.43–-0.08]          |
| raw             | 160 / 160                         | N/A                                                  | N/A                                                     | N/A                                                     | 2,548,350 B/op [2,546,382–2,555,431], 0.51 MiB [0.50–0.51] |

The v3 constructed-function cache is bounded by entry count and an estimated key-byte budget. The unique-source case retains a similar amount with and without that cache and in v2, which never had an NMRC function cache. These deltas cannot be attributed to retained NMRC cache entries. The unique workload also allocates the input strings, and the sample shows more transient allocation with v3 caching enabled. The raw MDX row includes document compilation and evaluation and belongs to a separate workload. The full-size allocation pilot is retained in `results/memory-pilot/` and excluded from the reported suite, which uses 192 unique-source samples and adds the same-workload cache-disabled control.

## Production bundle sizes

Each cell reports emitted minified bytes / gzip level 9 bytes / Brotli bytes summed per requested JavaScript file. Each build uses the same bundler, minification, dependencies and route shape within its comparison group. Browser observation verifies the expected heading and body, and a React click after startup on CSR routes. Vite builds with esbuild minification enabled. The Next harness runs `next build --turbopack` or `next build --webpack`, followed by `next start` on loopback. The Webpack config callback logs the bundled version. Next server output has its own totals. The emitted totals include JavaScript manifests and exclude source maps and non-JavaScript metadata.

| Bundler   | CSR API       | v2.1.14                     | v3.0.0                      | v3.1.0 OFF                  | v3.1.0 ON                   | v3.1.0 ON registry          |
| --------- | ------------- | --------------------------- | --------------------------- | --------------------------- | --------------------------- | --------------------------- |
| Vite      | MDXClient     | 225,798 / 70,469 / 60,826   | 226,365 / 70,712 / 61,000   | 228,041 / 71,295 / 61,461   | 228,052 / 71,299 / 61,536   | 228,326 / 71,397 / 61,639   |
| Vite      | MDXClientLazy | 226,154 / 70,589 / 60,897   | 226,878 / 70,911 / 61,165   | 228,552 / 71,460 / 61,617   | 228,563 / 71,464 / 61,621   | 228,837 / 71,558 / 61,754   |
| Vite      | hydrate       | 225,705 / 70,438 / 60,768   | 226,355 / 70,731 / 60,985   | 228,029 / 71,303 / 61,519   | 228,040 / 71,307 / 61,476   | 228,314 / 71,399 / 61,608   |
| Vite      | hydrateLazy   | 226,061 / 70,556 / 60,907   | 226,783 / 70,878 / 61,086   | 228,457 / 71,440 / 61,631   | 228,468 / 71,444 / 61,638   | 228,742 / 71,534 / 61,648   |
| Turbopack | MDXClient     | 462,857 / 138,230 / 117,684 | 463,685 / 138,607 / 118,044 | 465,315 / 139,195 / 118,536 | 465,326 / 139,198 / 118,538 | 465,533 / 139,267 / 118,612 |
| Turbopack | MDXClientLazy | 462,857 / 138,229 / 117,682 | 463,685 / 138,606 / 118,041 | 465,315 / 139,193 / 118,527 | 465,326 / 139,198 / 118,544 | 465,531 / 139,264 / 118,603 |
| Turbopack | hydrate       | 462,887 / 138,238 / 117,683 | 463,715 / 138,615 / 118,050 | 465,345 / 139,203 / 118,552 | 465,356 / 139,208 / 118,548 | 465,563 / 139,277 / 118,604 |
| Turbopack | hydrateLazy   | 462,886 / 138,234 / 117,691 | 463,714 / 138,615 / 118,053 | 465,344 / 139,204 / 118,547 | 465,355 / 139,209 / 118,551 | 465,561 / 139,276 / 118,606 |
| Webpack   | MDXClient     | 457,014 / 135,676 / 113,125 | 457,846 / 136,051 / 113,467 | 459,569 / 136,886 / 114,175 | 459,578 / 136,893 / 114,179 | 459,788 / 136,979 / 114,253 |
| Webpack   | MDXClientLazy | 457,014 / 135,681 / 113,107 | 457,846 / 136,055 / 113,468 | 459,569 / 136,889 / 114,180 | 459,578 / 136,893 / 114,186 | 459,786 / 136,978 / 114,250 |
| Webpack   | hydrate       | 457,043 / 135,703 / 113,119 | 457,877 / 136,067 / 113,483 | 459,600 / 136,902 / 114,189 | 459,609 / 136,913 / 114,194 | 459,819 / 136,996 / 114,294 |
| Webpack   | hydrateLazy   | 457,043 / 135,703 / 113,118 | 457,875 / 136,064 / 113,482 | 459,598 / 136,901 / 114,192 | 459,607 / 136,910 / 114,199 | 459,817 / 136,996 / 114,281 |

Vite unminified output uses the same configuration with minification disabled. The reported library contribution is Rollup-rendered code from the package before compression. Whole-app gzip is reported separately because gzip size cannot be attributed additively to each dependency.

| CSR API       | v2.1.14         | v3.0.0          | v3.1.0 OFF       | v3.1.0 ON        | v3.1.0 ON registry |
| ------------- | --------------- | --------------- | ---------------- | ---------------- | ------------------ |
| MDXClient     | 648,899 / 3,479 | 650,509 / 5,523 | 653,186 / 8,835  | 653,199 / 8,835  | 653,559 / 8,835    |
| MDXClientLazy | 649,725 / 4,848 | 651,587 / 7,139 | 654,264 / 10,451 | 654,277 / 10,451 | 654,637 / 10,451   |
| hydrate       | 648,617 / 3,066 | 650,385 / 5,528 | 653,053 / 8,831  | 653,066 / 8,831  | 653,426 / 8,831    |
| hydrateLazy   | 649,435 / 4,346 | 651,297 / 6,637 | 653,974 / 9,949  | 653,987 / 9,949  | 654,347 / 9,949    |

Vite SSR bundle sizes include the library entry and emitted chunks, with declared external dependencies excluded. Next routes share server and framework output. The per-route numbers below are the JavaScript the browser requested when visiting each server route, not an attribution of server bytes to an individual API.

| Bundler   | Server entry or result      | v2.1.14                       | v3.0.0                        | v3.1.0 OFF                    | v3.1.0 ON                     |
| --------- | --------------------------- | ----------------------------- | ----------------------------- | ----------------------------- | ----------------------------- |
| Vite SSR  | MDXRemote emitted           | 3,290 / 1,447 / 1,275         | 4,097 / 1,823 / 1,628         | 21,611 / 8,187 / 7,354        | 21,621 / 8,189 / 7,355        |
| Vite SSR  | evaluate emitted            | 3,157 / 1,389 / 1,221         | 3,964 / 1,764 / 1,577         | 21,533 / 8,158 / 7,325        | 21,543 / 8,161 / 7,324        |
| Vite SSR  | serialize emitted           | 2,374 / 1,136 / 996           | 2,493 / 1,179 / 1,035         | 15,216 / 5,974 / 5,354        | 15,241 / 5,978 / 5,361        |
| Turbopack | MDXRemote browser startup   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   |
| Turbopack | evaluate browser startup    | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   |
| Turbopack | serialize browser startup   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   | 458,912 / 136,647 / 116,284   |
| Turbopack | Combined emitted browser JS | 587,740 / 182,794 / 157,310   | 591,052 / 184,306 / 158,758   | 597,572 / 186,658 / 160,732   | 597,616 / 186,676 / 160,751   |
| Turbopack | Combined emitted server JS  | 1,044,916 / 332,359 / 250,765 | 1,041,548 / 327,855 / 251,581 | 1,065,132 / 337,734 / 260,323 | 1,065,221 / 337,770 / 260,335 |
| Turbopack | Server chunk files          | 50                            | 50                            | 56                            | 56                            |
| Webpack   | MDXRemote browser startup   | 453,086 / 134,108 / 111,705   | 453,086 / 134,108 / 111,706   | 453,086 / 134,108 / 111,706   | 453,084 / 134,108 / 111,708   |
| Webpack   | evaluate browser startup    | 453,086 / 134,108 / 111,705   | 453,086 / 134,108 / 111,706   | 453,086 / 134,108 / 111,706   | 453,084 / 134,108 / 111,708   |
| Webpack   | serialize browser startup   | 453,086 / 134,108 / 111,705   | 453,086 / 134,108 / 111,706   | 453,086 / 134,108 / 111,706   | 453,084 / 134,108 / 111,708   |
| Webpack   | Combined emitted browser JS | 943,689 / 292,235 / 248,297   | 947,017 / 293,708 / 249,742   | 938,587 / 290,818 / 247,029   | 938,629 / 290,848 / 247,051   |
| Webpack   | Combined emitted server JS  | 1,392,184 / 398,636 / 279,909 | 1,377,507 / 397,129 / 277,891 | 1,403,422 / 406,778 / 286,103 | 1,403,266 / 406,824 / 286,137 |
| Webpack   | Server chunk files          | 2                             | 3                             | 6                             | 6                             |

| Vite server entry | OFF JS chunks loaded after entry | ON JS chunks loaded after entry |
| ----------------- | -------------------------------- | ------------------------------- |
| MDXRemote         | 0                                | 1                               |
| evaluate          | 0                                | 1                               |
| serialize         | 0                                | 1                               |

| Vite server entry | OFF explicit async chunks, bytes / gzip / Brotli | ON explicit async chunks, bytes / gzip / Brotli |
| ----------------- | ------------------------------------------------ | ----------------------------------------------- |
| MDXRemote         | 15,647 / 5,698 / 5,148                           | 15,647 / 5,698 / 5,148                          |
| evaluate          | 15,647 / 5,698 / 5,148                           | 15,647 / 5,698 / 5,148                          |
| serialize         | 12,473 / 4,680 / 4,228                           | 12,473 / 4,680 / 4,228                          |

The three bundlers' CSR evidence contains the synchronous registry capability but excludes the MRF compiler and RSC native loader. The plain ON client routes requested 0 gzip bytes or fewer beyond HTML-declared startup files. Vite server diagnostics distinguish emitted async chunks from those actually loaded. Next server file totals include shared code, routes and server chunks. They cannot be interpreted as browser payload or npm tarball size.

## Validation

The candidate production build and TypeScript build passed with 3,526 of 3,526 covered types. The existing Vitest suite passed 412 tests across 36 files, including all five module-loading and isolation tests. V8 reported 100% statements, branches, functions and lines. Test execution reused the already built candidate. Build and test command output is retained in `results/build.log` and `results/validation-vitest.log`.

The four Vite CSR APIs were exercised in each version/configuration and with the candidate registry fixture. Vite also executed the SSR outputs of the three server APIs. Both Next bundlers passed seven real-browser routes per configuration across five configurations, including the separate candidate registry builds. The Next source-map scan follows each emitted script's map reference and checks both `src` and `dist` paths. Browser and bundle records preserve the successful checks independently from fixture setup failures.

## Conclusions and limits

Warm synchronous execution changed by -97.2%, -98.9%, -99.8% for 2, 10 and 50 KiB from v2 to v3.0.0. Stable references also eliminated repeated MDX execution in the React workload. The 10 KiB unique-source median changed by +25.0% and all five paired rounds were slower. The cold path still constructs functions and unique sources can incur cache management and eviction.

The nine imports-free v3.1.0 OFF compile/serialize/evaluate median changes relative to v3.0.0 range from +0.5% to +11.0%. Consult the per-run ranges before attributing small deltas to the release. OFF leaves the same compiled output hashes for the measured imports-free fixtures. The CSR startup size differences range from 549 to 837 gzip bytes across all measured API and bundler pairs.

A warm hybrid RSC native miss changes the one-static-import end-to-end median by +8.6% compared with v3.1.0 standard native evaluation, with overlapping run ranges. The two-import fixture changes by +33.6%, with slower hybrid timings in all five paired runs. These comparisons include the additional compiler and registry path. Warm host import is much shorter than end-to-end compilation in these fixtures. Real deployment can also require tracing or packaging native-only dependencies. The suite does not measure network latency, production traffic, cold OS file caches, non-JS heap, browser interactivity metrics or React 18 performance.
