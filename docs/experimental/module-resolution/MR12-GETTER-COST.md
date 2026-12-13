# MR12 resolver setup cost

The reference is `v3.1.0-beta.1` (`2f2326f`) built from the tagged source. Tests and probes ran on macOS x64 with Node.js 24.22.3, React and React DOM 19.3.1, MDX 3.1.1, and Vite 7.3.8. Each probe used a copy of the same clean build with only the runtime options construction in `dist/lib/run.js` changed. The accepted consumers and benchmark files were unchanged.

## Alternatives and decision

| Candidate                                      | Behavior and result                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Beta.1 accessor                                | Defines an enumerable getter on the runner's options for every supplied registry. Reading it creates and memoizes the resolver. Imports-free MDX never reads it.                                                                                                                                             |
| Literal accessor                               | Spreads the options into a new object with a getter. The literal creates a configurable property. The imports-free gain was small, and sampled allocated bytes increased. Reapplying the original nonconfigurable flag made imports-free execution slower than beta.1.                                       |
| Shared-method adapter                          | Assigns a data property with shared methods and stores the registry and cache as fields on the adapter. The prototype was fast and exposed the retained registry directly through a writable runtime property.                                                                                               |
| Closure-backed adapter with direct assignment  | Keeps the registry and cache private and uses a writable, configurable runtime property. It was faster than the read-only variant on the tested fixtures.                                                                                                                                                    |
| Closure-backed adapter with read-only property | Defines an own, enumerable, non-writable and nonconfigurable data property. The two lookup methods share one invocation-local resolver, created on the first call. This option retained the runtime property's write protection and reduced time and sampled allocated bytes in all three opted-in fixtures. |

The selected adapter is a small change to [`prepareConstruction`](../../../src/lib/run.ts). It delegates synchronously to static resolution, forwards the MR11 binding list unchanged, and returns the existing dynamic lookup Promise directly. The registry stays in its original closure. An uncalled dynamic import leaves the resolver uninitialized, even if its document has been hydrated. Missing registry behavior and the no-registry path remain in place. The compiler still emits exactly the same resolver access and compiled source. Skipping all opt-in setup for an imports-free document would require the runtime to know whether compiled code will access the resolver. This change leaves that decision with normal execution.

## Measurement method

- Reuse `benchmarks/fixtures/markdown-m.mdx` in `../nmrc-module-resolution` for imports-free hydration with an omitted or empty registry. Reuse `registrySource` and the frozen registry from `benchmarks/mr10b/payloads.mjs` for the named static import. For the dynamic fixture, add `export const load = () => import("bench-values");` to the benchmark heading document and await `mod.load()` after each hydration. Serialize once per worker and reuse the same props. Compare compiled output bytes before timing.
- Run production Node workers serially, rotating variant order. Use `benchmarks/shared/core.mjs` `measure` and `stats` with 10 warm-up and 30 sampled batches of 3,000 calls per worker. Hold the result until each batch ends and then verify it. Report the median of four worker medians and the pooled IQR, in µs per operation. Each comparison round has its own beta.1 control.
- Measure allocations in separate workers with V8 heap sampling at a 1,024-byte average interval. Warm 20,000 calls, collect garbage, then sample 75,000 calls. Include allocations collected by minor and major GC and divide the profile's total sampled allocation estimate by the operation count. Report the median of three workers. This estimates JS heap allocation bytes per operation, including temporary allocations. [V8 heap sampling protocol](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/js_protocol.pdl)
- Build the same Vite CSR fixtures for each variant, using `hydrate` for the plain and dynamic pages and `MDXClient` for the static page. Include the React entry, serialized MDX and the existing interaction. Measure uncompressed bytes and gzip level 9 bytes of the production JavaScript after esbuild minification. All variants emitted one chunk per fixture; the MRF compiler, plugins and raw-MDX preparation stayed outside the client graph.

## Warm execution

Cells are median / pooled IQR in µs per operation. Dynamic includes hydration and awaiting the lookup.

