# MR10B minimum-cost opt-in analysis

Measured 2026-12-12–13 on the accepted MR10A source at `4241ca4edaa8caea5ab0a03a7071388d23c9202c`. MR10A's accepted 375-test and 100% V8 and type coverage results are the implementation baseline. This stage built the local package and ran isolated measurements.

## Conclusions

- **OFF keeps the MRF compiler and raw MDX preparation off the execution path.** Node loaded neither on public standard RSC or serialization calls. Vite SSR, Turbopack and Webpack emitted three MRF server chunks and fetched none for the OFF fixture. The registry module remained in RSC and CSR as a static dependency of the synchronous-capable runtime. The OFF path made zero calls to `createModuleResolution`.
- **OFF has a small, measurable bundle cost.** The browser requested **417–458 more gzip bytes** than stable across all 12 plain CSR comparisons. OFF warm synchronous hydration was close to stable. The medium fixture's public serialize and evaluate paired medians differed by **+0.5%** and **+0.3%**, respectively, with individual runs on both sides of parity.
- **ON is close to the published experimental baseline.** Plain CSR added **15–37 gzip bytes** across the 12 comparisons. The separate static-import `MDXClient` fixture added **97–102 gzip bytes**. The shared 12-dependency graph evaluated in **17.48 ms** against **17.46 ms** for the beta. The isolated synchronous hydration follow-up found **2.21 µs** for ON and **2.23 µs** for the beta, with paired ratios spanning parity.
- The design meets the conditional compiler-loading and CSR isolation objectives. It trades a statically linked synchronous resolver and extra server output on disk for keeping the compiler and preparation cold in standard execution. No optimization is required by these results. A focused check of lazy getter setup is an option for MR10C if high-volume imports-free calls with a supplied registry matter in a real workload.

## Baselines and environment

| Label      | Artifact                                                                       | SHA-256                                                            |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Stable     | npm `next-mdx-remote-client@3.0.0`                                             | `0a383e0d2ce95200f5faa7ce4f93228565efa9b46ba43d78d0f0e7d630d327c5` |
| Beta       | npm `next-mdx-remote-client@3.1.0-beta.0`, published experimental entry points | `a800849a19461b54605bbaeaf1fa73e62e0a2dea48eab4b2902cec197de0a773` |
| OFF and ON | Local `3.1.0-beta.0` tarball built from `4241ca4`                              | `e794611be7174295e56f4db7aaa6db16ae0ec3ed3c2c6948cc7daf89969cf756` |

OFF omits `modules` and the serializer flag. ON sets the serializer flag and supplies `modules: {}` for plain execution or actual namespaces for registry fixtures. The beta uses the same runtime registry inputs as ON, with its experimental serializer. Stable supplies no registry. Stable and OFF's installed standard compiler and preparation JavaScript matched byte for byte. The medium imports-free fixture produced the same 55,437-byte compiled source in all four configurations.

macOS 26.7.3 (25G342) on an Intel Core i7-9750H, 12 logical CPUs and 16 GiB RAM. Node.js 24.22.3, V8 13.6.233.17-node.63, npm 12.2.3, React and React DOM 19.3.1, and MDX 3.1.1. Vite 7.3.8, Next.js 16.5.1, bundled Webpack 5.98.0, Playwright 1.65.2 and headless Chrome 158.0.8127.109. The Next App Router uses its own bundled React build (`19.3.0-canary-89d7b2b4-20261123`). Matched comparisons use the same toolchain within each bundler.

Node and Vite resolve the three tarballs against the same existing React 19 dependency tree. Next fixtures clone the accepted Next consumer's installed dependency tree into isolated build directories and replace only that fixture's NMRC package. The dependency declarations match across the three NMRC artifacts. The compressed npm downloads measured 54,266 bytes (stable), 86,466 bytes (beta) and 83,668 bytes (integrated). These sizes describe distribution artifacts.

## Actual module loading

Each Node probe starts a fresh production process and records the synchronous Node loader's `load` hooks at public entry import and after the first call. V8 function counters separately record initialization and execution. Timing runs use neither probe.

