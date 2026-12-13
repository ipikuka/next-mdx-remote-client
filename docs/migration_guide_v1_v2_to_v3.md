# Upgrade `next-mdx-remote-client` from v1/v2 to v3

Use this guide if you already use `next-mdx-remote-client`. If you are switching from `next-mdx-remote`, follow its [migration guide](migration_guide_nmr_to_nmrc.md).

## Upgrade to v3

### Required

1. Use Node.js `^22.18.0 || >=24.11.0`.
2. Use matching `react` and `react-dom` versions in `^18.3.0 || ^19.0.0`.
3. Install v3 with `npm install next-mdx-remote-client@3`. Keep your existing public imports and calls to `serialize`, `evaluate`, `hydrate`, `MDXRemote`, and `MDXClient`.
4. Use the same NMRC package version to compile and execute `compiledSource`, including when those steps run in different deployments.

If you need to stay on Node.js 20, v1 and v2 support Node.js 20.9 and later. Use v1 with React 18.3+ or v2 with React 19.1+.

### Review if your application relies on these behaviors

- **Persisted compiled output.** Regenerate stored or cached `compiledSource` with the version that will execute it.
- **Client re-renders.** Keep `scope` and `frontmatter` references stable while their values stay the same. Pass new objects when values change. If a parent re-render previously triggered MDX initialization that your app depended on, make that work explicit.
- **Lazy browser execution.** Move work that needs to run before the scheduled callback out of lazy MDX. Read `hydrateLazy().mod` after execution. Server rendering remains immediate. See the [timing comparison](#lazy-hydration-timing).
- **Global idle APIs.** If your code relied on NMRC's old polyfill for `requestIdleCallback` and `cancelIdleCallback`, supply a fallback in your application.
- **Exact `mod` comparisons in 3.1.0.** Update whole-object assertions and snapshots to account for [the compiled component at `mod.default`](#complete-mdx-module-exports).
- **Reserved scope name in 3.1.0.** Rename any `scope.runMdxOptions` entry. NMRC reserves that name for the runtime.

### Optional adoption

Module resolution is entirely opt-in. Existing applications do not need to provide a module registry or change their compilation and execution calls when upgrading to v3.1.0. They can continue using the standard MDX pipeline and adopt [module resolution](#opt-in-module-resolution) whenever needed.

## What's new in v3.0.0

### React 18 and React 19 in one package

The same v3 package supports both React majors. Existing public entry points continue to export the MDX types.

### Stable MDX execution

`MDXClient` and `MDXClientLazy` can reuse their execution result across unrelated parent re-renders and preserve local component state. A change to the compiled source or to the `scope` or `frontmatter` reference can trigger re-execution. React controls the lifetime of memoized results.

### True lazy MDX execution

`hydrateLazy` and `MDXClientLazy` defer both execution and rendering in the browser. In v1/v2, `hydrateLazy` already returned an empty `mod` while pending, even though the MDX module had executed. In v3, initialization and export creation also wait for the scheduled callback.

#### Lazy hydration timing

All three paths render HTML immediately on the server. The browser work happens in this order:

| Path                 | Browser sequence                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Normal hydration     | Initial render → execute MDX → hydrate interactive content                               |
| Lazy hydration in v2 | Initial render → execute MDX → wait for scheduled callback → hydrate interactive content |
| Lazy hydration in v3 | Initial render → wait for scheduled callback → execute MDX → hydrate interactive content |

### Internal idle scheduler

Lazy hydration uses native idle callbacks when available and a cancellable timer otherwise. Pending work is canceled on unmount. The scheduler leaves browser globals untouched.

### Bounded runtime cache

The runtime cache is enabled by default. It reuses constructed MDX functions on the server and client, and each execution supplies its own values. [`disableRuntimeCache`](../README.md#disableruntimecache) bypasses the function cache for workloads such as one-off execution. React execution memoization still applies.

### Conditional ESM removal

The compiler registers its built-in ESM removal plugin only when `disableImports` or `disableExports` is enabled. User plugins retain their configuration when both options are off.

## Changes in 3.1.0

### Opt-in module resolution

For RSC, supply `options.modules` to `evaluate` or `MDXRemote`. An empty registry also opts in. For CSR, set `options.enableModuleResolution: true` in `serialize`, then supply `modules` at execution. See the [module resolution guide](module-resolution.md) and [Webpack supplement](module-resolution-webpack.md).

### Registry-backed imports in RSC and CSR

Both paths accept preloaded module namespaces for static and dynamic imports. CSR uses only the registry and executes compiled MDX synchronously, including when lazy execution is deferred. Keep the `modules` reference stable across client re-renders while its entries stay the same. Pass a new registry when its entries change so memoized execution can refresh.

### Reusable raw MDX modules in RSC

RSC also accepts raw MDX strings under canonical document URLs. Each reachable static dependency is prepared once per evaluation with its own base URL, and shared imports receive the same module namespace. Cycles produce an error. For an MDX dependency reached only through a dynamic import, supply a precompiled namespace.

### Selective module registration and binding validation

Register the exports your MDX needs to give the bundler a chance to drop unused exports. NMRC validates explicitly requested named and default bindings on a registered namespace when the MDX executes, including unused bindings.

### Native module import fallback in RSC

With module resolution enabled, RSC checks the registry first and tries a native import by default when the registry lacks the key. A missing export on a registered module produces a binding error. Static fallback runs at the import site, and dynamic fallback waits for the call. Set `nativeModuleImportFallback: false` for registry-only behavior. `disableImports: true` disables fallback for surviving lookups.

### Lazy module resolution

Resolver work starts with the first lookup. Imports-free MDX and dynamic imports that never run avoid resolver initialization. Registered static lookups stay synchronous, and native imports in RSC are performed only when a registry lookup misses and native fallback is enabled.

### Complete MDX module exports

> [!IMPORTANT]
> **Update exact `mod` comparisons.** Successful evaluation and hydration include the compiled MDX component in `mod.default` alongside named exports, with or without module resolution. Account for `default` in whole-object comparisons, assertions, and snapshots. Lazy hydration exposes exports after successful execution. Pending and error results have an empty `mod`.

## Benchmark results

### v1/v2 versus the v3 runtime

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

### Module resolution in 3.1.0

These measurements use different baselines from the v1/v2 comparison. The [module resolution performance summary](module-resolution.md#performance-and-compatibility) covers the cost of opting in compared with the standard pipeline. In the [final prerelease audit](experimental/module-resolution/MR13C-RELEASE-AUDIT.md#performance-and-allocation-evidence), the eight measured production Vite CSR chunks were byte-identical to `3.1.0-beta.2`. Imports-free and registry-hit RSC timing ranges overlapped. Warm native-miss fixtures took about 31–34% longer end to end than beta.2's standard native pipeline, primarily due to module-resolution compilation in those fixtures.
