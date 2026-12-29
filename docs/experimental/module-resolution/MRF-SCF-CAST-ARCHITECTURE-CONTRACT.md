# MRF / SCF / CAST — Revised Architecture Contract

Status: maintainer-approved design; MR19 implementation candidate, pending full validation.

Reference: MR18D and published v3.1.0-beta.4. This contract supersedes conflicting decisions in [MR18-FINAL-CONTRACT.md](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18-FINAL-CONTRACT.md). Preserve its analysis-only, metadata and lifecycle contracts except as explicitly revised below. MR21 and MR22 supersede the earlier cloning, root identity and cross-stage CAST evidence contracts. Earlier beta compatibility is not required. Stable behavior outside the experimental features remains protected.

## Terminology and public API

- **MRF (Module Resolution Feature)** resolves preloaded namespaces.
- **SCF (Source Composition Feature)** prepares and composes raw MDX source documents in RSC.
- **CAST (Composed AST)** is an optional mutable static content-analysis capability of SCF, not a separate evaluator.

RSC `evaluate` and `MDXRemote` accept:

```ts
enableModuleResolution?: boolean;
enableSourceComposition?: boolean;
enableComposedAst?: boolean;
modules?: Modules;
sources?: Sources;
```

All flags default to false; only explicit true activates a feature. `Modules` is the existing namespace-only type shared with CSR. `Sources` is `Readonly<Record<string, string>>`. The root is supplied as `source`. No legacy raw strings in `modules`, implicit activation, target options, or deprecated aliases are retained.

| Configuration                                                    | Result                                     |
| ---------------------------------------------------------------- | ------------------------------------------ |
| MRF false/omitted, `modules` supplied (even `{}`)                | Error                                      |
| SCF false/omitted, `sources` supplied (even `{}`)                | Error                                      |
| Enabled feature, registry omitted or `{}`                        | Same empty registry, feature still enabled |
| CAST true, SCF false/omitted                                     | Error                                      |
| Active wrapped remark or rehype registration, CAST false/omitted | Error                                      |
| SCF + CAST true, no effective wrapper                            | No CAST execution                          |
| SCF + CAST true, empty sources                                   | Root-only analysis allowed                 |

`undefined` is equivalent to omission. Preserve disabled and reactivated Unified registration semantics. Report configuration errors through existing evaluate error results and `MDXRemote.onError`. Do not implicitly enable another feature.

## Independent evaluation paths

| MRF | SCF | Evaluator                              |
| --- | --- | -------------------------------------- |
| Off | Off | `evaluate.tsx`                         |
| On  | Off | `evaluate-with-module-resolution.tsx`  |
| Off | On  | `evaluate-with-source-composition.tsx` |
| On  | On  | `evaluate-with-source-composition.tsx` |

Dispatch SCF first, MRF second, standard last. CAST belongs exclusively to the SCF evaluator. Do not delegate SCF orchestration to the MRF evaluator or introduce `evaluateCore`, generic feature context, callback orchestration frameworks, or common evaluator classes. Limited duplicate orchestration is intentional. Reuse existing compiler, resolver, runtime, cache, scope, VFile and component binding utilities.

MRF must have no runtime dependency on raw preparation or CAST implementation. Standard evaluation has no composition execution or compiler observation. Minimal entry-point validation/routing of disabled markers is permitted. SCF can use the existing resolution-aware compiler even with MRF off. Do not parse twice to select a compiler; import-free documents avoid dependency traversal work.

## Registries and resolution

Use exact own keys. Preserve the existing resolution policy: path-based imports (`./`, `../`, `/`, `//`) use the single absolute URL derived from `baseUrl`; bare, alias and absolute specifiers follow the existing exact-key policy. Precompiled/evaluated MDX namespaces belong to `modules`. Raw documents belong to `sources`; no required `.mdx` suffix, scanning, fetching or extension guessing.

When both features are enabled, reject duplicate own string keys without reading values or executing value getters. Neither registry has priority over the other; do not implement a conflict-resolution framework. Developers must supply nonconflicting keys and must not mutate the registry's key set during evaluation.

With SCF enabled and MRF disabled, registered raw sources resolve through SCF; other imports follow native JavaScript loading (success or native failure). Preloaded registries remain unavailable until MRF is explicitly enabled. Do not auto-enable MRF. The MRF-only `nativeModuleImportFallback` option is ignored in SCF-only mode. When MRF is enabled, keep the existing fallback policy: absent own key only, default true, false is registry-only; registered entries and binding errors remain authoritative. With `disableImports` true preserve existing registry-only surviving-lookups behavior, including the effective policy inherited by reached children. CSR and serialization keep their current contracts.

