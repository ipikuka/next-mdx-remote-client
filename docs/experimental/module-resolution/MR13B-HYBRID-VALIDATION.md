# MR13B RSC hybrid resolution validation

The reference is npm's published `v3.1.0-beta.2`. Its 34 emitted JavaScript files matched the installed comparison baseline byte for byte. The candidate uses the current worktree build and keeps the beta.2 package version. Measurements ran on x86_64 macOS 26.7.3 with Node.js 24.22.3 and React/React DOM 19.3.1. The browser fixture used Next.js 16.5.1, its bundled Webpack 5.98.0, date-fns 4.4.0, and Chrome 158.0.8127.109.

## Runtime behavior

The final recma pass inserts the awaited native branch at each existing static import or re-export site in hybrid mode. The registry branch is synchronous and checks only the requested bindings. Raw MDX preparation still runs independently of native misses. Each prepared child applies the same effective fallback policy and its own document URL.

- A registry hit left authored statements in the same turn, with the trace `before → after → microtask`. A native module with top-level await produced `root:before → native:start → native:end → root:after`. An authored throw and an earlier MR11 binding error each prevented a later native import from starting.
- Imports-free execution, registry hits, an uncalled dynamic miss, and surviving registry-only lookups under `disableImports` produced zero native loader constructions or calls. The hybrid adapter resolves its registry at the lookup site without constructing the shared registry resolver. The MR12 resolver retains its existing lazy initialization for registry-only execution and CSR. MRF OFF loaded zero MRF compilers or resolvers in the isolation test.
- Two static misses for the same URL in one evaluation performed one native loader cache lookup or construction and two native import calls. Node evaluated the module once and returned the same namespace. The first deferred dynamic call initialized the loader, and a second call reused it. Loader cache entries hold constructed functions and no registry. A callable `then` followed native Promise assimilation, whereas a preloaded namespace with an own `undefined` binding passed synchronous MR11 validation.
- Original native errors reached `evaluate` or rejected the deferred Promise. Native missing bindings followed standard MDX's destructuring behavior. An authoritative registered entry with a missing binding, invalid namespace, or unprepared raw source did not invoke the loader.

The focused Vitest tests delegate the native loader call to a real Node ESM helper because the transformed functions in the Vitest fork lack the native import callback. They count calls at the existing function-cache boundary. The plain Node and Next.js tests executed the emitted package without this test substitution.

## Consumer verification

Use an isolated App Router fixture and add `next-mdx-remote-client/rsc`, a bundled component alias, and a native-only `content/utils/calculate.mjs`. Have a server page render an MDX document that imports the component, `date-fns`, and `../utils/calculate.mjs`. Supply the component namespace as the only registry entry. Use a document URL from `pathToFileURL`. To verify ordering, place an authored initializer before a static fallback to a native TLA module and observe effects on either side. Verify a deferred dynamic import emits no effects until called, and an earlier invalid registered binding takes precedence over a later native miss. The regression fixtures in [test.mrf-hybrid.spec.ts](../../../tests/test.mrf-hybrid.spec.ts) contain the corresponding MDX source and assertions.

| Check                                                                                          | Node.js | Turbopack dev | Turbopack prod | Webpack dev | Webpack prod |
| ---------------------------------------------------------------------------------------------- | ------- | ------------- | -------------- | ----------- | ------------ |
| Native package/subpath, built-in, file URL, and registered alias or namespace                  | PASS    | PASS          | PASS           | PASS        | PASS         |
| Ordered static effects and earlier MR11 error, deferred loading, and native namespace identity | PASS    | PASS          | PASS           | PASS        | PASS         |
| Raw child relative import, standard relative import, and disabled re-export fallback           | PASS    | PASS          | PASS           | PASS        | PASS         |
| Logical HTTPS rejection, missing-file diagnostic, and callable `then`                          | PASS    | PASS          | PASS           | PASS        | PASS         |
| Server Component rendered in Chrome without page or console errors                             | N/A     | PASS          | PASS           | PASS        | PASS         |

Ran the standalone fixture with Node.js, and ran Next.js with `next dev --turbopack`, `next build --turbopack` plus `next start`, `next dev --webpack`, and `next build --webpack` plus `next start`. The lab used separate `distDir` values and loopback ports. `registerHooks` observed native referrers in `dist/lib/function-cache.js` in Node.js, in generated Turbopack SSR chunks, in Webpack's dev vendor chunk, and in the production `server/app/page.js`. Both bundlers derived the same fixture `file:` identity from `import.meta.url` as from `pathToFileURL()`. Each production output had five trace manifests. None listed the native-only date-fns package or the native utility. Both builds used the full fixture tree at runtime. A trace-only deployment needs explicit inclusion of runtime-only dependencies. See [Next.js output file tracing](https://nextjs.org/docs/pages/api-reference/config/next-config-js/output#caveats).