| Mode   | Public RSC                                                                                                                               | Public serializer                                                                                          | Public CSR         |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------ |
| Stable | Standard compiler at import                                                                                                              | Standard compiler at import                                                                                | Stable runtime     |
| Beta   | MRF compiler, all three plugins, provenance, raw preparation and registry at import                                                      | MRF compiler, all three plugins and provenance at import                                                   | Registry at import |
| OFF    | Standard compiler and registry at import                                                                                                 | Standard compiler at import                                                                                | Registry at import |
| ON     | Standard compiler and registry at import. First opted-in call loads the MRF compiler, all three plugins, provenance and raw preparation. | Standard compiler at import. First opted-in call loads the MRF compiler, all three plugins and provenance. | Registry at import |

The three plugins are rehype module provenance, recma module provenance and recma module resolution. Their AST and specifier helpers loaded with the MRF compiler. OFF ran the standard compiler only and did not invoke raw preparation or query a registry. For beta and ON, importing the CSR entry and hydrating imports-free content loaded the registry module without initializing a resolver. A static-import hydration initialized one resolver and executed one lookup. On RSC, the shared three-dependency graph compiled four documents (root plus dependencies) in both MRF implementations. The imports-free opted-in RSC call entered the preparation function, with no child document to compile.

## Production bundle measurements

Each row below is the JavaScript requested by a fresh Chrome page through first render and a successful React interaction. Sizes are emitted minified bytes and the sum of per-file gzip level 9 sizes. These are application JavaScript measurements. Vite uses independently bundled entries. Next uses one App Router build per mode per bundler with four separate CSR routes, so its route measurements include shared framework chunks. All 58 browser checks rendered the expected heading and passed interaction without browser script failures. All plain measurements requested only scripts declared in the initial page, one in Vite, six in Turbopack and five in Webpack. Additional client async JavaScript requested was 0 bytes.

| Bundler   | CSR API       | Stable min / gzip B | Beta min / gzip B | OFF min / gzip B | ON min / gzip B | OFF vs stable gzip B | ON vs beta gzip B |
| --------- | ------------- | ------------------: | ----------------: | ---------------: | --------------: | -------------------: | ----------------: |
| Vite      | MDXClient     |      226224 / 70654 |    227318 / 71060 |   227355 / 71092 |  227366 / 71097 |                 +438 |               +37 |
| Vite      | MDXClientLazy |      226737 / 70839 |    227871 / 71245 |   227868 / 71256 |  227879 / 71260 |                 +417 |               +15 |
| Vite      | hydrate       |      226219 / 70651 |    227310 / 71050 |   227347 / 71081 |  227358 / 71085 |                 +430 |               +35 |
| Vite      | hydrateLazy   |      226647 / 70813 |    227779 / 71213 |   227778 / 71234 |  227789 / 71239 |                 +421 |               +26 |
| Turbopack | MDXClient     |     463551 / 138571 |   464683 / 138996 |  464670 / 139023 | 464681 / 139025 |                 +452 |               +29 |
| Turbopack | MDXClientLazy |     463551 / 138569 |   464683 / 138997 |  464670 / 139020 | 464681 / 139024 |                 +451 |               +27 |
| Turbopack | hydrate       |     463579 / 138584 |   464712 / 139016 |  464698 / 139041 | 464709 / 139042 |                 +457 |               +26 |
| Turbopack | hydrateLazy   |     463578 / 138581 |   464711 / 139015 |  464697 / 139039 | 464708 / 139041 |                 +458 |               +26 |
| Webpack   | MDXClient     |     457719 / 136024 |   458847 / 136437 |  458838 / 136461 | 458847 / 136462 |                 +437 |               +25 |
| Webpack   | MDXClientLazy |     457719 / 136024 |   458847 / 136435 |  458836 / 136460 | 458849 / 136465 |                 +436 |               +30 |
| Webpack   | hydrate       |     457746 / 136038 |   458876 / 136449 |  458867 / 136473 | 458878 / 136477 |                 +435 |               +28 |
| Webpack   | hydrateLazy   |     457746 / 136036 |   458874 / 136448 |  458865 / 136470 | 458876 / 136472 |                 +434 |               +24 |

For the plain fixture, OFF adds 1,117–1,131 minified bytes across the three bundlers. The four OFF gzip deltas average **427 B** for Vite, **455 B** for Turbopack and **436 B** for Webpack. Dividing those by the corresponding baseline application sizes gives about 0.60%, 0.33% and 0.32%. These are net differences for the whole application, including runtime and result-contract differences. Rollup attributes 1,633 bytes of pre-minification rendered code to the retained integrated registry module in the Vite OFF fixture. This diagnostic is neither an exact registry gzip cost nor a measurement of how much could be removed.

