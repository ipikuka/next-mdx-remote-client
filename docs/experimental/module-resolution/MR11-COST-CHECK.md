# MR11 static export validation cost check

The comparison uses the accepted MR10 build at `191607b` and the MR11 build before the diagnostic prefix changed to `[module resolution in mdx]`, with the same installed dependencies. The environment was macOS x64 with Node.js 24.22.3, React and React DOM 19.3.1, MDX 3.1.1, and Vite 7.3.8. The full [MR10B cost analysis](MR10B-COST-ANALYSIS.md) describes the original comparison across bundlers.

## CSR production JavaScript

The paired Vite builds reuse the MR10B fixtures in `benchmarks/mr10b/payloads.mjs`. The plain example renders the heading with `hydrate`. The registered example renders the same heading with `MDXClient`, importing one named export from `bench-values`. Both keep the React interaction in the entry, use production mode and esbuild minification, and gzip the emitted JavaScript at level 9. The sizes include the serialized MDX payload.

| Fixture                            | MR10 minified / gzip B | MR11 minified / gzip B | Delta minified / gzip B |
| ---------------------------------- | ---------------------: | ---------------------: | ----------------------: |
| Imports-free `hydrate`, MRF OFF    |       227,574 / 71,170 |       227,736 / 71,213 |              +162 / +43 |
| `MDXClient`, one registered import |       227,872 / 71,278 |       228,045 / 71,335 |              +173 / +57 |

Both fixtures emitted one client JavaScript chunk in each build. The synchronous resolver remained in the graph, including in the OFF build. The compiler, its plugins, and raw MDX preparation stayed out of the client build. These are Vite application sizes for these fixtures.

## Cached synchronous execution

Run each build and scenario in its own production Node process. Reuse the MR10 `markdown-m` fixture for the imports-free rows and `registrySource` with `registry` from `benchmarks/mr10b/payloads.mjs` for the registered row. Serialize once before timing, pass prebuilt props to `hydrate`, and check the result after each batch. Use `benchmarks/shared/core.mjs` `measure` and `stats` with 10 warm-up batches and 30 measured batches of 3,000 calls in four pairs. Alternate the order of the builds between pairs. Results are the median of run medians and the pooled sample IQR in microseconds per call.

| Fixture                        | MR10 median / IQR µs | MR11 median / IQR µs | Paired delta range |
| ------------------------------ | -------------------: | -------------------: | -----------------: |
| Imports-free, MRF OFF          |        0.735 / 0.085 |        0.728 / 0.089 |     −3.2% to +1.4% |
| Imports-free, MRF ON with `{}` |        1.601 / 0.806 |        1.613 / 0.861 |    −4.5% to +17.6% |
| One registered named import    |        2.164 / 1.029 |        2.280 / 0.898 |   −18.7% to +23.6% |

The registered case adds an own-property check for the requested binding. Its observed median difference was +0.116 µs. The paired samples span both sides of parity and do not establish a consistent timing increase.

## Compiled source bytes

- The medium imports-free output matched byte for byte at 55,437 B with MRF OFF and ON. The imports-free Vite payload also matched at 628 B.
- The single named import grew from 760 to 771 B. The extra 11 B are the emitted `, ["label"]` resolver argument.
- The tested namespace, side-effect, wildcard re-export, and dynamic-only documents matched byte for byte between the builds.
