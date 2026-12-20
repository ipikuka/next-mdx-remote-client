# MR30 — Source composition for `serialize` and `hydrate` (contract)

**Status: final contract with maintainer decisions D1–D7, 2026-12-20. MR31A–C (SCF, SICF and CAST) are accepted; MR31D (guides and audit) is done except for the README and awaits review.** MR31E needs separate approval. Until a stage lands, [CURRENT-SPEC.md](CURRENT-SPEC.md) describes the current behavior.

## 1. Goal

Bring SCF, SICF and CAST to the split `serialize` → JSON → `hydrate` flow used by the Next.js Pages Router, with the same options and the same rendered result as RSC `evaluate()`.

Out of scope: native module imports, authored top-level await, new behavior for the async CSR APIs, source discovery or fetching, output reuse (O6), and any change to the RSC evaluators.

## 2. Governing policy: minimum cost, best developer experience

This is the maintainer's policy for all opt-in features, and it takes priority over the rest of this contract.

1. **No upgrade work.** A developer on stable 3.0.0 can upgrade to stable 3.1.0 without changing code, and gets the same output with nearly the same performance. The one accepted exception is code that uses the whole `mod` object (D6).
2. **Pay only for what is enabled.** A feature that is off adds no compile work, no compiler or composition module load, and no client code. A developer using MRF does not pay for SCF, and a developer using SCF does not pay for CAST or SICF.
3. **Separate paths over shared ones.** As with `evaluate-with-*` and `serialize-with-module-resolution`, each feature has its own file behind a dynamic import. Duplicated orchestration is accepted to keep the standard path simple. The standard path is not refactored to serve a feature.
4. **One way to use it.** Options have the same names, defaults and meaning as in RSC. Client code does not change when a composition feature is enabled. The only client rule is the existing one: pass `modules` when MRF is enabled.
5. **Early, specific errors.** Invalid configuration is reported by `serialize` wherever it can be known there, not later as an unrelated `hydrate` error.

### Upgrade baseline: 3.0.0 to beta.7, all features off

Measured on 2026-12-20 on one laptop. The `v3.0.0` commit was built locally and compared with the beta.7 build, in two interleaved runs with a 230 B and a 1,770 B document.

| Check                                                  | Result                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| `serialize` JSON                                       | Identical in the tested document                                    |
| `hydrate` and `evaluate` HTML                          | Identical in the tested document                                    |
| `serialize` median time                                | +0.6% to +1.7%                                                      |
| `evaluate` median time                                 | −0.3% to +1.7%                                                      |
| `hydrate` and render median time                       | −0.3% to +0.4%                                                      |
| Static `/serialize` graph                              | 4 files in both, 7.9 to 8.1 KB, same external packages              |
| Client bundle, `MDXClient` + `hydrate`, React excluded | 2,858 to 4,516 B minified; 1,150 to 1,746 B gzip (+596 B, from MRF) |

`serialize` was slightly slower in all four comparisons, so a small real cost cannot be excluded; gate U2 checks it against the published package. Installing 3.1.0 also adds three packages (`mdast-util-compose`, `hast-util-compose`, `unified-ast-transform`), which the standard path does not load. Two behavior differences exist:

- **`mod` now contains `default`.** In 3.0.0 it held only the named exports. Code that enumerates or spreads `mod` sees an extra key. In the App Router, passing the whole `mod` object from a server component to a client component would now include a function, which React does not allow as a client prop. That last case follows from React's rules and was not run. This is accepted (D6) and needs an upgrade note in the README and release notes:

  ```tsx
  const { default: _, ...namedExports } = mod;

  <Toc mod={namedExports} />;
  ```

- **Exported components in RSC can use `components`.** `export const Foo = () => <Bar />` failed in 3.0.0 when `Bar` came from `components`, and renders in beta.7. This only turns an error into a result.

## 3. Public API

### Server

```tsx
import { serialize } from "next-mdx-remote-client/serialize";

const mdxSource = await serialize({
  source,
  options: {
    parseFrontmatter: true,
    enableSourceComposition: true,
    sources: { "https://content.example/note.mdx": noteSource },
    mdxOptions: { baseUrl: "https://content.example/guide.mdx" },
  },
});
```

### With registered modules

`sources` are compiled on the server. `modules` contain functions and components, so they are supplied on the client, as today, and serve imports in the root and in its children. They require MRF (D3):

