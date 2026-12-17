# Current implementation specification

This document records accepted technical decisions. The [MRF / SCF / CAST revised contract](MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md) supersedes earlier beta feature activation and mixed registry decisions. MR20–MR22 introduced utility-owned assembly and cloning, root identity and stage-local analysis. MR23 adds unrestricted container traversal, layout-independent composition and processor-free CAST transformer execution; see [MR23 implementation report](MR23-IMPLEMENTATION-REPORT.md). The MR23 implementation candidate requires local regression validation. See [AGENTS.md](../../../AGENTS.md) for working rules, [STATUS.md](STATUS.md) for completed work and [ROADMAP.md](ROADMAP.md) for planned stages. Historical proposals are indexed in [RESEARCH-INDEX.md](RESEARCH-INDEX.md).

## 1. Purpose and scope

NMRC accepts MDX as data (local text, CMS, database, API) and compiles it with `@mdx-js/mdx` to a JS function body. Bundlers cannot see imports embedded in that source string. The feature bridges such imports to application-supplied namespaces and, in RSC, to supplied MDX source text. NMRC does not bundle TypeScript, scan files, or fetch modules. Use cases include package and subpath imports, asset imports, nested MDX and layouts, and relative and alias specifiers. `components` handles component mapping and `scope` supplies lexical data.

### Accepted architecture

- The published `v3.1.0-beta.0` tag and artifact are the immutable experimental reference. The current source tree contains one integrated implementation and exports only the existing root, `/rsc`, `/serialize`, `/csr` and `/utils` entry points. Stable v3.0.0 is the compatibility baseline. Keep its test inputs, fixtures and snapshots intact. The maintainer approved updating export expectations for the unified `mod` result.
- On `/rsc`, explicit `enableModuleResolution` selects MRF and `enableSourceComposition` selects SCF; both default false. `modules` is namespace-only, `sources` is raw source strings. Registry presence is not activation. SCF takes dispatch priority over MRF; CAST requires SCF and an effective wrapped registration. Omitted and empty enabled registries are equivalent. Inconsistent options and duplicate own keys across registries are configuration errors.
- On `/csr`, `hydrate`, `hydrateLazy`, `MDXClient` and `MDXClientLazy` retain namespace-only runtime `modules`. On `/serialize`, only `options.enableModuleResolution === true` opts in. The async CSR APIs retain existing behavior.
- The standard, MRF and SCF evaluators are independent; limited duplicate orchestration is intentional. Conditional dynamic imports isolate MRF, SCF and the CAST engine. MRF does not import raw preparation; SCF may reuse module-resolution utilities without enabling MRF. Raw preparation remains RSC-only. No second resolver or common evaluator framework.
- Published beta.2 is the registry-only reference. The integrated implementation adds RSC native fallback on registry misses. CSR and serialization stay registry-only and the public entry points stay the same.
- CSR retains its synchronous and deferred-synchronous lazy lifecycle, and RSC `evaluate` remains async. Static lowering replaces only compiler-generated awaits. Authored awaits are preserved, including top-level await, which can produce a construction error on the sync path. Dynamic imports keep Promise-based lookup. RSC can resolve an absent key through the native loader when fallback is active. Import attributes and upstream ESM lowering limitations are outside this contract.
- Keep trusted-MDX security model; no sandbox. Edge/Workers special compatibility out of scope (dynamic code evaluation is restricted; do not claim Reflect itself is universally absent). No new module cache, global registry or cached execution results.

Use namespace imports to supply the original module objects. The runtime uses their exports directly, including bundler-generated defaults.

SCF prepares raw MDX from `sources` only when a static lookup reaches it. A reached absolute URL key must be canonical; bare and alias keys are allowed. The root needs a usable base URL when preparation is needed. Absolute URL children use their own key as `baseUrl`; bare/alias children use the root base and retain their exact source key as document identity. Each reached document compiles and executes once per call, shared dependencies retain namespace identity, and cycles report their key chain. Dynamic-only raw sources are unsupported. Keep independent shallow child scope, component binding, frontmatter and VFile semantics. Source discovery and acquisition belong to the application.

Successful `evaluate`, `hydrate` and ready lazy or async hydration results return the complete compiled MDX module in `mod`. Its `default` is the original compiled component and can be rendered with props and `components` or supplied to another document through `modules`. The result includes `default` with or without a registry. `content` retains the entry point’s component mapping and layout behavior. Error and pending results have an empty `mod`. Frontmatter remains separate unless the document explicitly exports one of its values.