The Vite unminified production outputs for the same plain entries were:

| CSR API       | Stable B | Beta B |  OFF B |   ON B |
| ------------- | -------: | -----: | -----: | -----: |
| MDXClient     |   650342 | 652037 | 652137 | 652150 |
| MDXClientLazy |   651420 | 653163 | 653215 | 653228 |
| hydrate       |   650254 | 651940 | 652040 | 652053 |
| hydrateLazy   |   651166 | 652909 | 652961 | 652974 |

Next sizes use normal production minification and exclude source map files. For the separate registry-import `MDXClient` fixture, ON versus beta requested 227898 / 71258 versus 227559 / 71156 B in Vite, 465151 / 139152 versus 464855 / 139055 B in Turbopack, and 459322 / 136588 versus 459022 / 136488 B in Webpack. These figures include the transformed MDX payload.

### Emitted output and server chunk loading

Each Vite CSR build emitted one JavaScript bundle, equal to the request in its table row. The Vite SSR fixture separately imports and invokes both the RSC evaluator and serializer. Its entry was 4,500 / 1,894 B stable, 17,708 / 6,439 B beta, 6,045 / 2,470 B OFF, and 6,080 / 2,481 B ON (minified / gzip). OFF and ON both emit the same three additional server files totalling 15,016 / 5,990 B. OFF loads only the entry. ON loads the evaluation, serialization and shared compiler files at the first opted-in call. Vite SSR externalizes normal bare dependencies.

Next's totals include all emitted client and server JavaScript for the fixture app, including files unused by a given route. Maps, build caches, static HTML and RSC payloads are outside this JavaScript total.

| Bundler   | Mode   | Emitted client min / gzip B | Emitted server min / gzip B | Combined min / gzip B |
| --------- | ------ | --------------------------: | --------------------------: | --------------------: |
| Turbopack | Stable |             595151 / 186091 |            1036248 / 324621 |      1631399 / 510712 |
| Turbopack | Beta   |             600985 / 188295 |            1050539 / 328988 |      1651524 / 517283 |
| Turbopack | OFF    |             600746 / 188360 |            1055605 / 333520 |      1656351 / 521880 |
| Turbopack | ON     |             601271 / 188500 |            1056165 / 333723 |      1657436 / 522223 |
| Webpack   | Stable |             950719 / 295182 |            1365075 / 393458 |      2315794 / 688640 |
| Webpack   | Beta   |             956538 / 297294 |            1378909 / 398011 |      2335447 / 695305 |
| Webpack   | OFF    |             956316 / 297358 |            1388950 / 402017 |      2345266 / 699375 |
| Webpack   | ON     |             956844 / 297500 |            1389284 / 402168 |      2346128 / 699668 |

Turbopack emitted three MRF server chunks totalling 14,738 / 6,031 B. Webpack emitted three totalling 14,598 / 5,952 B. OFF and ON emitted them in both bundlers. A Node load trace after `next start`, the readiness request, and the first dynamic RSC and serialize route call shows that OFF loaded zero of these chunks. ON loaded all three on the request. In beta, a chunk containing both the provenance and raw-preparation diagnostics was already loaded by readiness in both bundlers. This is code splitting in the integrated builds. The presence of async files in the OFF output shows the limit of tree shaking across a runtime option.

### CSR boundary

Rollup rendered-module records, Next client source maps and checks of emitted JavaScript found no NMRC compiler, AST plugins, raw preparation, or Node-only dependency in the tested CSR builds. The client graph includes the runtime and the React MDX provider. The beta and integrated builds also keep the small registry module. Next's unmapped client files were framework manifests, polyfills or entry stubs. The browser registry fixture resolved the namespace and rendered correctly in all three bundlers. The live client requests contained no MRF compiler or preparation chunks.

## Execution timings

The MR7 `measure` and `stats` helpers, fixtures, registry workloads and raw graph workload are reused. The paired timing runs use 3 warm-up batches and 20 sampled batches per case in separate processes. Four runs rotate the four stages through all start positions. Timing excludes fixture construction, output assertions, render checks, instrumentation, and module load probes. Compile includes VFile preparation. Evaluate includes compilation, execution, and creating the React element. Hydrate measures cached construction and synchronous execution with an already compiled source. Imports-free sizes are XS (256 B), S (2 KiB) and M (10 KiB). This pass covers small and medium inputs.