```tsx
// Server: the options above, plus
enableModuleResolution: true,

// Client, defined outside the component
const modules = { "date-fns": DateFns };

<MDXClient {...mdxSource} modules={modules} components={components} />;
```

| Enabled        | Import found in `sources` | Any other static import |
| -------------- | ------------------------- | ----------------------- |
| MRF            | Not applicable            | `modules`               |
| SCF or SICF    | Compiled into the program | `serialize` error       |
| MRF + SCF/SICF | Compiled into the program | `modules`               |

### Client, unchanged

```tsx
import { MDXClient } from "next-mdx-remote-client/csr";

<MDXClient {...mdxSource} components={components} />;
```

`SerializeOptions` gains `enableSourceComposition`, `enableSourceInstanceComposition`, `sources` and `enableComposedAst`, all off or absent by default. SCF and SICF are mutually exclusive, `sources` requires one of them, and so does `enableComposedAst`, as in RSC. `SerializeResult`, `HydrateProps` and every client component keep their current types.

`/serialize` also exports `operateInComposedAst`, `operateOnlyInComposedAst`, `getSourceId`, `getSourceZone` and the types `Sources` and `SourceZone`. They are the same functions as in `/rsc`, so a shared plugin configuration works with both. The wrapper error text that mentions only RSC must be corrected.

### Differences from RSC

| Topic                          | RSC                                  | `serialize` + `hydrate`                                                    |
| ------------------------------ | ------------------------------------ | -------------------------------------------------------------------------- |
| Import not in `sources`        | Native import, or `modules` with MRF | `serialize` error, or the client `modules` with MRF; no native import (D3) |
| `modules`                      | Passed to `evaluate`                 | Passed to `hydrate` or the client component, as today                      |
| Key in `modules` and `sources` | Configuration error                  | Error when the bundled program runs, for reached sources (D4)              |
| Configuration error            | `error` in the result                | Serialized `error` in the `serialize` result, as compile errors today      |
| Runtime error in a child       | Before CAST analysis finishes        | During `hydrate`, after CAST has finished                                  |
| Top-level await                | Supported                            | Construction error in `hydrate`, as today                                  |

## 4. Compiled result: one bundled program

### Decision (D1)

`serialize` compiles every reached document and emits **one** `compiledSource`. The program contains each compiled document as a nested function and a short runner that executes children before their parent. `hydrate` runs it like any other compiled source.

The whole runtime cost of composition travels in the payload of the pages that use it, and `/csr` does not change.

### Rejected alternative: document graph

`serialize` would return an array of compiled documents with a dependency map, and `hydrate` would learn to execute it. The payload would be slightly smaller, but every client bundle would carry the runner, and `SerializeResult`, `HydrateProps`, `hydrateLazy` and the memoization in `MDXClient` would all have to change. Loading the runner on demand is not possible because `hydrate` is synchronous. A separate client entry point would avoid the bundle cost, but developers would have to switch imports to enable a feature.

### Evidence

Both shapes were prototyped outside the repository on beta.7 internals. The workload for size and time is three distinct sources of about 2 KB, each used twice, with both CAST stages.

|                                  | Bundled program | Document graph      |
| -------------------------------- | --------------- | ------------------- |
| Extra client code for every user | **0 B**         | +277 B, +131 B gzip |
| SCF payload                      | 28.2 KB         | 26.6 KB             |
| SICF payload                     | 53.4 KB         | 51.8 KB             |
| SCF `hydrate`, cached function   | 0.017 ms        | 0.038 ms            |
| SICF `hydrate`, cached function  | 0.015 ms        | 0.068 ms            |
| Runtime function cache entries   | 1               | One per document    |

With the bundled program and the unmodified public client API:

- HTML from `hydrate` and `MDXClient` was identical to `evaluate()` for SCF and SICF, with nested and repeated sources, child frontmatter, scope, a slug plugin using the identity accessors, and mdast and HAST TOC data. `MDXClientLazy` server output was identical inside its usual `<div>`.
- `hydrateRoot` in jsdom reported no recoverable errors, kept the markup, and gave repeated occurrences independent state.
- Registered modules, custom components and missing-module and missing-binding errors worked inside children. An authored `import()` could not reach a private SICF key.

Not tested: a real browser, a real Next.js application, client navigation, cycles and limits, and source maps or debugging. The prototype is not production code.

## 5. Semantics

### Compilation

