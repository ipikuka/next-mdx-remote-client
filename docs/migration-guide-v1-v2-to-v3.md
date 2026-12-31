# Upgrade `next-mdx-remote-client` from v1/v2 to v3

Use this guide if you already use `next-mdx-remote-client`. If you are switching from `next-mdx-remote`, follow its [migration guide](migration-guide-nmr-to-nmrc.md).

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

Lazy hydration uses native idle callbacks when available and a cancellable timer otherwise. Since 3.1.0, a page that stays busy delays a native idle callback by about 5 seconds at most, instead of without a limit. Pending work is canceled on unmount. The scheduler leaves browser globals untouched.

### Bounded runtime cache

The runtime cache is enabled by default. It reuses constructed MDX functions on the server and client, and each execution supplies its own values. [`disableRuntimeCache`](../README.md#disableruntimecache) bypasses the function cache for workloads such as one-off execution. React execution memoization still applies.

### Conditional ESM removal

The compiler registers its built-in ESM removal plugin only when `disableImports` or `disableExports` is enabled. User plugins retain their configuration when both options are off.

## Changes in 3.1.0

In `evaluate` and `MDXRemote`, the option `debug: { compiledSource: true }` is now `printCompiledSource: true`.

### A `VFile` as `source`

`serialize`, `evaluate` and `MDXRemote` no longer change the `VFile` that you pass as `source`. You can use the same `VFile` again:

```ts
const file = new VFile("# Hello");

const mdxSource = await serialize({ source: file });

String(file); // "# Hello". In 3.0.0, it was the compiled code
mdxSource.compiledSource; // the compiled code is here, as before
```

If you pass a string, nothing changes.

### `@mdx-js/mdx` 3.2.0

NMRC now requires `@mdx-js/mdx` and `@mdx-js/react` 3.2.0 or later. New installations of 3.0.0 get this version too. It fixes some errors:

- You can add or remove the `wrapper` component while the page is open. Before, `MDXClient` stopped with "Rendered fewer hooks than expected".
- An MDX document can declare names such as `Error`, `URL` or `MDXContent`.
- `import.meta.url` in MDX works with `serialize`, if you give `mdxOptions.baseUrl`.
- `export * as dates from "date-fns"` gives `mod.dates`. Before, the exports of the module were directly in `mod`, so replace `mod.format` with `mod.dates.format` if you relied on that.

### Opt-in module resolution

For RSC, supply `options.modules` to `evaluate` or `MDXRemote`. For CSR, set `options.enableModuleResolution: true` in `serialize`, then supply `modules` at execution. See the [module resolution guide](module-resolution.md) and [Webpack supplement](module-resolution-webpack.md).

### Registry-backed imports in RSC and CSR

Both paths accept preloaded module namespaces for static and dynamic imports. CSR uses only the registry and executes compiled MDX synchronously, including when lazy execution is deferred. Keep the `modules` reference stable across client re-renders while its entries stay the same. Pass a new registry when its entries change so memoized execution can refresh.

### Reusable raw MDX modules

`evaluate`, `MDXRemote` and `serialize` accept raw MDX strings in `options.sources`, under canonical document URLs. Supplying `sources` enables [source composition](source-composition.md); adding `sourcesCompilation: "compile-per-occurrence"` selects [source instance composition](source-instance-composition.md) instead. With source composition, each reachable static dependency is prepared once with its own base URL, and shared imports receive the same module namespace. Source instance composition prepares each static occurrence separately. Cycles produce an error. For an MDX dependency reached only through a dynamic import, supply a precompiled namespace.

### Selective module registration and binding validation

Register the exports your MDX needs to give the bundler a chance to drop unused exports. NMRC validates explicitly requested named and default bindings on a registered namespace when the MDX executes, including unused bindings.

### Native module import fallback in RSC

With module resolution enabled, RSC checks the registry first and tries a native import by default when the registry lacks the key. A missing export on a registered module produces a binding error. Static fallback runs at the import site, and dynamic fallback waits for the call. Set `disableNativeImports: true` to get an error instead of a native import; the option also works with `sources`. `disableImports: true` disables fallback for surviving lookups.

### Lazy module resolution

Resolver work starts with the first lookup. Imports-free MDX and dynamic imports that never run avoid resolver initialization. Registered static lookups stay synchronous, and native imports in RSC are performed only when a registry lookup misses and native fallback is enabled.

### Complete MDX module exports

After successful evaluation or hydration, `mod.default` is the compiled MDX component, with or without module resolution. Render it directly when you need your own props or a different `components` mapping:

```tsx
const { mod } = await evaluate({ source });
const Article = mod.default;

return Article ? <Article components={components} /> : null;
```

Code written for v3.0.0 needs no change. `mod.default` is **not enumerable**, so operations on the whole `mod` object still see only the named exports:

| Code | Result |
| ---- | ------ |
| `mod.default`, `const { default: Content } = mod` | The compiled component |
| `Object.keys(mod)`, `Object.entries(mod)`, `for...in` | Named exports only |
| `{ ...mod }`, `Object.assign({}, mod)` | A copy with the named exports only |
| `JSON.stringify(mod)` | Named exports only |
| `expect(mod).toEqual({ title: "Hello" })` | Passes, as in v3.0.0 |

Two situations are worth knowing:

- **Passing `mod` to a Client Component.** This keeps working in the App Router if the named exports are serializable. In development, React logs "Only plain objects can be passed to Client Components" because of the hidden property. Pass a copy to avoid the message:

  ```tsx
  <Toc mod={{ ...mod }} />
  ```

- **Registering a copy in `modules`.** Register `mod` itself when possible. A copy needs an explicit `default`, as explained in [Register an evaluated document](module-resolution.md#register-an-evaluated-document).

Lazy hydration exposes exports after successful execution. Pending and error results have an empty `mod`.

## Benchmark Results

Version 3 introduces several runtime improvements, including a bounded function cache, execution memoization in React components, and true lazy MDX execution. Version 3.1.0 builds on these improvements and introduces the opt-in Module Resolution Feature (MRF).

The following benchmarks examine not only how execution times have changed, but also where these improvements matter in real applications, what additional costs the new features introduce, and which workloads benefit most from the new runtime architecture.

### Benchmark Environment and Methodology

The comparison uses the published npm artifacts of v2.1.14 and v3.0.0, together with a locally built and packed v3.1.0 release candidate (`3.1.0-beta.3`).

| Environment | Version or specification |
| ----------- | ------------------------ |
| CPU | Intel Core i7-9750H @ 2.60 GHz |
| Memory | 16 GiB |
| Operating system | macOS x64 |
| Node.js | 24.22.3 |
| React / React DOM | 19.3.1 |
| Browser | Chrome 158.0.8127.109 |
| Vite | 7.3.8 |
| Next.js | 16.5.1 |
| Webpack | 5.98.0 (bundled with Next.js) |
| Playwright | 1.65.2 |

Four configurations are compared throughout this section:

| Configuration | Description |
| ------------- | ----------- |
| **v2.1.14** | Previous stable major version, without an NMRC-level runtime function cache or React execution memoization. |
| **v3.0.0** | Stable v3 release, including the new runtime architecture. |
| **v3.1.0 OFF** | The v3.1.0 candidate using the standard compilation and execution pipeline, with module resolution disabled. |
| **v3.1.0 ON** | The same candidate with module resolution enabled. |

Node.js timings are generally based on five independent processes with 100 measured samples per process, following warm-up iterations. More expensive workloads use fewer samples. The reported primary value is the median of the independent run medians.

Browser measurements use production React builds. Production bundle comparisons use equivalent applications, dependencies, bundler configurations, and route structures.

The benchmarks validate the expected rendered output and relevant execution behavior, including the complete `mod.default` export contract introduced in v3.1.0.

Small differences should not be interpreted as definitive improvements or regressions when independent run ranges overlap.

For the complete methodology, absolute timings, interquartile ranges, independent run ranges, artifact hashes, validation results, and reproduction instructions, see the [detailed benchmark report](./development/contracts-and-reports/UNIFIED-V3-BENCHMARK.md).

### Performance at a Glance

The following table summarizes several representative 10 KiB workloads.

| Scenario | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------- | ------: | -----: | ---------: | --------: |
| Repeated synchronous execution | 96.45 µs | 1.09 µs | 1.05 µs | 1.38 µs |
| Repeated asynchronous execution | 99.76 µs | 1.38 µs | 1.39 µs | 1.75 µs |
| 100 unrelated parent updates | 201.55 ms | 52.55 ms | 52.20 ms | 59.55 ms |
| `serialize` | 34.86 ms | 34.07 ms | 35.42 ms | 44.30 ms |
| RSC `evaluate` | 35.96 ms | 34.43 ms | 34.67 ms | 43.50 ms |

The results highlight three main characteristics of the new architecture:

- Version 3 substantially reduces repeated MDX execution costs and avoids unnecessary execution during React updates.
- Version 3.1.0 preserves these runtime improvements when module resolution is disabled.
- Enabling module resolution introduces additional compilation work, while the absolute cost of warm registry-backed execution remains small.

## Runtime Improvements in Version 3

### Repeated MDX Execution

One of the most significant improvements in v3 is the reuse of constructed JavaScript functions.

In previous versions, repeated execution of the same compiled MDX source required constructing a JavaScript function again. Version 3 introduces a bounded runtime cache that allows the constructed function to be reused across executions.

The following results measure repeated synchronous execution of already-compiled MDX, excluding compilation and React rendering.

All execution times are in microseconds per operation.

| Document size | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON | v3.0.0 time reduction |
| ------------- | ------: | -----: | ---------: | --------: | --------------------: |
| 2 KiB | 37.90 | 1.06 | 1.01 | 1.41 | 97.2% |
| 10 KiB | 96.45 | 1.09 | 1.05 | 1.38 | 98.9% |
| 50 KiB | 618.89 | 1.11 | 1.04 | 1.34 | 99.8% |

Expressed as execution speed ratios:

| Document size | v3.0.0 compared with v2.1.14 |
| ------------- | -------------------------: |
| 2 KiB | 35.8x faster |
| 10 KiB | 88.5x faster |
| 50 KiB | 557.6x faster |

The improvement becomes particularly noticeable as document size increases.

In these fixtures, the warm execution cost in v3 remains nearly constant across the tested document sizes. Reusing the constructed function avoids repeatedly processing the compiled JavaScript through the function constructor.

This does not mean that executing arbitrary MDX has constant complexity. The actual work performed by the MDX document, its expressions, imported modules, and rendered components still contributes to execution and rendering costs.

The measured improvement applies specifically to the repeated execution of already-compiled MDX with a reusable function-cache key.

> [!NOTE]
> An 88.5x improvement in repeated runtime execution does not mean that an entire MDX page loads 88.5x faster. Compilation, React rendering, network requests, application logic, and other costs are outside this particular measurement.

### Changing Scope and Frontmatter

The runtime cache does not cache the result of an MDX execution. It caches the constructed JavaScript function.

Each execution still receives its own input values and produces its own result. As long as the compiled source and the relevant parameter names remain compatible with the same cache key, changing values does not require constructing a new function.

The following table shows median execution times for 10 KiB documents, in microseconds per operation.

| Scenario | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------- | ------: | -----: | ---------: | --------: |
| Repeated synchronous execution | 96.45 | 1.09 | 1.05 | 1.38 |
| Repeated asynchronous execution | 99.76 | 1.38 | 1.39 | 1.75 |
| Concurrent asynchronous execution (8 calls) | 97.55 | 1.41 | 1.36 | 1.79 |
| Changing scope values | 94.06 | 0.95 | 0.91 | 1.24 |
| Changing frontmatter values | 90.84 | 0.94 | 0.90 | 1.23 |

The concurrent workload reports the time normalized per completed operation.

The results demonstrate that the performance improvement is not limited to identical execution inputs. Applications can reuse the same compiled MDX while supplying different data.

Typical examples include:

- Content management systems serving previously compiled MDX.
- Documentation platforms with reusable content.
- MDX templates rendered with different application data.
- Long-lived server processes executing frequently requested documents.
- Client applications repeatedly hydrating the same compiled source.
- Applications changing scope or frontmatter values without changing the compiled document.

These workloads are particularly well suited to the runtime function cache.

### React Rendering and Execution Memoization

Runtime function caching and React execution memoization are separate optimizations.

| Optimization | Work avoided |
| ------------ | ------------ |
| Runtime function cache | Reconstructing the JavaScript function from compiled MDX. |
| React execution memoization | Executing MDX again when its execution inputs have not changed. |

Even when a constructed function is available in the runtime cache, executing that function still creates the corresponding MDX module and its component definitions.

Version 3 allows `MDXClient` to reuse its execution result when the relevant inputs remain unchanged. This also prevents unnecessary replacement of the generated component and the resulting remounts.

#### Unrelated Parent Updates

The following measurements use production React builds and keep the relevant MDX execution inputs stable.

Median milliseconds per update batch:

| Scenario | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON | v3.0.0 time reduction |
| -------- | ------: | -----: | ---------: | --------: | --------------------: |
| Small document, 1,000 updates | 41.70 | 8.40 | 8.25 | 8.40 | 79.9% |
| 10 KiB document, 100 updates | 201.55 | 52.55 | 52.20 | 59.55 | 73.9% |
| 50 KiB document, 100 updates | 1050.05 | 299.60 | 291.30 | 306.50 | 71.5% |

The reduction in execution time is substantial, but the lifecycle behavior is equally important.

#### Component Lifecycle and Local State Preservation

The following test performs 1,000 unrelated parent updates after the initial render.

| Lifecycle checkpoint | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------------------- | ------: | -----: | ---------: | --------: |
| MDX executions | 1,001 | 1 | 1 | 1 |
| Component mounts | 1,001 | 1 | 1 | 1 |
| Component unmounts | 1,000 | 0 | 0 | 0 |
| Local counter state after one click and subsequent updates | 0 | 1 | 1 | 1 |

In v2, unrelated parent updates caused MDX to execute again and the example component to remount.

In v3, the original execution result is reused, the component remains mounted, and its local state is preserved.

This is particularly valuable for MDX documents containing interactive components such as:

- Forms and input fields.
- Interactive examples and code demonstrations.
- Counters, quizzes, and educational content.
- Components with local React state.
- Components that initialize subscriptions or perform expensive setup work.

The benefit is therefore not limited to faster rendering. It also provides more predictable component lifecycle behavior.

> [!TIP]
> Keep MDX execution inputs stable across unrelated parent renders. Avoid recreating scope, frontmatter, component mappings, or module registries unnecessarily when their contents have not changed.

#### Changing Execution Inputs

When execution inputs change, MDX must execute again. In these cases, the runtime function cache may still be useful, but execution memoization cannot skip the execution.

Median milliseconds per 100 parent updates using a 10 KiB document:

| Changed input | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| ------------- | ------: | -----: | ---------: | --------: |
| Scope reference | 199.65 | 194.50 | 191.75 | 238.30 |
| Frontmatter reference | 209.20 | 184.30 | 191.85 | 205.40 |
| Compiled source | 259.10 | 293.25 | 290.10 | 293.90 |
| Module registry reference | N/A | N/A | N/A | 199.80 |

The substantial improvement observed with stable inputs does not extend equally to workloads that intentionally change execution inputs on every update.

Changing the compiled source may also introduce a new function-cache key, preventing reuse of the previously constructed function.

The module registry scenario has no equivalent in earlier releases and is therefore not a regression comparison.

#### Direct Hydration Calls

React execution memoization is provided by the corresponding React components, not by arbitrary repeated calls to the hydration functions.

| Direct `hydrate` checkpoint | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| --------------------------- | ------: | -----: | ---------: | --------: |
| MDX executions after 100 parent updates | 101 | 101 | 101 | 101 |

Calling `hydrate` directly on every parent render continues to execute MDX on every render.

The runtime function cache may reduce the cost of each execution, but it does not eliminate the execution itself.

### True Lazy MDX Execution

Another important improvement in v3 is the distinction between deferring rendering and deferring execution.

In v2, lazy hydration deferred browser rendering, but the MDX module had already executed before the scheduled callback.

In v3, both synchronous MDX execution and rendering are deferred.

#### Browser Execution Sequence

**Version 2:**

```text
Initial render
    |
    v
Execute MDX
    |
    v
Wait for scheduled callback
    |
    v
Render interactive content
```

**Version 3:**

```text
Initial render
    |
    v
Wait for scheduled callback
    |
    v
Execute MDX
    |
    v
Render interactive content
```

#### Lazy Hydration Checkpoints

| Checkpoint | v2.1.14 | v3.0.0 and v3.1.0 |
| ---------- | ------- | ------------------ |
| Server-side rendering | Executes and exposes exports | Executes and exposes exports |
| Browser before scheduled callback | MDX already executed | MDX has not executed |
| Exports before callback | Withheld | Not yet created |
| Browser after callback | Renders interactive content | Executes MDX and renders interactive content |
| Exports after callback | Available | Available |
| Unmount before callback | Callback canceled, but MDX already executed | Callback canceled without executing MDX |

The measured execution counters confirm this behavior:

| Browser execution checkpoint | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| ---------------------------- | ------: | -----: | ---------: | --------: |
| Executions before callback | 1 | 0 | 0 | 0 |
| Executions after callback | 1 | 1 | 1 | 1 |

This allows applications to defer synchronous MDX work until the browser is ready to hydrate the interactive content.

It can be particularly useful for pages containing multiple MDX documents, secondary content, or interactive sections that do not require immediate hydration.

An additional benefit is that a component unmounted before the scheduled callback never executes its MDX in the browser.

The server still executes MDX normally so that server-rendered HTML remains available.

> [!NOTE]
> These benchmarks verify execution ordering, hydration behavior, and cancellation. They do not directly measure Largest Contentful Paint (LCP), Interaction to Next Paint (INP), Total Blocking Time (TBT), or other browser performance metrics. Improvements in those metrics depend on the application and its workloads.

## Performance Impact of Version 3.1.0

The Module Resolution Feature is opt-in. Existing applications can continue using the standard compilation and execution pipeline without providing a module registry or enabling module-resolution compilation.

The benchmarks distinguish between two questions:

- Does upgrading to v3.1.0 introduce additional costs when module resolution is disabled?
- What additional costs are introduced when module resolution is explicitly enabled?

### Compilation and Evaluation with Module Resolution Disabled

The following measurements compare equivalent imports-free MDX documents.

All timings are in milliseconds per document.

| Operation | Document size | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| --------- | ------------- | ------: | -----: | ---------: | --------: |
| `serialize` | 2 KiB | 6.42 | 6.67 | 6.83 | 8.13 |
| `serialize` | 10 KiB | 34.86 | 34.07 | 35.42 | 44.30 |
| `serialize` | 50 KiB | 215.40 | 212.58 | 214.21 | 256.76 |
| Compiler only | 2 KiB | 6.60 | 5.82 | 6.46 | 7.63 |
| Compiler only | 10 KiB | 33.47 | 33.41 | 35.36 | 43.40 |
| Compiler only | 50 KiB | 213.95 | 211.47 | 219.53 | 255.60 |
| RSC `evaluate` | 2 KiB | 6.21 | 6.24 | 6.42 | 7.97 |
| RSC `evaluate` | 10 KiB | 35.96 | 34.43 | 34.67 | 43.50 |
| RSC `evaluate` | 50 KiB | 221.27 | 208.86 | 209.91 | 271.18 |

The RSC ON configuration uses registry-only resolution for these imports-free comparisons.

With module resolution disabled, the nine compilation and evaluation medians changed by between +0.5% and +11.0% relative to v3.0.0.

However, the independent run ranges overlap in all nine comparisons. The imports-free fixtures also produce the same compiled output hashes in v3.0.0 and v3.1.0 OFF.

The results do not establish a meaningful compilation or evaluation regression when module resolution is disabled. They also do not establish a new compilation speed improvement.

### Runtime Execution with Module Resolution Disabled

The following table compares representative warm 10 KiB workloads directly between v3.0.0 and v3.1.0 OFF.

| Scenario | v3.0.0 | v3.1.0 OFF | Median change |
| -------- | -----: | ---------: | ------------: |
| Synchronous execution | 1.09 µs | 1.05 µs | -3.0% |
| Asynchronous execution | 1.38 µs | 1.39 µs | +0.4% |
| Concurrent asynchronous execution | 1.41 µs | 1.36 µs | -3.7% |
| Changing scope values | 0.95 µs | 0.91 µs | -3.8% |
| Changing frontmatter values | 0.94 µs | 0.90 µs | -3.9% |
| 100 stable-input parent updates | 52.55 ms | 52.20 ms | -0.7% |

The observed differences are small, and the independent run ranges overlap.

The important result is not a further runtime speed improvement in v3.1.0, but the preservation of the runtime improvements introduced in v3.0.0.

The lifecycle and lazy execution checkpoints also remain unchanged.

Successful v3.1.0 executions additionally expose the compiled MDX component through the non-enumerable `mod.default`, including when module resolution is disabled.

## Module Resolution Performance

Module resolution introduces new capabilities, including registry-backed imports, synchronous registry-based client execution, native import fallback in RSC, and reusable raw MDX dependencies.

These capabilities have different performance characteristics and should be evaluated separately.

In particular, compiler work, resolver initialization, registry lookup, native module loading, and raw MDX dependency preparation are distinct operations.

### Imports-Free Documents with Module Resolution Enabled

Enabling module resolution introduces additional compiler processing even when the document contains no imports.

The following table shows the additional median compilation and evaluation time compared with v3.1.0 OFF.

| Operation | Document size | OFF | ON | Additional time | Median increase |
| --------- | ------------- | --: | -: | --------------: | --------------: |
| `serialize` | 2 KiB | 6.83 ms | 8.13 ms | 1.30 ms | 19.0% |
| `serialize` | 10 KiB | 35.42 ms | 44.30 ms | 8.88 ms | 25.1% |
| `serialize` | 50 KiB | 214.21 ms | 256.76 ms | 42.55 ms | 19.9% |
| RSC `evaluate` | 2 KiB | 6.42 ms | 7.97 ms | 1.55 ms | 24.1% |
| RSC `evaluate` | 10 KiB | 34.67 ms | 43.50 ms | 8.83 ms | 25.5% |
| RSC `evaluate` | 50 KiB | 209.91 ms | 271.18 ms | 61.27 ms | 29.2% |

Unlike the small differences between v3.0.0 and v3.1.0 OFF, these public compilation and evaluation comparisons have non-overlapping independent run ranges.

The additional compilation cost is therefore well supported by the measurements.

The practical significance depends on how frequently an application compiles its MDX documents.

For an application that serializes a document once and executes the resulting compiled source many times, the additional compilation cost can be amortized across subsequent executions.

For an application that repeatedly compiles large MDX documents during server requests, the additional cost may be more noticeable.

#### Warm Execution Cost

The additional runtime cost is much smaller in absolute terms.

Median microseconds per repeated synchronous execution:

| Document size | v3.1.0 OFF | v3.1.0 ON | Additional time |
| ------------- | ---------: | --------: | --------------: |
| 2 KiB | 1.01 | 1.41 | 0.40 |
| 10 KiB | 1.05 | 1.38 | 0.33 |
| 50 KiB | 1.04 | 1.34 | 0.30 |

Although the relative increase is measurable, the absolute difference is less than half a microsecond per execution in these fixtures.

The dominant measured cost of enabling module resolution for imports-free documents is therefore compilation rather than warm runtime execution.

Resolver initialization is lazy. Imports-free documents and dynamic imports that are never invoked do not require resolver initialization.

### Registry-Backed Imports

Registry-backed imports resolve against module namespaces that are already available to the application.

Static registry lookups remain synchronous, and the resolver is initialized only when the first lookup is performed.

#### Resolver and Lookup Costs

| Operation | Median time |
| --------- | ----------: |
| Construct registry resolver | 0.03 µs |
| Existing resolver, static lookup with two export checks | 0.12 µs |
| Invoke dynamic namespace lookup | 0.41 µs |

These measurements isolate the relevant resolver operations from document compilation and React rendering.

#### CSR Compilation and Execution

| Scenario | Median time |
| -------- | ----------: |
| Serialize one static import | 1.40 ms |
| Serialize multiple static imports | 1.62 ms |
| Serialize deferred dynamic import | 1.03 ms |
| Execute one registered static import | 1.21 µs |
| Execute multiple registered static imports | 1.41 µs |
| Execute with an uncalled dynamic import | 1.08 µs |

The execution measurements use already-compiled MDX and preloaded module namespaces.

These figures show that registry-backed execution remains inexpensive in the measured fixtures, even when static imports require export validation.

They do not include the initial cost of loading the packages registered by the application.

#### RSC Registry-Only and Hybrid Resolution

RSC supports two module-resolution policies:

| Policy | Behavior |
| ------ | -------- |
| Registry-only | Resolve exclusively from the supplied registry. |
| Hybrid | Resolve from the registry first and fall back to native imports when the registry does not contain the requested key. |

The following measurements compare registry hits under both policies.

| Workload | Registry-only | Hybrid |
| -------- | ------------: | -----: |
| Single named registry import | 1.15 ms | 1.14 ms |
| Multiple modules with default and aliased named imports | 1.58 ms | 1.67 ms |
| Dynamic import left uncalled | 1.07 ms | 0.99 ms |

The measured run ranges overlap. These results do not establish a meaningful performance difference between registry-only and hybrid resolution when the required modules are registered.

Hybrid resolution does not attempt native imports for successful registry lookups.

> [!NOTE]
> Earlier versions do not provide equivalent registry-backed execution APIs. These measurements characterize the cost of a new capability rather than a performance improvement or regression against v2 or v3.0.0.

### Native Import Fallback in RSC

When hybrid module resolution encounters a registry miss, it can delegate the import to the native module loader.

This introduces the module-resolution compilation and lookup path before native resolution.

The following end-to-end measurements compare equivalent native import workloads across releases.

All values are in milliseconds.

| Workload | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 Hybrid |
| -------- | ------: | -----: | ---------: | ------------: |
| One warm static file import | 0.91 | 0.95 | 0.92 | 1.00 |
| Warm file import and Node.js builtin | 1.11 | 1.13 | 1.07 | 1.42 |
| Static import of a new module URL | 1.96 | 1.70 | 1.47 | 2.17 |

For one warm static import, the hybrid median is approximately 8.6% higher than the standard v3.1.0 evaluation path. However, the independent run ranges overlap, so this result does not establish a definitive regression.

The two-import fixture shows a larger median difference of approximately 33.6%. The hybrid configuration was slower in all five paired runs.

This provides stronger evidence of additional cost in that particular workload, although the measured percentage should not be generalized to arbitrary documents or import counts.

#### Dynamic Native Imports

The following measurements isolate the dynamic import call after compilation.

Median microseconds per operation:

| Workload | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 Hybrid |
| -------- | ------: | -----: | ---------: | ------------: |
| Warm dynamic import call | 14.24 | 14.28 | 13.30 | 11.56 |
| Dynamic import of a new module URL | 209.89 | 200.86 | 205.78 | 213.00 |

The small differences should be interpreted cautiously. The detailed audit reports overlapping run ranges for these workloads.

Native fallback performance also depends on the host module loader, module-cache state, module initialization work, and the deployment environment.

The measured native import call is generally much shorter than end-to-end compilation in these fixtures.

> [!IMPORTANT]
> Importing a new module URL in an already-running Node.js process is not equivalent to a cold process or service startup. The new-URL fixtures intentionally miss the host module cache while retaining a warm process. They do not measure cold serverless invocations, operating-system file-cache behavior, or deployment startup latency.

Applications that exclusively use native imports and do not require registry-backed imports or raw MDX dependencies can continue using the standard pipeline.

### Raw MDX Dependency Preparation

Version 3.1.0 allows RSC applications to register raw MDX documents as reusable modules.

The preparation process resolves reachable static dependencies, compiles raw documents, executes them, and makes the resulting module namespaces available to the importing documents.

Shared dependencies are prepared once per evaluation.

Consider the following dependency graph:

```text
         Root MDX
         /      \
        /        \
   Child A      Child B
        \        /
         \      /
       Shared MDX
```

Both child documents receive the same prepared namespace for the shared dependency.

#### End-to-End Evaluation

| Workload | Median time |
| -------- | ----------: |
| Shared raw MDX graph, registry-only | 4.39 ms |
| Shared raw MDX graph, with a native leaf dependency | 4.75 ms |

The measured run ranges overlap, so these two configurations should not be interpreted as having a definitively different evaluation cost.

#### Dependency Preparation Cost

An internal benchmark also separates dependency preparation from the compilation of the child documents.

| Preparation workload | Median time |
| -------------------- | ----------: |
| Shared graph with child compilation | 1.80 ms |
| Same graph with precompiled child documents | 11.76 µs |

The second measurement uses the actual dependency graph walker and dependency execution logic, but supplies precompiled outputs through an internal benchmark callback.

The large difference indicates that compilation dominates the measured preparation cost for this graph.

This is useful when identifying potential areas for future optimization. Avoiding repeated child compilation may offer a substantially larger benefit than further reducing the already small registry lookup cost.

However, the precompiled-child measurement is an internal decomposition probe. It does not represent a persistent public compilation cache provided by the current release.

Raw MDX dependency preparation is a new RSC capability and has no equivalent in the previous releases.

Its processing cost should therefore be understood as the cost of additional functionality, not as a regression of the previous evaluation pipeline.

### React Updates with Module Resolution Enabled

The initial React benchmark showed a higher median cost with module resolution enabled, particularly when changing scope references.

A follow-up benchmark alternated between the OFF and ON production builds and reversed their measurement order across runs.

Median milliseconds per 100 updates:

| Scenario | Initial OFF | Initial ON | Follow-up OFF | Follow-up ON |
| -------- | ----------: | ---------: | ------------: | -----------: |
| Stable execution inputs | 52.20 | 59.55 | 42.55 | 43.50 |
| Changed scope references | 191.75 | 238.30 | 205.55 | 222.60 |

For changed scope references, the observed median increase changed from 24.3% in the initial run to 8.3% in the follow-up.

For stable inputs, the follow-up median difference was approximately 2.2%.

The follow-up independent run ranges overlap in both cases.

The measurements therefore leave the size of the additional browser rendering cost uncertain. The initial larger differences should not be treated as established regressions.

More importantly, the lifecycle tests confirm that enabling module resolution preserves execution memoization, component identity, and local state when the relevant execution inputs remain stable.

## Runtime Cache Characteristics and Trade-offs

The runtime function cache is designed to benefit workloads that execute the same compiled MDX repeatedly.

It is bounded by an entry-count limit and an estimated cache-key byte budget. This prevents unrestricted growth of NMRC cache entries.

As with any cache, its effectiveness depends on the workload's reuse pattern.

### Warm Execution, First Execution, and Unique Sources

The following measurements use 10 KiB compiled documents.

Median microseconds per operation:

| Scenario | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------- | ------: | -----: | ---------: | --------: |
| Repeated source | 96.45 | 1.09 | 1.05 | 1.38 |
| First execution with a new function-cache key | 1089.57 | 1277.91 | 1347.09 | 1209.33 |
| Runtime cache disabled | 88.06 | 85.22 | 91.07 | 86.78 |
| Cycling through 96 source keys | 399.14 | 492.55 | 468.79 | 480.10 |
| New source key on every execution | 1973.33 | 2466.44 | 2435.30 | 2183.79 |

The first-execution workload uses a new function-cache key in a warmed process. It is not a cold process startup benchmark.

The cache-disabled measurements are close to the previous release, supporting the conclusion that function reuse is the primary contributor to the warm execution improvement.

### Workloads with Unique Sources

The unique-source workload intentionally prevents effective function reuse.

| Document size | v2.1.14 | v3.0.0 | Median increase |
| ------------- | ------: | -----: | --------------: |
| 2 KiB | 172.38 µs | 209.32 µs | 21.4% |
| 10 KiB | 1973.33 µs | 2466.44 µs | 25.0% |
| 50 KiB | 4279.38 µs | 5679.88 µs | 32.7% |

The 10 KiB unique-source workload was slower in all five paired rounds.

Unlike repeated execution, these workloads receive little or no benefit from function reuse. Cache insertion, key management, and eviction can introduce additional work.

The cold-function and cache-churn workloads also show variability, with overlapping independent run ranges. Consequently, no single overhead percentage should be applied to all cache misses or unique-source workloads.

The runtime cache is most beneficial when compiled documents are reused. Applications that continuously generate different compiled sources may benefit less and may incur additional cache-related costs.

### Choosing Whether to Use the Runtime Cache

| Application workload | Expected cache characteristics |
| -------------------- | ------------------------------ |
| Frequently requested compiled documents | High reuse and substantial benefit. |
| Reusable MDX templates with changing scope values | High reuse when parameter names remain compatible. |
| Reusable MDX with changing frontmatter | High reuse when the compiled source remains unchanged. |
| Long-lived content-serving processes | Potentially substantial benefit, depending on document reuse. |
| Unrelated React parent updates | Execution memoization can avoid execution altogether. |
| One-time execution of compiled documents | Little opportunity for function reuse. |
| Continuously generated unique compiled sources | Additional cache management costs without corresponding reuse. |
| Working sets exceeding the effective cache capacity | Potential eviction and cache churn. |
| Applications recompiling MDX on every request | Runtime savings may be small relative to compilation costs. |

For workloads dominated by one-off or unique-source execution, consider benchmarking with [`disableRuntimeCache`](../README.md#disableruntimecache).

Disabling the runtime function cache does not disable React execution memoization.

These optimizations address different layers of the execution process.

## Memory Usage

Memory measurements distinguish between two different characteristics:

- **Transient allocation:** the amount of JavaScript heap allocation during execution, including objects that may subsequently be collected.
- **Retained heap:** the change in JavaScript heap usage after explicit garbage collection.

A reduction in transient allocation does not necessarily imply a corresponding reduction in retained heap.

Similarly, increased retained heap does not, by itself, establish a memory leak.

### Transient Allocation

The following measurements use V8 Inspector allocation sampling in separate Node.js processes.

Values estimate allocated JavaScript heap bytes per operation for the 10 KiB workloads.

| Workload | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------- | ------: | -----: | ---------: | --------: |
| Repeated source | 56,992 | 1,028 | 1,023 | 1,299 |
| Repeated source, cache disabled | 56,976 | 56,914 | 56,977 | 57,275 |
| Unique source | 59,040 | 114,944 | 115,022 | 115,258 |
| Unique source, cache disabled | N/A | 59,043 | 59,028 | 59,398 |

#### Repeated Sources

For repeated execution, v3.0.0 reduces sampled transient allocation from approximately 57 KB to 1 KB per operation.

This corresponds to a reduction of approximately 98.2%.

The improvement is preserved in v3.1.0, both with and without module resolution.

Avoiding repeated JavaScript function construction substantially reduces the amount of temporary allocation in the measured workload.

For applications performing many repeated executions, this may also reduce garbage collection pressure. Garbage collection pause durations and frequencies were not directly measured, however.

#### Unique Sources

The behavior is different for sources that cannot reuse existing cache entries.

With the cache enabled, v3.0.0 allocates approximately 115 KB per operation in the unique-source workload, compared with approximately 59 KB in v2.

Disabling the v3 runtime cache brings the sampled allocation back to approximately 59 KB per operation.

This demonstrates an additional allocation cost associated with caching in a workload that receives little benefit from it.

The runtime cache therefore involves a deliberate trade-off: significantly lower allocation for repeated sources, but potentially higher transient allocation for workloads dominated by unique sources.

### Retained JavaScript Heap

The following measurements report the median change in `heapUsed` after explicit garbage collection.

Values are in MiB.

| Workload | Executions | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| -------- | ---------: | ------: | -----: | ---------: | --------: |
| Repeated source | 2,400 | -0.02 | -0.07 | -0.07 | -0.07 |
| Repeated source, cache disabled | 2,400 | -0.02 | -0.02 | -0.01 | -0.01 |
| Unique sources | 1,500 | 81.76 | 81.76 | 81.77 | 81.76 |
| Unique sources, cache disabled | 1,500 | 81.76 | 81.77 | 81.77 | 81.77 |

Version 2 does not have an NMRC-level function cache. Its value in the final row is the equivalent unique-source baseline.

At first glance, the retained heap observed in the unique-source workload may appear concerning.

However, approximately the same retained heap is observed:

- In v2, which has no NMRC runtime function cache.
- In v3 with the runtime cache enabled.
- In v3 with the runtime cache disabled.
- In v3.1.0 with module resolution either disabled or enabled.

The retained heap increase in this particular workload therefore cannot be attributed to retained NMRC function-cache entries.

The workload also allocates unique input strings, and the measurements include process-level V8 memory behavior.

Small negative retained-heap changes in the repeated-source workloads should likewise be interpreted as process-level measurement variation rather than literal negative memory consumption.

These results do not indicate an additional retained-heap problem attributable to the NMRC function cache in the tested workloads.

They do not establish the absence of memory leaks in every application or account for native memory, V8 code-space allocation, total process RSS, or long-term production memory behavior.

### Memory Cost of Module Resolution

Additional v3.1.0 memory probes measure registry-backed execution and raw MDX preparation.

| Workload | Sampled allocation per operation | Retained heap change |
| -------- | --------------------------------: | -------------------: |
| Repeated execution, MRF OFF | 1,023 B | -0.07 MiB |
| Repeated execution, MRF ON | 1,299 B | -0.07 MiB |
| Registry-backed execution | 1,808 B | -0.15 MiB |
| Raw MDX graph preparation and evaluation | 2,548,350 B | 0.51 MiB |

Registry-backed execution retains the low allocation characteristics of the warm v3 runtime.

The raw MDX workload includes document compilation and dependency preparation, which naturally involves a different allocation profile.

It should not be compared directly with already-compiled execution as if both workloads performed the same amount of work.

## Production Bundle Sizes

Runtime execution performance and production bundle size are separate concerns.

The following measurements examine actual production application output rather than the size of the published npm package.

The tested applications use equivalent dependencies, production configurations, and route structures.

### Client-Side Application Bundles

The following table reports the gzip size of JavaScript requested at startup by the `MDXClient` fixture.

The values represent complete application bundles, including React and other shared application code.

All sizes are in KiB.

| Production consumer | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON | v3.1.0 ON with registry |
| ------------------- | ------: | -----: | ---------: | --------: | ---------------------: |
| Vite | 68.8 | 69.1 | 69.6 | 69.6 | 69.7 |
| Turbopack | 135.0 | 135.4 | 135.9 | 135.9 | 136.0 |
| Webpack | 132.5 | 132.9 | 133.7 | 133.7 | 133.8 |

Version 3 introduces a small increase in client-side code to support the new runtime architecture.

Version 3.1.0 introduces a further small increase to support the synchronous module registry capability.

### Client Bundle Cost with Module Resolution Disabled

The following table shows the exact additional gzip bytes relative to v3.0.0, with module resolution disabled.

| CSR API | Vite | Turbopack | Webpack |
| ------- | ---: | --------: | ------: |
| `MDXClient` | +583 B | +588 B | +835 B |
| `MDXClientLazy` | +549 B | +587 B | +834 B |
| `hydrate` | +572 B | +588 B | +835 B |
| `hydrateLazy` | +562 B | +589 B | +837 B |

Across all four CSR APIs and all three bundlers, the measured increase ranges from 549 to 837 gzip bytes.

This represents less than 1% of the total startup JavaScript in each tested CSR application.

The additional synchronous registry capability is present in the client runtime even when module resolution is disabled.

However, the module-resolution compiler and RSC native module loader remain outside the measured client bundles.

This distinction is important: module resolution is opt-in at the compilation and execution level, but not entirely free at the bundle-size level.

### Additional Bundle Cost of Enabling Module Resolution

The following table isolates the difference between v3.1.0 OFF and ON for `MDXClient`.

All values are gzip bytes.

| Bundler | OFF | ON | ON with small registry |
| ------- | --: | -: | ---------------------: |
| Vite | 71,295 | 71,299 | 71,397 |
| Turbopack | 139,195 | 139,198 | 139,267 |
| Webpack | 136,886 | 136,893 | 136,979 |

Enabling module resolution introduces almost no additional startup JavaScript in the imports-free client fixtures beyond the capability already included in the runtime.

The small registry fixture adds a modest amount of code.

Real applications may register substantially larger packages, and those packages contribute their own bundle costs.

Selective module registration allows applications to expose only the exports required by MDX and gives the bundler an opportunity to eliminate unused exports.

Actual tree-shaking results depend on the registered packages and the consumer's bundler configuration.

### Server Bundle Size and Module Isolation

The server-side output includes additional module-resolution compilation and dependency-preparation capabilities.

The following table shows gzip bytes of emitted Vite SSR JavaScript, including asynchronous chunks and excluding declared external dependencies.

| Server API | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| ---------- | ------: | -----: | ---------: | --------: |
| `MDXRemote` | 1,447 | 1,823 | 8,187 | 8,189 |
| `evaluate` | 1,389 | 1,764 | 8,158 | 8,161 |
| `serialize` | 1,136 | 1,179 | 5,974 | 5,978 |

The increase in emitted server JavaScript is more noticeable than the increase in client startup JavaScript.

However, emitted JavaScript and loaded JavaScript are not necessarily the same.

The server-side module-resolution implementation is isolated into asynchronously loaded code.

| Vite server API | Additional chunks loaded, OFF | Additional chunks loaded, ON |
| --------------- | ----------------------------: | ---------------------------: |
| `MDXRemote` | 0 | 1 |
| `evaluate` | 0 | 1 |
| `serialize` | 0 | 1 |

The corresponding asynchronous chunks are emitted in both configurations, but the measured OFF workloads do not load them.

This demonstrates that the standard execution path avoids loading the isolated module-resolution implementation when it is not required.

### Next.js Server Output

The following table shows the combined emitted server JavaScript across the tested Next.js fixture routes.

Values are gzip bytes.

| Bundler | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| ------- | ------: | -----: | ---------: | --------: |
| Turbopack | 332,359 | 327,855 | 337,734 | 337,770 |
| Webpack | 398,636 | 397,129 | 406,778 | 406,824 |

These totals include shared framework code, server routes, and emitted server chunks. They are not measurements of browser payload or per-request module loading.

### Browser Startup JavaScript on Next.js Server Routes

For the tested Next.js server routes, browser startup JavaScript remained unchanged in gzip size across releases and module-resolution configurations.

| Bundler | Server route | v2.1.14 | v3.0.0 | v3.1.0 OFF | v3.1.0 ON |
| ------- | ------------ | ------: | -----: | ---------: | --------: |
| Turbopack | `MDXRemote` | 136,647 B | 136,647 B | 136,647 B | 136,647 B |
| Turbopack | `evaluate` | 136,647 B | 136,647 B | 136,647 B | 136,647 B |
| Turbopack | `serialize` | 136,647 B | 136,647 B | 136,647 B | 136,647 B |
| Webpack | `MDXRemote` | 134,108 B | 134,108 B | 134,108 B | 134,108 B |
| Webpack | `evaluate` | 134,108 B | 134,108 B | 134,108 B | 134,108 B |
| Webpack | `serialize` | 134,108 B | 134,108 B | 134,108 B | 134,108 B |

The increase in server-side capability therefore does not translate into an increase in browser startup JavaScript for these particular server routes.

> [!NOTE]
> Application startup JavaScript, total emitted application output, server chunks, library contribution, and npm package size are different measurements. The bundle results in this section should not be interpreted as changes in npm tarball size.

## Practical Implications for Applications

The performance impact of upgrading depends on how an application uses MDX.

| Application pattern | Expected impact |
| ------------------- | --------------- |
| Cached compiled MDX executed repeatedly | Substantial runtime improvement. |
| Interactive MDX inside frequently updating React parents | Substantial improvement when execution inputs remain stable. |
| MDX components containing local React state | State preservation across unrelated parent updates. |
| Multiple lazily hydrated MDX sections | Synchronous browser execution is deferred until the scheduled callback. |
| RSC applications using the standard pipeline | Existing v3 runtime improvements are preserved without opting into module resolution. |
| CSR applications upgrading to v3.1.0 without module resolution | Existing runtime improvements are preserved, with a small startup JavaScript increase. |
| Applications compiling documents once and using registry-backed imports | Additional compilation cost can be amortized across subsequent executions. |
| RSC applications compiling large documents on every request with MRF enabled | Additional compilation cost may be noticeable. |
| Applications using hybrid native fallback frequently | Additional compilation and lookup work may increase evaluation cost. |
| Applications preparing raw MDX dependency graphs | Dependency compilation is an important part of the total cost. |
| Applications continuously executing unique compiled sources | Cache-related processing and transient allocation may increase without sufficient reuse. |

### Performance Recommendations

The following recommendations follow from the measured characteristics of the new runtime:

1. Reuse compiled MDX when the application architecture allows it.
2. Keep React execution input references stable while their contents remain unchanged.
3. Use lazy hydration for MDX content that does not require immediate browser execution.
4. Enable module resolution when its additional capabilities are required.
5. Register only the module exports needed by the MDX documents.
6. Continue using the standard pipeline when only native RSC imports are required.
7. Consider benchmarking with `disableRuntimeCache` when the application predominantly executes unique compiled sources.
8. When using raw MDX dependencies extensively, account for dependency compilation as part of the total evaluation cost.

These recommendations are workload-dependent rather than universal configuration requirements.

## Benchmark Conclusions

### Version 3 Runtime Architecture

The benchmarks provide strong evidence that the runtime changes introduced in v3 substantially improve repeated execution and stable-input React workloads.

The principal improvements include:

- **97.2% to 99.8% lower repeated synchronous execution time** across the tested 2 KiB, 10 KiB, and 50 KiB documents.
- **Approximately 71% to 80% lower update-batch times** in the measured stable-input React scenarios.
- Elimination of unnecessary MDX execution and component remounting during unrelated parent updates.
- Preservation of local component state across those updates.
- Deferral of both MDX execution and rendering during browser lazy hydration.
- **Approximately 98.2% lower sampled transient allocation** in the repeated-source workload.

These improvements are particularly relevant to applications that reuse compiled MDX or render interactive MDX content.

The primary trade-off is that workloads dominated by new function-cache keys may incur additional processing and transient allocation without receiving the benefits of function reuse.

### Version 3.1.0 with Module Resolution Disabled

The runtime improvements introduced in v3.0.0 are preserved.

The measurements do not establish a meaningful compilation, warm execution, or stable-input React performance regression when module resolution is disabled.

The tested CSR applications include an additional 549 to 837 gzip bytes of startup JavaScript to support the new runtime capability.

Server output also increases to accommodate the additional functionality, but the measured standard Vite SSR paths do not load the isolated asynchronous module-resolution chunks.

The measured Next.js server routes retain the same gzip browser startup size.

### Version 3.1.0 with Module Resolution Enabled

The new module-resolution capabilities introduce measurable additional compilation work.

For the 10 KiB imports-free fixtures, the `serialize` and RSC `evaluate` medians increase by approximately 25% compared with the standard pipeline.

In contrast, warm imports-free runtime execution introduces less than half a microsecond of additional work per operation in the measured fixtures.

Registry-backed lookups and execution also remain inexpensive in absolute terms.

Hybrid native fallback introduces additional work, with stronger evidence of a cost in the measured two-import scenario than in the single-import scenario.

Raw MDX dependency preparation is dominated by compilation in the tested graph, rather than registry lookup or graph traversal alone.

The measurements suggest that compiler processing and dependency compilation are more promising areas for future performance optimization than further reducing the already small registry lookup costs.

### Benchmark Limitations

These results should be interpreted within the scope of the measured workloads.

The benchmarks do not establish:

- Equivalent performance ratios for complete application pages.
- Performance improvements for React 18.
- Improvements in LCP, INP, TBT, or other browser interaction metrics.
- Cold server or serverless startup performance.
- Network and remote content retrieval performance.
- Native memory, total process RSS, or V8 code-space behavior.
- Performance under sustained production traffic.
- Universal native fallback overhead across arbitrary import workloads.
- The bundle cost of arbitrary third-party packages registered by an application.
- The absence of memory leaks in all applications.

Overlapping independent run ranges are treated as inconclusive rather than as definitive improvements or regressions. Features without equivalent implementations in earlier releases are evaluated as new capabilities, not as direct regression comparisons.

The primary comparison uses the `3.1.0-beta.3` release candidate. Results apply to the measured artifacts and environment.

For complete numerical results, measurement variability, validation details, and reproduction instructions, see the [Unified v2 to v3.1 Performance Audit](./development/contracts-and-reports/UNIFIED-V3-BENCHMARK.md).