Cells show the median of run medians followed by the pooled sample IQR. Units are milliseconds except hydration, which is in microseconds. Deltas use the median of paired per-run ratios.

| Case           | Stable median / IQR | Beta median / IQR | OFF median / IQR | ON median / IQR | OFF vs stable | ON vs beta |
| -------------- | ------------------: | ----------------: | ---------------: | --------------: | ------------: | ---------: |
| Compile XS     |       1.434 / 0.722 |     1.496 / 0.898 |    1.695 / 1.176 |   1.519 / 0.903 |        +28.9% |      +1.5% |
| Compile S      |       6.350 / 1.166 |     7.541 / 0.717 |    6.747 / 2.065 |   7.914 / 1.000 |        +11.7% |      +5.3% |
| Compile M      |      30.907 / 2.289 |    39.724 / 3.665 |   31.926 / 3.145 |  38.823 / 2.970 |         +6.9% |      −2.5% |
| Serialize XS   |       0.941 / 0.198 |     1.158 / 0.269 |    0.975 / 0.321 |   1.208 / 0.255 |        +10.5% |      +2.4% |
| Serialize S    |       5.655 / 0.839 |     7.176 / 0.743 |    6.050 / 0.695 |   7.219 / 0.839 |         +9.0% |      +0.6% |
| Serialize M    |      31.351 / 4.384 |    40.659 / 2.720 |   31.499 / 2.157 |  37.796 / 2.078 |         +0.5% |      −5.7% |
| Evaluate XS    |       0.907 / 0.250 |     1.165 / 0.331 |    0.933 / 0.440 |   1.173 / 0.418 |         +5.8% |      −1.2% |
| Evaluate S     |       5.730 / 0.752 |     7.535 / 1.542 |    5.938 / 0.662 |   7.362 / 0.988 |         +9.1% |      −1.1% |
| Evaluate M     |      30.862 / 1.817 |    38.660 / 1.957 |   30.704 / 1.627 |  37.773 / 1.665 |         +0.3% |      −2.0% |
| Hydrate XS, µs |       0.821 / 0.095 |     1.434 / 0.151 |    0.886 / 0.545 |   1.616 / 0.250 |        +11.8% |     +13.5% |
| Hydrate S, µs  |       0.832 / 0.115 |     1.408 / 0.145 |    0.807 / 0.146 |   1.976 / 0.964 |         −0.6% |     +41.8% |
| Hydrate M, µs  |       0.793 / 0.071 |     1.395 / 0.071 |    0.792 / 0.047 |   1.557 / 0.178 |         −0.1% |     +11.0% |

The medium OFF evaluate paired range was −8.0% to +3.8%, and OFF serialize ranged from −5.1% to +26.5%. The unchanged standard compiler's XS delta ranged from −6.2% to +68.9%. These ranges and the sample IQRs limit attribution of small timing deltas. ON versus OFF adds about 20–23% to medium compilation, serialization and RSC evaluation, which is consistent with the extra compiler work. The hydration measurements above spread a props object inside the timed call. In the separate 30-sample, 10-warm-up, 3,000-operation batch follow-up using the same compiled bytes and prebuilt props, the medians were **0.920 / 2.228 / 0.998 / 2.209 µs** in Stable / Beta / OFF / ON order, with IQRs of 0.469 / 1.190 / 0.511 / 1.109 µs. OFF over stable spanned −9.3% to +14.1%, ON over beta −3.3% to +14.4%, and ON over OFF +108% to +158%. The follow-up supports a warm execution cost for opting in with an empty registry. It does not establish the apparent S hydrate regression relative to the beta seen in the first pass.

### Registered imports and raw MDX

Stable and OFF cannot run the registry-only cases. Comparing those inputs through native imports would measure a different contract. The registry tests use three imports. The execution and RSC cases use a preloaded registry with 1,000 entries, while the compiler-only cases use the module specifiers without executing them. Raw MDX graphs use canonical document URLs with 3 or 12 reachable dependencies and verify execution results and shared namespace identity using the MR7 preflight.