### RSC composed AST

CAST is an optional SCF capability under the [revised architecture contract](MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md). The [MR18 final contract](MR18-FINAL-CONTRACT.md) and [MR18D plan](MR18D-IMPLEMENTATION-PLAN.md) remain historical analysis evidence.

- The RSC API exposes `operateInComposedAst(plugin)`, `operateOnlyInComposedAst(plugin)` and `getNodeDocumentId(node): string | undefined`. The first routes to ordinary compilation and CAST, the second only to CAST. Preserve native Unified registration semantics only for ordinary compilation. CAST flattens wrapped registrations within nested presets in list order, ignores settings, treats each registration independently, skips tuples with a first option of false, normalizes true to undefined, and passes other options by reference. There is no composed deduplication, option merging or processor context.
- CAST activation requires SCF true, `enableComposedAst === true` and an effective wrapped registration. Invalid activation reports a feature-specific configuration error. Without effective wrappers, no engine load, AST capture, clone or identity registration occurs.
- Capture ordinary transformed mdast within existing compilation using `cloneMdast` from `mdast-util-compose@1.1.0`. Capture errors surface when a document contributes to analysis, after ordinary child processing. Delegate mdast cloning safety, assembly, occurrence cloning, cycle detection and resource safeguards to the utility; use its default depth (100), occurrence (10,000 excluding root) and output-node (100,000) limits and internal per-clone/aggregate metadata budgets. No separate NMRC mdast validator, prototype whitelist, Proxy detection or cumulative capture-entry budget remains. MR22 removes CAST cross-stage reconciliation and its ESTree snapshots.
- Build one mutable mdast from final ordinary remark snapshots in occurrence order. Resolve default import bindings from snapshot ESM using the existing canonical specifier resolver. Match eligible raw default flow JSX by name, without position or downstream compiler evidence; props are not evaluated. Preserve inline JSX and occurrences with authored body children, but traverse all AST children without container whitelists. Layouts do not prevent root or child composition. Only prepared raw snapshots contribute. Do not prepare additional runtime dependencies for analysis. Rehype/recma changes do not reconcile or invalidate mdast analysis. Plugin ordering and cross-stage metadata consistency belong to the developer. Keep MRF executable import provenance independent of CAST. Composed HAST is deferred; composed ESTree is out of scope.
- Register document identity on ordinary mdast and HAST nodes and composed copies through a private WeakMap. Child identity is its resolved source registry key (canonical URL or exact bare/alias key). Root identity is always undefined; root `baseUrl` and VFile path remain available for resolution and diagnostics. The composed source IDs supplied by the utility are registered through NMRC's existing accessor before composed plugins run. Document IDs stay outside node data, VFile data and scope.
- Preserve beta.4 graph preparation, ordinary VFile injection, the pre-registry scope snapshot, child order and single compilation and initialization. After child execution, initialize each enabled wrapped plugin once per occurrence without processor context, ignoring attachers that return no transformer. Execute the prepared same-type transformers sequentially using `transform` from `unified-ast-transform@1.0.0` with a fresh root-facing VFile and metadata bag. No processor-dependent attachers, settings, registration merging or parser/compiler behavior is supported in CAST. Sync, Promise and callback transformers retain tree/file replacements. Commit produced metadata after successful processing and inject selected fields before root execution. Composed values take precedence on colliding keys and shared aliases. Unchanged ordinary fields are applied once and children retain their ordinary snapshots.
- Keep the analysis engine behind an active RSC dynamic import. NMRC no longer imports Unified at runtime directly; retain its direct install dependency for public declaration imports at the existing version range. `mdast-util-compose` and `unified-ast-transform` are runtime-imported only from the lazy CAST engine. Unified remains in the installed dependency graph via public types and MDX. Actual production chunk behavior is audited separately. The published `remark-flexible-toc` and `rehype-flexible-slug@1.0.0` packages are independent consumer choices.

### RSC hybrid resolution

The RSC option `nativeModuleImportFallback?: boolean` applies when MRF is explicitly enabled and `disableImports` is false. It defaults true. With SCF alone, unregistered imports follow native JavaScript loading (unless `disableImports` enforces registry-only surviving lookups). With both flags off, standard MDX evaluation is unchanged. Registered own namespace/source entries are authoritative. Registry-only mode and missing bindings preserve existing error behavior. Child raw dependencies inherit the effective fallback policy.