| Candidate                         | Imports-free OFF | Imports-free ON, `{}` |        Static |       Dynamic |
| --------------------------------- | ---------------: | --------------------: | ------------: | ------------: |
| Beta.1, first round               |    0.706 / 0.087 |         1.515 / 0.847 | 2.269 / 0.796 | 2.724 / 0.946 |
| Literal accessor                  |    0.742 / 0.080 |         1.410 / 0.894 | 2.206 / 0.988 | 2.339 / 0.881 |
| Literal accessor, nonconfigurable |    0.734 / 0.058 |         1.720 / 0.904 | 2.496 / 1.049 | 2.703 / 1.003 |
| Shared-method adapter             |    0.722 / 0.091 |         0.739 / 0.205 | 0.880 / 0.299 | 1.139 / 0.093 |
| Beta.1, second round              |    0.718 / 0.087 |         1.590 / 0.913 | 2.272 / 0.969 | 2.513 / 0.957 |
| Direct assignment, closures       |    0.782 / 0.126 |         0.781 / 0.186 | 0.902 / 0.230 | 1.172 / 0.079 |
| Read-only property, closures      |    0.761 / 0.088 |         1.048 / 0.223 | 1.179 / 0.230 | 1.499 / 0.102 |

All second-round pairs for the selected variant improved in the opted-in fixtures. Paired deltas were −46.6% to −28.5% imports-free, −50.7% to −45.0% static, and −42.8% to −36.8% dynamic. OFF was +1.1% to +9.1% in that round. A six-pair OFF-only follow-up ranged from −12.2% to +3.6%, so the OFF signal was inconsistent. A second registry variable scoped to the opt-in branch gave an OFF range of −13.5% to +21.1%. The selected variant keeps the original registry capture. The timed region covers warmed hydration and, in the dynamic fixture, awaiting the lookup.

## Allocations

Median estimated JS heap bytes per operation, rounded to the nearest byte.

| Candidate                         | Imports-free OFF | Imports-free ON, `{}` | Static | Dynamic |
| --------------------------------- | ---------------: | --------------------: | -----: | ------: |
| Beta.1, first round               |              995 |                 1,642 |  1,844 |   2,169 |
| Literal accessor                  |            1,000 |                 1,656 |  1,858 |   2,168 |
| Literal accessor, nonconfigurable |            1,000 |                 1,708 |  1,916 |   2,230 |
| Shared-method adapter             |              935 |                 1,047 |  1,449 |   1,628 |
| Beta.1, second round              |              999 |                 1,640 |  1,838 |   2,168 |
| Direct assignment, closures       |              999 |                 1,299 |  1,493 |   1,826 |
| Read-only property, closures      |            1,031 |                 1,402 |  1,636 |   1,815 |

The selected variant still creates the descriptor and small adapter with two methods per opt-in. The reported byte savings include the full execution, including V8's runtime property handling. The profiles do not establish how many allocation events any single expression avoided. OFF allocated-byte ranges overlapped (998–1,034 for beta.1 and 999–1,033 for the selected build).

## CSR bundle output

Uncompressed production JavaScript / gzip bytes.

| Candidate                         |     Imports-free |           Static |          Dynamic |
| --------------------------------- | ---------------: | ---------------: | ---------------: |
| Beta.1                            | 227,785 / 71,215 | 228,094 / 71,342 | 228,217 / 71,371 |
| Literal accessor                  | 227,754 / 71,195 | 228,063 / 71,331 | 228,186 / 71,358 |
| Literal accessor, nonconfigurable | 227,816 / 71,221 | 228,125 / 71,349 | 228,248 / 71,377 |
| Shared-method adapter             | 227,916 / 71,223 | 228,225 / 71,352 | 228,348 / 71,379 |
| Direct assignment, closures       | 227,846 / 71,197 | 228,154 / 71,324 | 228,278 / 71,355 |
| Read-only property, closures      | 227,893 / 71,221 | 228,201 / 71,342 | 228,325 / 71,374 |

The selected variant adds 107–108 uncompressed bytes and 0–6 gzip bytes across these fixtures. These are Vite application bundle sizes. The compiled MDX bytes match beta.1 for the four measured workloads.
