# MR38 — Simpler options without `enable*` flags (contract)

**Status: final contract with maintainer decisions D1–D10, 2026-12-22. Implemented and validated.**

## 1. Goal

The betas added four `enable*` flags. A developer has to know which flags exist, which registry each one needs and which combinations are errors. MR38 removes every flag that repeats something the options already say.

The features do not change: MRF, SCF, SICF and CAST produce the same output, in the same order, with the same identities and limits. Only the way to turn them on changes, plus the behavior change in D6.

Out of scope: new features, moving composition to a separate package or entry point, and any change to `/csr`.

## 2. Summary

| Today                                         | RSC (`evaluate`, `MDXRemote`)                              | `serialize`                      |
| --------------------------------------------- | ---------------------------------------------------------- | -------------------------------- |
| `enableModuleResolution` + `modules`          | `modules`                                                  | `enableModuleResolution` (stays) |
| `enableSourceComposition` + `sources`         | `sources`                                                  | `sources`                        |
| `enableSourceInstanceComposition` + `sources` | `sources` + `sourcesCompilation: "compile-per-occurrence"` | same as RSC                      |
| `enableComposedAst` + a CAST wrapper          | the CAST wrapper                                           | the CAST wrapper                 |
| `nativeModuleImportFallback: false`           | `disableNativeImportFallback: true`                        | not available, as today          |

```ts
// Before
options: {
  enableModuleResolution: true,
  modules,
  enableSourceInstanceComposition: true,
  sources,
  enableComposedAst: true,
  nativeModuleImportFallback: false,
}

// After
options: {
  modules,
  sources,
  sourcesCompilation: "compile-per-occurrence",
  disableNativeImportFallback: true,
}
```

RSC types:

```ts
/** Preloaded module namespaces. Supplying it, even empty, enables module resolution. */
modules?: Modules;
/** Raw MDX sources. Supplying it, even empty, enables source composition. */
sources?: Sources;
/** How often a source is compiled. Requires `sources`. Defaults to "compile-once". */
sourcesCompilation?: "compile-once" | "compile-per-occurrence";
/** Report an error for an import missing from `modules` and `sources` instead of loading it natively. Requires `modules` or `sources`. Defaults to false. */
disableNativeImportFallback?: boolean;
```

`serialize` has `enableModuleResolution`, `sources` and `sourcesCompilation`.

## 3. Decisions and reasons

### D1. In RSC, `modules` enables MRF

`enableModuleResolution` is removed from RSC.

- `modules` has no other purpose, so the flag only repeated it. Supplying `modules` without the flag was already an error.
- `/csr` works this way today: `hydrate` and `MDXClient` have no flag.
- MR19 introduced the flag when one registry mixed namespaces and raw sources. MR19 also split that registry, so the presence of `modules` is no longer ambiguous.

The flag without `modules` has no direct replacement. A developer who only wants native imports omits `modules` and sets `mdxOptions.baseUrl`, as in 3.0.0. On 2026-12-22, 18 import scenarios were run on Node 24.22.3 through the standard path and through MRF without a registry. The one difference in what works was that MRF loads bare specifiers without a `baseUrl`; loading order, missing bindings and native errors were the same. Next.js was not tested. That difference does not justify a separate mode.

### D2. `serialize` keeps `enableModuleResolution`

`serialize` never receives `modules`; they are supplied later to `hydrate` or `MDXClient`. Without the flag, `serialize` cannot know whether to compile imports as registry lookups. With `sources`, the flag also decides whether an import missing from `sources` is a serialization error or is left to the client `modules`.

The rule for the guides: **supply `modules` where you have them; set `enableModuleResolution` where you will supply them later.**

### D3. `sources` enables composition, and `sourcesCompilation` selects SCF or SICF

`enableSourceComposition` and `enableSourceInstanceComposition` are removed from RSC and `serialize`.

| `sourcesCompilation`       | Feature | Meaning                                                                            |
| -------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `"compile-once"` (default) | SCF     | A source is compiled once and all its uses share the result                        |
| `"compile-per-occurrence"` | SICF    | Each static use of a source is compiled separately and has its own source instance |

- SCF and SICF take the same `sources`, so its presence cannot select between them. They are alternatives, so one option with two values fits better than two flags, and the "cannot both be enabled" error disappears.
- `"compile-once"` is the default because it matches normal module behavior and costs less. A developer selects `"compile-per-occurrence"` when repeated uses need their own heading IDs.
- The names say what happens and what it costs, without knowing the term "source instance". `getSourceInstance` and `instanceId` keep their names.

### D4. A CAST wrapper enables CAST

`enableComposedAst` is removed from RSC and `serialize`.