Hybrid compilation uses the existing final recma pass to add a native miss branch at each static lookup site. Registry hits complete synchronously and keep MR11 binding validation. On a miss, the branch awaits the native result at that site. This preserves import ordering and earlier errors. Raw dependency preparation keeps its existing traversal and leaves native misses for execution. Native results follow standard MDX's `import()` behavior, including callable `then` and missing-binding behavior. Dynamic fallback starts when invoked and propagates native rejections. Both use canonical module keys and defer to the host for loadability. The RSC adapter constructs its native loader lazily at the existing function-cache site. The adapter and its registry belong to the invocation. The cache stores only constructed functions. See [MR13B validation](MR13B-HYBRID-VALIDATION.md) for ordering, isolation, and compiled-source comparisons.

```tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";
import * as DateFns from "date-fns";

const baseUrl = new URL("https://content.example/guide.mdx");
const introductionUrl = new URL("./introduction.mdx", baseUrl);

<MDXRemote
  source={source}
  options={{
    mdxOptions: { baseUrl },
    enableModuleResolution: true,
    enableSourceComposition: true,
    modules: { "date-fns": DateFns },
    sources: { [introductionUrl.href]: introductionSource },
  }}
/>;
```

```tsx
// Server
import { serialize } from "next-mdx-remote-client/serialize";
const serialized = await serialize({ source, options: { enableModuleResolution: true } });
// Client module
import { MDXClient } from "next-mdx-remote-client/csr";
import * as DateFns from "date-fns";
// Supply the namespace locally, outside the serialized Flight/JSON data.
<MDXClient {...serialized} modules={{ "date-fns": DateFns }} />;
```

## 2. Compiler contract

`composeCompileOptions` in `src/lib/module-resolution/compile-with-module-resolution.ts` composes the opted-in compiler plugin lists. User remark plugins precede conditional ESM removal. User rehype plugins precede `rehypeModuleProvenance`. After MDX function-body lowering, `recmaModuleProvenance` runs before user recma plugins, and `recmaModuleResolution` runs after them. The three internal plugins share typed, invocation-local state kept outside VFile data. Preserve export, destructuring, layout, spread and side-effect shapes. Distinguish generated static awaits from authored awaits using provenance rather than missing positions alone. Reject unproven transformations while allowing legitimate plugin replacements. Keep AST rewriting in internal compiler plugins, without regex-based rewriting or compiler tooling in the browser.

The compiler allocates one lexical resolver binding based on the final AST, independently of `scope`. Its name stays internal to the compiler. The generated declaration reads `arguments[0].moduleResolution`. With a registry, it gets an invocation-local adapter stored in an own, read-only data property. In registry-only execution the first lookup creates and memoizes the resolver. In hybrid execution the adapter checks registry entries directly and initializes the native loader on its first miss. Imports-free output and uncalled dynamic imports leave both mechanisms uninitialized. Without a runtime registry, a shared, immutable runtime fallback throws at static lookup or rejects the Promise when a dynamic import is called. Opted-in output with no executed lookup can run without a registry. The runtime keeps registries outside the constructed-function cache, and dynamic imports can retain their invocation's resolver. The runner always owns the first argument. `runMdxOptions` is reserved and rejected in registry-enabled scope before static preparation can read the registry and again before function construction. Without a registry, a `scope.runMdxOptions` entry cannot replace the internal argument. Other scope bindings retain their existing behavior.

Compiled JavaScript carries no module trailer or version marker. The runtime does not inspect the source to enable the resolver. The ordered static dependency keys remain internal compiler output for RSC preparation. `compiledSource` is an internal compiler/runtime contract. Use matching NMRC builds for serialization and execution. Compatibility across incompatible versions is not guaranteed.

Registered static resolution returns the original namespace directly, without cloning, enumeration, Promise assimilation or speculative export access. During execution the resolver checks explicitly requested named and default bindings with `Object.hasOwn`. This includes unused bindings and explicit named re-exports. The compiler forwards original export names, including `default` and names from late imports. An own property with value `undefined` satisfies the check. A lookup with no explicit bindings passes no binding list. Namespace imports, dynamic imports, side-effect imports and wildcard re-exports retain their existing behavior. A registry-only miss reports `[module resolution in mdx] Module "…" is not registered`. A missing binding on a registered module reports `[module resolution in mdx] "…" is not registered for module "…"`. The resolver validates lookups as they execute, with no native ESM linking pass or checks during serialization. Preserve existing frontmatter, scope, components, provider, `disableImports` and `disableExports` semantics. `disableImports` retains the existing static import removal policy. MDX execution still requires trusted source.

