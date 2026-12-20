# MR31E — Upgrade gates against published 3.0.0

Run on 2026-12-20. Compares `next-mdx-remote-client@3.0.0` from npm with a package built from commit `db04303` (version field `3.1.0-beta.7`, includes MR31A–D and MR32). All opt-in features are off. The packages were installed in separate projects outside this repository. No production code, test or configuration was changed.

Environment: Node 24.22.3, React 19.3.1 and 18.3.1, Next.js 16.5.1.

> **Resolved by MR33.** The maintainer chose option 2 below. With that change, the failing page returns 200 and its HTML matches 3.0.0, the 137 `mod.default` differences in U1 are gone, and 274 of the 278 original 3.0.0 tests pass. The measurements below describe the state before MR33; its own results are in [STATUS.md](STATUS.md).

## Results

| Gate                          | Result                              | Evidence                                                                  |
| ----------------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| U1 output                     | Pass, with the accepted differences | 92 fixtures, 1,146 comparisons on each React version                      |
| U2 time                       | Pass                                | All medians within 3%                                                     |
| U3 client code                | Pass                                | Emitted `/csr` JavaScript identical to beta.7                             |
| U4 isolation                  | Pass                                | No composition engine or compose package loaded                           |
| U5 tests and types            | Pass                                | Inherited tests changed since MR30 only in the export list; types compile |
| Unchanged Next.js application | **One break**                       | Passing the whole `mod` to a Client Component returns 500                 |

## The break: `mod` passed to a Client Component

```tsx
const { mod } = await evaluate({ source });
return <Names mod={mod} />; // Names is a Client Component
```

This works in 3.0.0. With the current package, the build and type check pass, but the request fails in Turbopack and Webpack production servers: "Functions cannot be passed directly to Client Components". The cause is the function in `mod.default`. MR30 predicted this case but had not run it. Separating `default` first works, as the v1/v2 migration guide describes for passing on the whole `mod`.

It conflicts with the goal that a 3.0.0 user needs no change. The options were:

1. **Keep `default` enumerable (current).** Document the break prominently in the README and release notes.
2. **Make `default` non-enumerable.** `mod.default` and destructuring still work, while spread, `Object.keys` and serialization skip it. In a scratch copy, the page returned 200 in production and development, and the 52 failures of 3.0.0 tests caused by `default` disappeared. Costs: React logs "Only plain objects can be passed to Client Components" in development; `{ ...mod }` loses `default`, which matters when a spread copy is registered in `modules`; 65 current tests compare the enumerable shape and would change. MRF, SCF and SICF namespaces were not examined in depth.
3. **Expose `default` only when a feature is on.** This restores the 3.0.0 shape exactly for existing users, but reverses D6. Not tried in the Next.js application.

## U1 — Output

The fixtures cover Markdown, JSX, expressions, exports, layouts, frontmatter, `scope`, `vfileDataIntoScope`, plugins, `disableImports`, `disableExports`, native imports, the formats, and compile, module and render errors. Each ran through `serialize`, `hydrate`, `hydrateLazy`, the three client components, the provider, `evaluate` and `MDXRemote`.

- 998 comparisons are identical. 137 differ only by `mod.default`.
- 9 come from one fixture: a `scope` key named `runMdxOptions` broke rendering in 3.0.0 and now works.
- 2 are the new exports of `/rsc` and `/serialize`.

## U2 — Time

Medians of five processes with interleaved runs. The control compares 3.0.0 with a copy of itself and shows the measurement noise.

| Operation            | Sources from 230 B to 47.8 KB | Control        |
| -------------------- | ----------------------------- | -------------- |
| `serialize`          | −0.1% to +1.1%                | +0.2% to +2.2% |
| `evaluate`           | +0.3% to +2.3%                | −1.2% to +2.7% |
| `hydrate`, cached    | −4.0% to −3.2% (faster)       | −0.6% to +0.6% |
| `hydrate`, uncached  | −1.4% to −0.0%                | −0.2% to −0.0% |
| `hydrate` and render | −0.0% to +1.2%                | +0.1% to +1.3% |

First import plus one call in a new process, 120 runs each: `serialize` 172.9 to 176.8 ms (+2.3%, control +0.7%) and `evaluate` 179.0 to 180.3 ms (+0.8%, control +0.3%). An earlier run with 40 samples gave +2.6% and +3.3%. The small increase is paid once per process.

## U3 and U4 — Client code and loaded files

| Entry                                    | 3.0.0           | Current         |
| ---------------------------------------- | --------------- | --------------- |
| `MDXClient`, minified / gzip             | 2,556 / 1,088 B | 4,203 / 1,681 B |
| `MDXClient` + `hydrate`, minified / gzip | 2,858 / 1,150 B | 4,516 / 1,746 B |
| Package files loaded by `serialize`      | 4               | 7               |
| Package files loaded by `evaluate`       | 8               | 12              |

The client increase, about 0.6 KB gzip, comes from MRF and was already in beta.7. The extra server files are small definitions of the public helpers and the module registry. `mdast-util-compose`, `hast-util-compose`, `unified-ast-transform` and the composition engines are installed but not loaded.

## U5 — Tests, types and React 18

- The original 3.0.0 tests ran against the current source: 222 of 278 pass. Of the 56 failures, 52 disappear when only `mod.default` is removed. One is the new export list. Three compare the RSC debug output, which changed when exported components gained access to `components`.
- The current suite passes on React 18.3.1: build, types, 47 files, 575/575 tests, 100% V8 coverage. React 18.3.0 was not run.
- Code typed against 3.0.0 compiles under React 18 and 19 types with `strict`, `exactOptionalPropertyTypes` and `skipLibCheck: false`.

## Next.js application

Seven App Router and Pages Router pages written for 3.0.0 were built with each package, in Turbopack and Webpack. Six pages have identical HTML and, for the Pages Router, identical page props. The seventh is the break above. Hydration in a browser was not checked.

If production code changes before stable 3.1.0, repeat the affected gates.