- Reached documents are compiled during `serialize`. SCF compiles each reached source once. SICF compiles each reached occurrence, plus module-only raw imports, which RSC compiles lazily and this path must compile eagerly.
- Without MRF, a static import that remains in a reached document and has no entry in `sources` is a `serialize` error. The message names the import and suggests `enableModuleResolution` for imports that should come from `modules`. Dynamic `import()` is not checked and rejects when called.
- Key rules, `baseUrl` inheritance, cycle reporting, and the SICF depth and compilation limits match RSC. Dynamic-only raw sources remain unsupported.
- `disableImports` and `disableExports` apply to the root only, as in RSC.
- CAST runs entirely in `serialize`. It adds scope data to the payload but no client code.

### Execution

- Children execute before their parent, once per `hydrate` execution. SCF occurrences share one namespace; SICF occurrences do not.
- Dependency maps belong to each document. SICF private keys must stay unreachable from authored `import()`.
- A document without any module lookup is returned as an ordinary program, without the runner.
- Lookups that match no child go to the existing registry, with the existing error messages.
- When MRF is enabled together with SCF or SICF, the program reports a reached source whose key is also in `modules`, using the RSC message (D4). An unused conflict stays silent.
- Children receive components through the existing provider mechanism, so `components`, `MDXProvider` and `disableParentContext` behave as for the root.

### Scope and frontmatter (D5)

**The root and its children use whatever `scope` reaches `MDXClient` or `hydrate`. Nothing is merged.** This is the 3.0.0 rule, extended to children. Names added, replaced or omitted on the client behave the same way in the root and in its children.

The only exception is names selected by `vfileDataIntoScope` and produced by CAST, such as `toc`. As in RSC, the root sees the composed value and children see the value from before CAST:

| Wrapper                    | Root sees      | Children see                  |
| -------------------------- | -------------- | ----------------------------- |
| `operateInComposedAst`     | Composed `toc` | The root's own ordinary `toc` |
| `operateOnlyInComposedAst` | Composed `toc` | `undefined`                   |

Replacing `toc` on the client affects only the root. A child that needs the composed value receives it from the root as a prop:

```mdx
{/* root */}

<Note toc={toc} />

{/* note.mdx */}
{props.toc.length} headings
```

The public SCF and SICF guides must explain this rule and the prop pattern (MR31D).

- Children are nested in the root program and read scope names directly, so scope is not duplicated. Only the earlier value of a name changed by CAST is embedded. A prototype confirmed replaced, added and missing names, and unchanged parity with `evaluate()`.
- Each child has its own frontmatter embedded. Embedded values must be JSON-serializable, as page props already are.
- The runner keeps its names private and does not read globals through scope, so it reserves no names. A scope name `runMdxOptions` is still reported, as in MRF.

### Stable references on the client

`MDXClient` and `MDXClientLazy` execute the program again when the `modules`, `scope` or `frontmatter` reference changes, which remounts the content and loses component state. This is existing behavior, and composition makes each execution larger. The README already asks for a stable `modules` reference, but does not show how. The public guides must add (MR31D):

- Define `modules` outside the component. Inside it, every render creates a new object and the MDX runs again.
- An inline `scope={{ ...mdxSource.scope, userName }}` has the same problem. Use `useMemo`.
- Omit `modules` when the MDX was serialized without MRF. The compiled code does not need it, but a changing reference still makes the MDX run again. The client cannot detect this, because only `compiledSource` reflects whether MRF was enabled.

### Trust

Sources remain trusted code. Every reached source is shipped to the browser in compiled form, so the public guide must warn against putting private content or secrets in `sources`.

## 6. Cost by feature

| Enabled on `serialize` | Server loads                                       | Payload                                         | Client code |
| ---------------------- | -------------------------------------------------- | ----------------------------------------------- | ----------- |
| Nothing                | Standard compiler only                             | As 3.0.0                                        | As beta.7   |
| MRF                    | + MRF compiler                                     | Root program                                    | As beta.7   |
| SCF                    | + SCF serializer                                   | + each distinct source once, + runner (~1.6 KB) | As beta.7   |
| SICF                   | + SICF serializer instead of SCF                   | + every occurrence, + runner                    | As beta.7   |
| CAST, per active stage | + CAST engine and that stage's composition utility | + selected metadata                             | As beta.7   |

SICF payload grows with each repeated use. The guide should recommend SCF unless occurrences need separate identity.

## 7. Implementation boundaries