## 3. Specifiers and baseUrl

The maintainer approved the resolution semantics of MDX's generated `_resolveDynamicMdxSpecifier` helper. Use the existing `mdxOptions.baseUrl` API. Preserve absolute URL strings verbatim, including their original spelling. For other string specifiers beginning with `/`, `./`, or `../`, use `new URL(specifier, baseUrl).href` with a usable document base. This includes protocol-relative `//` specifiers. Bare package names and subpaths, aliases such as `@/` and `~/`, and `#` specifiers retain their exact strings. These namespace lookups need no base URL.

Each explicit root-relative import has a single URL-based registry key. The module lookup has no raw root fallback or application-root convention. It performs no filesystem discovery, extension or index guessing, symlink probing, or network fetching. Markdown image URLs and HTML URL attributes retain their normal behavior. A document base can be a URL or a string. `baseUrl: import.meta.url` identifies the caller module. For nested content, use `new URL(documentPath, rootUrl)` to identify the actual MDX document. A logical document URL can avoid embedding absolute server filesystem paths in serialized code.

Compile-time normalization must produce the same keys as the upstream helper for the same specifier and base. A static path without a usable document base produces a compile error. Transformed dynamic imports pass the original argument and the effective base to the runtime adapter. A configured compile-time base takes precedence, otherwise the generated code reads the runtime base through MDX's binding. Preserve authored awaits and the binding and guard needed for `import.meta.url`. CSR does not add runtime base URL forwarding to the serialization contract.

## 4. Asset and MDX discovery — priority and limits

Public `![Logo](/images/logo.png)` or `<img src="/images/logo.png" />` is already a URL; NO registry entry or transform is needed. Do not require `{default: "/images/logo.png"}` mappings for public references. Explicit import syntax is a module lookup and distinct from a public URL reference; don't invent automatic public imports. An explicit image module import must preserve actual bundler export (Vite URL string, Next.js StaticImageData including src/width/height/blur when available). Existing `components` supplies Next Image or adapters; no special NextImage registry requirement, no automatic rewriting HTML img to Next Image or extracting dimensions/hashes in NMRC.

The application can populate `modules` and `sources` through separate eager bundler discovery or a generated manifest. Normalize discovered asset keys against the module that performs discovery, and use each MDX document's own URL for `mdxOptions.baseUrl`. Discovery tied to a build does not include files added after deployment. NMRC does not depend on a bundler or glob API. `@next/mdx` and `@mdx-js/loader` are consumer-only alternatives for bundler-compiled MDX imports. NMRC compiles the remote source in either case.

For production, start by eagerly discovering only reusable MDX sources for `sources`, such as introductions, conclusions and disclaimers in `content/partials/` or `content/shared/`. Pass each root document directly as `source`. The consumer chooses the discovery scope and directory layout.

The registry transform supports top-level, string-source late import declarations in supported positions, including imports generated by `recma-mdx-import-media`. Valid replacements or removals by `recma-mdx-change-imports` stay in effect and do not become static dependencies. Provenance and unsupported ESM checks still apply. Current compatibility evidence is recorded in STATUS under MR5E and MR5F.

## 5. Runtime, cache and React contract (MR4C/D)

Registry lookup uses exact own keys. Registry-only misses, invalid registries, and invalid namespaces use the established error paths. Opted-in RSC may use the native loader for an absent key under the policy above. Dynamic lookup preserves coercion and rejection behavior, including Promise assimilation of a callable `then` export. Adapters are execution-local. Each runtime cache stores only constructed functions, with separate sync and async modes, a 64-entry limit, a 2 MiB key budget, opt-out and eviction. Registry values, modules, results and React content stay outside the cache. Concurrent calls keep their inputs isolated. The CSR sync and lazy APIs use registry reference changes to reexecute, while unrelated renders with a stable reference preserve state. In-place registry mutation is not tracked. Preserve lazy scheduling and cancellation.

## 6. Documentation and deferred work

The README introduces optional module resolution with a bare-package import on the existing RSC entry point. The [module resolution guide](../../module-resolution.md), [source composition guide](../../source-composition.md) and [Webpack supplement](../../module-resolution-webpack.md) document verified usage, the trust model, CSR limits and representative benchmark results. [ROADMAP.md](ROADMAP.md) distinguishes deferred research from implementation stages. Publishing and release decisions remain with the maintainer.