Preserve the existing raw-source root base requirement when a raw source is statically reached. Canonical URL source keys identify each child's own document URL. Bare/alias keys are allowed and use the configured root base for relative imports and `import.meta.url`, because these keys do not encode a document location. Their document identity is the exact source key, not the root URL. Prefer URL keys for nested documents with distinct locations. Reached noncanonical absolute URL keys retain the prior rejection rule. These explicit details resolve the bare-key integration question without adding another source-location option.

## Raw document lifecycle

SCF owns raw lookup, static graph preparation, cycles, child scope/component inheritance and raw document compilation/execution. Reuse `prepare-raw-mdx-modules.ts` in RSC. Do not prepare unreachable entries. Prepare and execute each statically reached document once per invocation in the existing order, including unused static imports; preserve original module namespace, named/default exports, lexical scope, VFile/frontmatter, provider and component override behavior. Shared dependency namespaces initialize once. Keep the root scope snapshot before any registry value lookup; selected ordinary VFile data is already included. Child scopes are independent shallow copies, child VFile metadata remains local. Dynamic-only raw entries are unsupported; already prepared sources can be reused by dynamic imports. Dynamic-only raw keys fail without loading/compiling their text. Never treat raw source as a preloaded namespace. Keep caches limited to constructed functions and invocation state local.

## CAST public API and routing

Export only the approved RSC wrappers and accessor:

```ts
operateInComposedAst(plugin); // ordinary documents + composed analysis
operateOnlyInComposedAst(plugin); // composed analysis only
getNodeDocumentId(node); // string | undefined
```

Remove `inComposedAst`, `ComposedAstOptions`, `target`, and `"only-composed-ast"`. Each remark and rehype plugin list controls ordinary and composed execution in its own AST stage. Ordinary compilation preserves original plugin identity, parameter types, tuple arguments, relative order, presets, processor-local state and native Unified registration. CAST treats each wrapped registration independently in list order, recursively flattens nested presets, ignores settings, skips false tuples and normalizes true to undefined. Bare repeats do not inherit prior options. No composed deduplication, merging, option cloning or processor context. A non-idempotent dual-target plugin can intentionally transform ordinary content and then transform its composed copy again. Do not special-case particular plugins.

CAST is only effectively active with SCF true, CAST true and at least one effective wrapped remark or rehype registration. With no effective wrapper, do not load the engine, capture/clone ASTs, register identities or initialize composed attachers. Recognized active wrappers with incompatible flags error before compilation; unsupported attachment sites report the marker diagnostic.

## CAST construction and metadata

Keep the mutable **static content-analysis AST**, not a render AST. The final ordinary remark AST, after ordinary remark plugins and conditional ESM removal, is authoritative for composed mdast. Capture it once using `cloneMdast` from `mdast-util-compose@1.1.0`. The final ordinary HAST, after ordinary rehype plugins, is independently authoritative for composed HAST. Use `cloneHast` and `composeHast` from `hast-util-compose@1.0.0`; no mdast snapshot is needed for HAST-only composition. Record default import names and canonical source keys from the captured ESM at each stage; strip analysis ESM as before. After ordinary root metadata and scope snapshot, prepare and execute reached child modules. Assemble each active stage root using its corresponding compose utility, expanding eligible raw default flow JSX with empty authored bodies in that stage’s final tree order. No span matching, HAST/recma use-site verification, generated render snapshots or default-binding reconciliation. Inserted, copied and reordered occurrences work without positions. Props and expressions are not evaluated. Named or namespace uses, runtime expressions, precompiled/native components, inline JSX and occurrences with authored body children are not themselves expanded. Traverse all AST children without a container whitelist. Layouts do not prevent composition. Only prepared raw documents are eligible; missing snapshots leave uses opaque without additional compile/execute work. Later compiler changes are not reconciled; plugin ordering, cross-stage compatibility and consistency of derived metadata are the developer's responsibility. MRF import-lowering provenance remains unchanged. Each occurrence is independently mutable, with deferred capture errors and utility-owned cloning and composition safeguards. No runtime rendering simulation, child substitution, heading-specific processing or mutation projection.