- `serialize.ts` gains only option checks and one dynamic import per feature, in the order SICF, SCF, MRF, standard. It may statically load the small wrapper and accessor modules (about 6 KB unminified, server only), because it exports them. Composition engines, the MRF compiler and the compose packages stay behind dynamic imports.
- New files: `serialize-with-source-composition.ts` and `serialize-with-source-instance-composition.ts`, plus one internal helper that writes the bundled program, loaded only by those two.
- RSC evaluators and `prepareRawMdxModules` are not refactored. The new serializers duplicate the orchestration they need and reuse the neutral compiler, planning and CAST modules.
- No change to `src/csr/hydrate*`, `MDXClient*`, `src/lib/run.ts` or `src/lib/function-cache.ts`. If implementation shows that one is needed, stop and bring it back for a decision.
- No new dependency.
- `tests/test.mrf-isolation.spec.ts` forbids the composition engines in the `/serialize` graph. It allows the wrapper and source accessor files, because `/serialize` exports them.
- `tests/test.core.spec.ts`, inherited from 3.0.0, lists the exact exports of every entry point. MR31B and MR31C added the four new `/serialize` exports to that list, as earlier stages did for `/rsc`. This is the only change to an inherited test in this work.

## 8. Acceptance gates

### Cost for developers who enable nothing

| Gate | Requirement                                                                                                                                                                            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1   | `serialize` JSON and rendered HTML identical to published 3.0.0 across a fixture set, except the accepted `mod` change                                                                 |
| U2   | `serialize`, `hydrate` and `evaluate` medians within 3% of 3.0.0 in interleaved runs; investigate anything above                                                                       |
| U3   | Emitted `/csr` JavaScript unchanged by this work                                                                                                                                       |
| U4   | Isolation tests prove that no composition engine or compose package is loaded with features off, or by a feature that does not need it                                                 |
| U5   | Tests, fixtures and snapshots inherited from 3.0.0 not modified further, except the export list in `test.core.spec.ts`; code typed against 3.0.0 still compiles, including on React 18 |

### Feature behavior

- HTML parity with `evaluate()` for SCF and SICF, with and without CAST, after a JSON round trip.
- Every option and configuration error, cycle and limit covered; private keys unreachable.
- `hydrate`, `hydrateLazy`, `MDXClient` and `MDXClientLazy` covered.
- A real Next.js Pages Router application, production build with Turbopack and Webpack, with browser hydration and client navigation checked.
- The usual gates: build, strict TypeScript, ESLint, full suite, 100% type and V8 coverage.

## 9. Maintainer decisions

Decided on 2026-12-20 and applied throughout this contract.

| #   | Question                                        | Decision                                                                                                                                                               |
| --- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Bundled program or document graph?              | Bundled program                                                                                                                                                        |
| D2  | Everything together or in stages?               | Stages MR31A–E, see section 10                                                                                                                                         |
| D3  | Is MRF required to use `modules` with SCF/SICF? | Yes. Without MRF, a static import missing from `sources` is a `serialize` error that names `enableModuleResolution`. With MRF, it is looked up in the client `modules` |
| D4  | Same key in `modules` and `sources`?            | Error with the RSC message, raised by the bundled program. It checks reached sources only and is emitted only when MRF is enabled together with SCF or SICF.           |
| D5  | Does client `scope` reach children?             | Yes, see section 5                                                                                                                                                     |
| D6  | Is `mod.default` an accepted exception?         | Yes, `mod` always contains `default`. Add an upgrade note that shows how to separate it                                                                                |
| D7  | Must this ship in 3.1.0?                        | Yes                                                                                                                                                                    |

## 10. Stages

Each stage needs separate approval.

| Stage | Scope                                                                                                                                                                                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MR31A | SCF serializer, bundled program, option errors and types; a short check in a real Pages Router page and browser; correct the RSC activation text in the v1/v2 migration guide and the `HydrateProps.modules` comment |
| MR31B | CAST for SCF, exports from `/serialize`                                                                                                                                                                              |
| MR31C | SICF serializer with CAST                                                                                                                                                                                            |
| MR31D | Public guides, the 3.0.0 upgrade note for `mod.default`, and a full Next.js Pages Router audit                                                                                                                       |
| MR31E | Upgrade gates U1–U5 against the published 3.0.0 package, before stable 3.1.0                                                                                                                                         |

U3–U5 also apply to every implementation stage.