- Using `operateInComposedAst` or `operateOnlyInComposedAst` already states the intent.
- The flag saves no work. `routeComposedPlugins` must find the wrappers in every case, because a wrapper is a marker and not a runnable plugin. It reads the flag last, only to report an error. When no wrapper was ever created, it returns immediately.
- Existing rules for effective registrations stay: a tuple whose first option is `false` does not activate CAST.

### D5. An empty registry counts as supplied

`modules: {}` enables MRF and `sources: {}` enables composition. `undefined` is the same as omitting the option. The check is `!== undefined`; neither registry is enumerated.

No one is expected to write `{}` by hand. The rule matters when code fills the registry and the result is empty:

- **`modules`:** with `disableNativeImportFallback: true`, an unregistered import must fail whether the registry has ten entries or none. If `{}` disabled MRF, the same page setup would silently load the import natively.
- **`sources`:** a site can share a composed table of contents plugin across all pages. A page without partials passes `sources: {}` and still gets its table of contents, instead of the D7 error.

**The guides must explain this rule** with these two examples: `docs/module-resolution.md` for `modules`, and `docs/source-composition.md` and `docs/source-instance-composition.md` for `sources`.

### D6. `nativeModuleImportFallback` becomes `disableNativeImportFallback`, and also works with `sources` alone

- The old option was on by default, so only `false` had an effect. The new name states the effect directly and matches `disableImports`, `disableExports` and `disableRuntimeCache`, which all default to false.
- "Native import" names what is turned off. "Fallback" says it only concerns imports missing from the registries.
- Default behavior does not change: a missing import is loaded natively.

**Behavior change.** Today `nativeModuleImportFallback: false` is ignored when `sources` is used without `enableModuleResolution`. The reason was not technical: MR19 treated the option as part of MRF. With MR38 the option applies whenever `modules` or `sources` is supplied:

```ts
const nativeFallback = !disableImports && disableNativeImportFallback !== true;
```

It is useful because a bundler does not see natively loaded packages, so an import can work in development and fail in a deployment that does not contain the package. It is not a security sandbox.

### D7. `sourcesCompilation` or a CAST wrapper without `sources` is an error

Both have no effect without `sources`, and ignoring them silently would hide a mistake, for example a table of contents that never appears. The messages name `sources` as the missing option, and are returned through the existing error results of `evaluate`, `MDXRemote` and `serialize`.

> Superseded in part by MR40: a CAST wrapper without `sources` now runs as an ordinary plugin, so nothing is ignored. `sourcesCompilation` without `sources` is still an error.

### D8. No errors and no aliases for the removed flags

The flags only existed in betas, and TypeScript already reports unknown options. The migration table in section 2 goes into the release note.

### D9. `disableNativeImportFallback: true` without `modules` and `sources` is an error

Without either registry, standard MDX handles the imports and still loads them natively when `baseUrl` is set. Ignoring the option would let a developer believe that native imports are off. Message: `disableNativeImportFallback` requires `modules` or `sources`. The value `false` is the default and never an error.

### D10. An unknown `sourcesCompilation` value is an error

TypeScript reports a misspelled value such as `"compile-per-occurence"`, but JavaScript does not, and falling back to `"compile-once"` would hide the mistake. Message: `sourcesCompilation` must be `"compile-once"` or `"compile-per-occurrence"`. `undefined` is the same as omitting the option.

## 4. What stays the same

- Developers who use none of these options upgrade from 3.0.0 without code changes, with the same output and nearly the same performance ([MR30 policy](MR30-PAGES-ROUTER-COMPOSITION-CONTRACT.md#2-governing-policy-minimum-cost-best-developer-experience)).
- Each feature stays behind its own dynamic import, and the standard path loads none of them.
- `modules` and `sources` can be used together, and the same key in both is still an error.
- `disableImports: true` still limits surviving lookups to the registries.
- `/csr`, `getSourceId`, `getSourceInstanceId`, `getSourceInstance`, `getSourceContext` and the CAST wrappers are unchanged.

## 5. Work plan

| Stage | Deliverable                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| MR38A | Option types, activation in `evaluate` and `serialize`, the fallback rule in the MRF, SCF and SICF evaluators, error messages, and tests |
| MR38B | README, the module resolution, webpack, SCF and SICF guides, both migration guides, and CURRENT-SPEC                                     |
| MR38C | Packed consumer update with development and production checks, and the release note                                                      |

Tests: most changes only replace flags in test options. Assertions change only where this contract changes the behavior, mainly in `tests/scf/test.scf-activation.spec.tsx`. Behavior assertions, fixtures and the original 3.0.0 tests stay as they are. MR38A adds tests for empty and `undefined` registries, D6 with `sources` alone in SCF and SICF, and the D7, D9 and D10 errors.