The private WeakMap associates ordinary mdast and HAST nodes with document identity when CAST is active. Composed identities are resolved by the utility getters, registered only when the corresponding stage loads; ordinary identities take precedence. This also exposes source identities from independent compositions using the same loaded utility module instance. Root: always undefined; base URL and VFile path remain resolution/diagnostic inputs. Child: exact resolved source registry key. Existing moved nodes retain identity; user-created or replaced nodes may be unknown until an internal registration boundary. No public provenance framework or node/VFile metadata injection.

After child execution and before root execution, initialize each enabled wrapped attacher without processor context, ignoring non-transforming attachers. Execute the same-type transformer list sequentially using `unified-ast-transform@1.1.0`, preserving tree and VFile replacement. No composed Unified processor, settings, deduplication or option merging. Fresh analysis VFile carries root source/path and fresh data. Composed remark runs first, then composed rehype on its independently assembled HAST, receiving the VFile returned by composed remark. Only the final VFile is committed, so a replacement may discard previous metadata/messages. Failure in either stage prevents composed metadata commit. On success commit produced metadata and messages to the original root VFile, then inject selected produced fields into root scope. Composed metadata takes precedence over colliding ordinary keys and aliases. Do not replay ordinary values, inject into already-executed children or add transactional metadata infrastructure. Preserve original VFile identity, frontmatter, replacement VFile semantics, normal assignment/getter/setter behavior, child error precedence and nontransactional commit failure semantics. Mutations only affect later composed plugins; intentional root output changes through produced metadata are allowed.

## Source organization and loading

```text
src/lib/source-composition/
  operate-in-composed-ast.ts
  node-document-id.ts
  composed-ast.ts
src/rsc/
  evaluate.tsx
  evaluate-with-module-resolution.tsx
  evaluate-with-source-composition.tsx
  prepare-raw-mdx-modules.ts
```

Keep raw preparation in RSC. Dynamically load selected evaluator; SCF dynamically loads CAST engine only when effectively active. Keep wrapper and accessor lightweight; WeakMaps lazily initialized. Standard and MRF-only evaluation do not load raw preparation or CAST engine. CSR/serialization must not reach these modules. Generic type-only compiler hooks permitted. No new package entry point. Retain existing ESM packaging. Unified is a development dependency only; production plugin and transformer types are imported from `unified-ast-transform`. Only the lazy CAST engine imports the standalone composition and transformation utilities at runtime. Import each composition utility dynamically only when that stage has effective registrations; do not capture the inactive stage. Runtime gating is not complete build-time tree shaking: a bundler may emit lazy chunks. Require actual Webpack/Turbopack production graph evidence before making bundle elimination claims.

## Diagnostics and documentation

Feature prefixes: `[module resolution in mdx]`, `[source composition in mdx]`, `[composed ast in mdx]`. Preserve native import errors instead of relabeling unrelated runtime failures. Report key conflicts with the key and both registry names. Document MRF separately from SCF. MRF covers namespace registration, static/dynamic imports, native fallback and CSR. SCF covers raw source registration, inheritance, preparation, combined features and CAST as a dedicated section. Precompiled/evaluated namespaces remain MRF examples. Raw examples move to SCF. Companion `remark-flexible-toc` and `rehype-flexible-slug` remain independent packages; no NMRC dependency or slug-specific logic. Preserve limitations concerning repeated document occurrences, slug collisions and runtime-generated headings.

## Validation and scope

Test all valid and invalid activation combinations, empty registries, no implicit activation, no getter reads in conflict validation, source and module behavior, native misses, child graph/order/cache/scope isolation, CAST wrappers and metadata, and dependency boundaries. Preserve stable tests and all existing regression intent; change earlier beta API assertions only where this contract intentionally supersedes them. No Vitest or dependency upgrades, version, staging, commit, push or publish. Require production build, strict TS and 100% type and V8 coverage, lint/Prettier, Node 22/24 × React 18/19, react-server condition, packed latest-stable Next.js Webpack/Turbopack consumer integration, runtime and memory comparisons after MR24 before release acceptance. Keep MR18 historical findings separate; CAST recma observation and classic JSX reconciliation are removed by MR22.

Out of scope: composed ESTree, cross-stage CAST reconciliation, second compilation, executable projection, compiler barriers, duplicate independent resolver, custom option merging/clone framework, comprehensive provenance, asynchronous source loaders/execution research, runtime slug generation, shared evaluator orchestration, new entry points, and compatibility shims for earlier beta APIs.