The [MR13A matrix](MR13A-RSC-HYBRID.md) records other known loader limitations and the isolated Next.js development worker exit when a native module initializer throws. MR13B verified initializer rejection in plain Node via the focused test and left that Next.js dev probe out of the browser fixture. The remote HTTPS rejection is a default Node.js loader limitation. Application-specific aliases and bundler image modules are supplied through the registry.

## Targeted cost

End-to-end RSC evaluation in milliseconds per operation. One quiet Node process paired the beta.2 and candidate calls, alternated their order across samples, warmed each case for eight pairs, and collected 32 pairs of three-operation batches. Values are median (Q1–Q3). Warm cases reuse the module URL. Cold cases give the tiny local `calculate.mjs` fixture a unique query per call to force native evaluation while the process and filesystem remain warm. Cold figures exclude process startup and package installation.

| Scenario                           | Beta.2              | Candidate           |
| ---------------------------------- | ------------------- | ------------------- |
| Imports-free, MRF OFF              | 0.395 (0.361–0.454) | 0.395 (0.368–0.477) |
| Imports-free, MRF ON               | 0.474 (0.458–0.524) | 0.490 (0.462–0.524) |
| Registry-only static hit           | 1.253 (1.113–1.425) | 1.207 (1.116–1.353) |
| Default-mode static registry hit   | 1.068 (1.027–1.145) | 1.074 (1.030–1.171) |
| Static native miss, warm           | 0.754 (0.717–0.835) | 1.088 (1.029–1.234) |
| Static native miss, cold module    | 1.221 (1.128–1.368) | 1.646 (1.415–1.882) |
| Deferred dynamic miss, warm        | 0.690 (0.657–0.739) | 0.903 (0.875–0.959) |
| Deferred dynamic miss, cold module | 1.317 (1.191–1.556) | 1.763 (1.595–2.055) |
| Dynamic trigger only, warm         | 0.048 (0.045–0.057) | 0.045 (0.042–0.047) |
| Dynamic trigger only, cold module  | 0.369 (0.354–0.451) | 0.381 (0.337–0.459) |

Beta.2 uses the standard native MDX pipeline for the native rows because its opted-in path is registry-only. Thus end-to-end differences in those rows include compiler and registry preparation work. Registry-hit and imports-free ranges overlap. The dynamic trigger measurements alone do not establish a loader performance change. A first pass overlapping consumer build activity was excluded.

A second probe called the runners with precompiled inputs and a warm native cache. It collected 40 paired samples of 50 executions after 12 warm-up pairs. Median microseconds per execution were 2.09 → 2.06 imports-free OFF, 2.08 → 2.32 imports-free ON, 2.10 → 2.10 registry-only, and 1.94 → 2.30 for a hybrid registry hit. For native misses the same probe measured 25.72 → 13.25 static and 28.09 → 21.80 dynamic including the deferred call. These short fixtures isolate runner work. The two native lanes use different emitted code and the results do not establish a general native loading speedup.

Vite 7.3.8 built two independent React 19 fixture apps with a registered static import and a deferred dynamic import, using the same content and bundler settings for both package builds. Each emitted one minified JS chunk with the same SHA-256 across versions, no RSC, MRF compiler, or native loader, and no async chunks. Gzip uses level 9.

| CSR API     | Minified JS bytes, both builds | Gzip bytes, both builds |
| ----------- | ------------------------------ | ----------------------- |
| `hydrate`   | 227,829                        | 71,203                  |
| `MDXClient` | 227,871                        | 71,225                  |

The compiled fixtures used a named import and a deferred dynamic import of `demo` and a separate imports-free heading. Standard serialization (1,140 B), MRF serialization (796 B), imports-free MRF serialization (614 B), registry-only RSC (701 B), and imports-free hybrid RSC (490 B) were byte-identical to beta.2. Hybrid static output for this fixture added 43 B (701 to 744 B) for the native miss branch. The CSR graph test covered the shared public runtime entry, and the Vite size comparison covered the two representative APIs above.

## Production gates

- `npm run build` passed with 100% type coverage (3,528/3,528). `node_modules/.bin/tsc --noEmit`, `npm run lint`, and `git diff --check` passed.
- `npm run test-coverage -- --coverage.reportsDirectory=<isolated-directory>` passed all 412 tests in 36 files (396 baseline plus 16 additions) and 100% V8 statement, branch, function, and line coverage. All five emitted-graph, module-loading, and resolver-isolation tests passed.
- Git verified that all 34 original stable test-related paths are identical to beta.2, including the previously approved changes for `mod.default`. The existing MRF compiler, runtime, serialization, and static-export regressions that assert registry-only errors now pass `nativeModuleImportFallback: false`. Their existing assertions and alternative paths are preserved.
- The package version, dependencies, lockfile, exports, and publishing configuration stayed unchanged. The public option and examples are documented in the main tutorial. The Webpack supplement records the verified server-referrer and production trace behavior.