| Case                              | Beta median / IQR | ON median / IQR | ON vs beta | Paired delta range |
| --------------------------------- | ----------------: | --------------: | ---------: | -----------------: |
| Registry compile, ms              |     2.377 / 1.430 |   2.749 / 1.679 |      +9.0% |   −13.1% to +35.8% |
| Registry serialize, ms            |     1.874 / 0.746 |   2.095 / 0.838 |     +11.7% |    −2.4% to +29.5% |
| Cached sync, static imports, µs   |     1.616 / 0.623 |   1.750 / 0.655 |     +10.6% |   −13.1% to +12.4% |
| Cached async, dynamic imports, µs |     4.217 / 0.660 |   4.239 / 0.787 |      +1.0% |    −8.2% to +16.5% |
| RSC evaluate, static imports, ms  |     1.437 / 0.363 |   1.443 / 0.406 |      −1.8% |     −6.7% to +6.5% |
| Raw flat 3, ms                    |     4.765 / 0.457 |   5.174 / 0.624 |      +8.6% |    −0.8% to +11.9% |
| Raw chain 3, ms                   |     4.719 / 0.384 |   4.995 / 0.606 |      +5.2% |    +2.9% to +11.2% |
| Raw shared 3, ms                  |     4.876 / 0.547 |   4.884 / 0.500 |      −0.5% |    −10.0% to +8.4% |
| Raw flat 12, ms                   |    14.976 / 0.989 |  14.991 / 0.950 |      +0.1% |     −0.6% to +1.1% |
| Raw chain 12, ms                  |    15.662 / 1.327 |  15.733 / 0.980 |      +1.6% |     −2.6% to +5.3% |
| Raw shared 12, ms                 |    17.463 / 1.326 |  17.484 / 1.155 |      +0.2% |     −3.4% to +5.4% |

The complete timing evidence also includes manual preparation for all six graphs. For instance, the shared 12-dependency manual path took 17.58 ms in beta and 18.30 ms in ON, compared with the automatic 17.46 and 17.48 ms. No general performance claim follows from those differences. The chain-3 result is a small, directionally consistent difference in this fixture. Larger graphs and the separate registry timing runs do not show a common regression.

## Reproduction and evidence

The isolated harness, three tarballs and evidence are in the local `../nmrc-module-resolution/benchmarks/mr10b/` directory. The accepted consumer and MR7 benchmark inputs are separate. Reuse the recorded artifacts in `artifacts/` or reproduce them from the NMRC worktree at `4241ca4` with fresh output directories.

```sh
bench="$(cd ../nmrc-module-resolution/benchmarks/mr10b && pwd -P)"
mkdir -p "$bench/artifacts" "$bench/tmp/local-pack" "$bench/cache" "$bench/evidence"
export TMPDIR="$bench/tmp"
export npm_config_cache="$bench/cache"
npm pack next-mdx-remote-client@3.0.0 next-mdx-remote-client@3.1.0-beta.0 \
  --registry=https://registry.npmjs.org --pack-destination "$bench/artifacts" --json \
  > "$bench/evidence/npm-published.json"
npm run build
npm pack --pack-destination "$bench/tmp/local-pack" --json > "$bench/evidence/npm-integrated.json"
mv "$bench/tmp/local-pack/next-mdx-remote-client-3.1.0-beta.0.tgz" \
  "$bench/artifacts/next-mdx-remote-client-3.1.0-beta.0-mr10a-4241ca4.tgz"
```

The stable tarball integrity also matches the MR7 published dependency lock entry.

From the local MR10B directory, run timing commands serially before build probes.

```sh
mkdir -p tmp
export TMPDIR="$PWD/tmp"
export NODE_ENV=production
node timing.mjs
node registry-compilation.mjs
node csr-confirmation.mjs
node audit.mjs
node bundles.mjs vite
node vite-unminified.mjs
node bundles.mjs turbopack
node bundles.mjs webpack
node bundle-report.mjs
```

`bundles.mjs` uses Vite production builds and runs Next with `next build --turbopack` or `next build --webpack`, then `next start` on loopback. It uses the installed Chrome and benchmark Playwright. For fresh measurements keep separate output files from prior runs. The collected Vite run in `bundles-all-all.json` completed before the harness was split by bundler. To use the narrower `vite` invocation, the summarizers accept `bundles-vite-all.json` too. Raw timing samples and paired ratios, the Node load and V8 function records, Chrome request lists, server load logs, output sizes and client source graphs are retained. Build outputs can be regenerated from these commands.
