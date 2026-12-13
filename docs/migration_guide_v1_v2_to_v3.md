# Upgrade `next-mdx-remote-client` from v1 or v2 to v3

Use this guide if you already use `next-mdx-remote-client`. If you are switching from `next-mdx-remote`, follow its [migration guide](migration_guide_nmr_to_nmrc.md).

## Upgrade to v3

The existing entry points and call signatures for `serialize`, `evaluate`, `hydrate`, `MDXRemote`, and `MDXClient` carry over to v3. Most applications can keep their imports and calls.

1. Use Node.js `^22.18.0 || >=24.11.0` and matching `react` and `react-dom` versions in `^18.3.0 || ^19.0.0`. One v3 package supports both React majors. Projects that need Node.js 20 can stay on v1 with React 18 or v2 with React 19.
2. Install v3 and regenerate persisted `compiledSource` with that version. Use matching versions to serialize and execute compiled MDX.
3. Keep `scope` and `frontmatter` references stable across React renders while their values are unchanged. Pass new objects when the values change. A new input reference can trigger MDX execution and a component remount.
4. Check any code that reads exports from `hydrateLazy` in the browser. MDX initialization and exports now wait for the scheduled callback. Server rendering remains immediate.

## Runtime and rendering changes in v3

- **Stable client execution.** `MDXClient` and `MDXClientLazy` reuse their execution result across unrelated parent re-renders, preserving local component state. React memoization can still discard a cached result.
- **Deferred browser execution.** `hydrateLazy` and `MDXClientLazy` defer both execution and rendering in the browser. The scheduler uses native idle callbacks when available and a cancellable timer otherwise. Browser globals stay untouched.
- **Bounded runtime cache.** Repeated executions can reuse the constructed MDX function while each invocation supplies its own runtime values. The cache is enabled by default. Use [`disableRuntimeCache`](../README.md#disableruntimecache) for an execution that needs a fresh constructed function or a workload dominated by unique sources. React execution memoization still applies.
- **Conditional ESM removal.** The built-in ESM removal plugin is registered only when `disableImports` or `disableExports` is enabled. User plugins keep their configuration when both options are off.

### Lazy hydration timing

All three paths render HTML immediately on the server. The browser work happens in this order:

| Path                 | Browser sequence                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Normal hydration     | Initial render → execute MDX → hydrate interactive content                               |
| Lazy hydration in v2 | Initial render → execute MDX → wait for scheduled callback → hydrate interactive content |
| Lazy hydration in v3 | Initial render → wait for scheduled callback → execute MDX → hydrate interactive content |

## Changes in the 3.1.0 candidate

These changes apply to the `3.1.0-beta.3` candidate. The current entry points still apply.

- **`mod.default` contains the compiled MDX component.** Successful evaluation and hydration expose it alongside named exports, with or without module resolution. Update assertions that compare the complete `mod` object. With lazy hydration, the export becomes available after execution.
- **Module resolution is opt-in.** For RSC, supply `options.modules` to `evaluate` or `MDXRemote`. An empty registry opts in. RSC checks the registry first and tries the native loader on a module miss. Set `nativeModuleImportFallback: false` to use only the registry. `disableImports: true` also disables fallback for surviving lookups.
- **CSR uses preloaded module namespaces.** Enable module resolution in `serialize` with `options.enableModuleResolution: true`, then supply `modules` where the result executes. See the [module resolution guide](module-resolution.md) and the [Webpack supplement](module-resolution-webpack.md) for setup and examples.

## Benchmark results

### v1 and v2 versus the v3 runtime

The figures report reductions in median execution or rendering time for the listed workloads.

| Benchmark scenario                   | Reduction |
| ------------------------------------ | --------: |
| 1,000 unrelated parent re-renders    |     83.4% |
| 100 parent re-renders (10 KiB)       |     87.0% |
| 100 parent re-renders (50 KiB)       |     86.5% |
| Repeated sync execution (2 KiB)      |     97.1% |
| Repeated sync execution (10 KiB)     |     99.0% |
| Repeated sync execution (50 KiB)     |     99.7% |
| Execution with changing scope values |     97.1% |
| Concurrent async execution           |     93.8% |

In the 1,000 parent re-render scenario, MDX executions and component mounts each fell from 1,001 to 1, with zero component unmounts during the re-renders. Lazy rendering performed zero browser-side MDX executions before the scheduled callback, including when the component unmounted before that callback.

- The unique-source benchmark took about 25% longer in median execution time, or 34 microseconds per execution. [`disableRuntimeCache`](../README.md#disableruntimecache) is useful when a workload rarely reuses compiled sources.
- After garbage collection, the 1,500 unique-source test retained about 0.75 MiB with the cache, compared with about 0.10 MiB before the cache. The cache key budget bounds stored keys and actual heap usage can differ.
- With React externalized, the gzip bundle for `MDXClient` increased by 235 bytes (822 to 1,057 bytes), and the `MDXRemote` bundle increased by 332 bytes (188,082 to 188,414 bytes).

The 275-case suite ran on an Intel Core i7-9750H with macOS x64, Node.js 24.22.3, React 18.3.1 and 19.3.1, and Chromium 159. It used five independent runs and 100 samples per timing case. The findings apply to execution and rendering in the measured workloads. Workload, source size, cache hit rate, and environment affect the results.

### 3.1.0 candidate module resolution

These measurements use different baselines from the v1/v2 comparison. The [module resolution performance summary](module-resolution.md#performance-and-compatibility) covers the cost of opting in compared with the standard pipeline. In the [final candidate audit](experimental/module-resolution/MR13C-RELEASE-AUDIT.md#performance-and-allocation-evidence), the eight measured production Vite CSR chunks were byte-identical to `3.1.0-beta.2`. Imports-free and registry-hit RSC timing ranges overlapped. Warm native-miss fixtures took about 31–34% longer end to end than beta.2's standard native pipeline, primarily due to module-resolution compilation in those fixtures.
