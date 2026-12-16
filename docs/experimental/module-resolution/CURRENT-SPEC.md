# Current implementation specification

This document records accepted technical decisions. See [AGENTS.md](../../../AGENTS.md) for working rules, [STATUS.md](STATUS.md) for completed work and [ROADMAP.md](ROADMAP.md) for planned stages. Historical proposals are indexed in [RESEARCH-INDEX.md](RESEARCH-INDEX.md).

## 1. Purpose and scope

NMRC accepts MDX as data (local text, CMS, database, API) and compiles it with `@mdx-js/mdx` to a JS function body. Bundlers cannot see imports embedded in that source string. The feature bridges such imports to application-supplied namespaces and, in RSC, to supplied MDX source text. NMRC does not bundle TypeScript, scan files, or fetch modules. Use cases include package and subpath imports, asset imports, nested MDX and layouts, and relative and alias specifiers. `components` handles component mapping and `scope` supplies lexical data.

### Accepted architecture

- The published `v3.1.0-beta.0` tag and artifact are the immutable experimental reference. The current source tree contains one integrated implementation and exports only the existing root, `/rsc`, `/serialize`, `/csr` and `/utils` entry points. Stable v3.0.0 is the compatibility baseline. Keep its test inputs, fixtures and snapshots intact. The maintainer approved updating export expectations for the unified `mod` result.
- On the existing `/rsc` paths, `evaluate` and `MDXRemote` use module resolution when `options.modules !== undefined`. An empty registry opts in. RSC `Modules` accepts namespace objects or primitive raw MDX source strings. On `/csr`, `hydrate`, `hydrateLazy`, `MDXClient` and `MDXClientLazy` accept top-level namespace-only `modules` with the same presence rule. The separate async CSR APIs keep their existing execution and import behavior.
- On `/serialize`, only `options.enableModuleResolution === true` opts in. The result remains `{ compiledSource, frontmatter, scope }` or the existing error result. The application supplies namespaces where the code runs.
- `evaluate` and `serialize` dynamically import their API-local module-resolution pipelines when opted in. Standard execution keeps the existing compiler and native import behavior. The synchronous resolver is a static runtime dependency. Only a supplied registry adds an invocation-local lookup adapter, which creates the resolver on its first lookup. The compiler, provenance plugins and raw MDX preparation stay outside the CSR graph.
- Published beta.2 is the registry-only reference. The integrated implementation adds RSC native fallback on registry misses. CSR and serialization stay registry-only and the public entry points stay the same.
- CSR retains its synchronous and deferred-synchronous lazy lifecycle, and RSC `evaluate` remains async. Static lowering replaces only compiler-generated awaits. Authored awaits are preserved, including top-level await, which can produce a construction error on the sync path. Dynamic imports keep Promise-based lookup. RSC can resolve an absent key through the native loader when fallback is active. Import attributes and upstream ESM lowering limitations are outside this contract.
- Keep trusted-MDX security model; no sandbox. Edge/Workers special compatibility out of scope (dynamic code evaluation is restricted; do not claim Reflect itself is universally absent). No new module cache, global registry or cached execution results.

Use namespace imports to supply the original module objects. The runtime uses their exports directly, including bundler-generated defaults.

Opted-in RSC prepares raw MDX only when a static registry lookup reaches it. A used raw source key must equal its canonical URL, and the root must have a valid `mdxOptions.baseUrl` when preparation is needed. Each imported document uses its key as `baseUrl` and shares the root compiler options. Relative and absolute specifiers follow the existing resolution rules. Namespace-only lookups keep their existing requirements. The caller supplies the source text and retains ownership of its registry. Each reachable MDX document compiles and executes once per call, shared dependencies retain their namespace identity, and cycles report their URL chain. Dynamic-only imports require a namespace already available at runtime. Source discovery and acquisition belong to the application.

Successful `evaluate`, `hydrate` and ready lazy or async hydration results return the complete compiled MDX module in `mod`. Its `default` is the original compiled component and can be rendered with props and `components` or supplied to another document through `modules`. The result includes `default` with or without a registry. `content` retains the entry point’s component mapping and layout behavior. Error and pending results have an empty `mod`. Frontmatter remains separate unless the document explicitly exports one of its values.

### RSC composed AST

The experimental worktree implements the [maintainer-approved final contract](MR18-FINAL-CONTRACT.md). Published beta.4 predates this feature. The [MR18D implementation plan](MR18D-IMPLEMENTATION-PLAN.md) maps the source boundaries and release checks.

- The RSC API uses `inComposedAst(plugin, options?)`, `enableComposedAst?: boolean` and `getNodeDocumentId(node): string | undefined`. An omitted target registers the original plugin in both phases. The only explicit target is `"only-composed-ast"`. Keep Unified options, tuples, duplicate behavior and relative order within each phase. Use one list of remark plugins.
- Activation requires `enableComposedAst === true` and an effective composed registration. An active wrapper without activation reports `[composed ast in mdx] Using inComposedAst() requires enableComposedAst to be set to true.` Without active wrappers there is no composition-engine load, tree capture, clone or identity registration.
- Capture ordinary transformed mdast within existing compilation. Native `structuredClone` detaches each occurrence after descriptor checks for getters, proxies and shared memory. Capture errors surface when a document contributes to analysis, after ordinary child processing. Expansion limits fail explicitly.
- Build one mutable mdast in JSX occurrence order. Eligible raw default flow JSX may carry props and must have an empty authored body. The implementation checks source spans, HAST and final recma use sites, plus the surviving default binding. Ambiguous or opaque uses retain their authored nodes and children.
- Register document identity on ordinary mdast and HAST nodes and composed copies through a private WeakMap. Child identity is its canonical registry key. Root identity is its canonical URL, its VFile path as supplied, or undefined. Document IDs stay outside node data, VFile data and scope.
- Preserve beta.4 graph preparation, ordinary VFile injection, the pre-registry scope snapshot, child order and single compilation and initialization. After child execution, process the composed tree with a fresh root-facing VFile and metadata bag. Commit produced metadata after successful processing and inject selected fields before root execution. Composed values take precedence on colliding keys and shared aliases. Unchanged ordinary fields are applied once and children retain their ordinary snapshots.
- Keep the analysis engine behind an active RSC dynamic import. Unified is a direct runtime dependency at the existing version range. Actual production chunk behavior is audited separately. The published `remark-flexible-toc` and `rehype-flexible-slug@1.0.0` packages are independent consumer choices.

### RSC hybrid resolution

The RSC option `nativeModuleImportFallback?: boolean` applies to `evaluate` and `MDXRemote`. It is active when `modules !== undefined`, `!disableImports`, and `nativeModuleImportFallback !== false`. Serialization and all CSR entry points retain their existing contracts.

| `modules`                | `disableImports`   | `nativeModuleImportFallback` | Resolution                                                          |
| ------------------------ | ------------------ | ---------------------------- | ------------------------------------------------------------------- |
| Omitted or `undefined`   | Any                | Any                          | Standard pipeline, including native relative imports with `baseUrl` |
| Provided, including `{}` | Omitted or `false` | Omitted or `true`            | Registry first, native fallback on misses                           |
| Provided                 | Omitted or `false` | `false`                      | Registry only                                                       |
| Provided                 | `true`             | Any                          | Registry only for surviving lookups, using `runSync`                |

Only an absent own registry key can activate fallback. Existing entries remain authoritative, including invalid namespaces, missing named or default bindings, raw MDX source strings, and failures while preparing raw MDX. Dynamic-only raw entries retain their existing error. Raw dependencies inherit the root's effective fallback policy and use their own URL.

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
    modules: { "date-fns": DateFns, [introductionUrl.href]: introductionSource },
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

The application can populate `modules` through eager bundler discovery or a generated manifest. Normalize discovered asset keys against the module that performs discovery, and use each MDX document's own URL for `mdxOptions.baseUrl`. Discovery tied to a build does not include files added after deployment. NMRC does not depend on a bundler or glob API. `@next/mdx` and `@mdx-js/loader` are consumer-only alternatives for bundler-compiled MDX imports. NMRC compiles the remote source in either case.

For production, start by eagerly discovering only reusable MDX sources for `modules`, such as introductions, conclusions and disclaimers in `content/partials/` or `content/shared/`. Pass each root document directly as `source`. The consumer chooses the discovery scope and directory layout.

The registry transform supports top-level, string-source late import declarations in supported positions, including imports generated by `recma-mdx-import-media`. Valid replacements or removals by `recma-mdx-change-imports` stay in effect and do not become static dependencies. Provenance and unsupported ESM checks still apply. Current compatibility evidence is recorded in STATUS under MR5E and MR5F.

## 5. Runtime, cache and React contract (MR4C/D)

Registry lookup uses exact own keys. Registry-only misses, invalid registries, and invalid namespaces use the established error paths. Opted-in RSC may use the native loader for an absent key under the policy above. Dynamic lookup preserves coercion and rejection behavior, including Promise assimilation of a callable `then` export. Adapters are execution-local. Each runtime cache stores only constructed functions, with separate sync and async modes, a 64-entry limit, a 2 MiB key budget, opt-out and eviction. Registry values, modules, results and React content stay outside the cache. Concurrent calls keep their inputs isolated. The CSR sync and lazy APIs use registry reference changes to reexecute, while unrelated renders with a stable reference preserve state. In-place registry mutation is not tracked. Preserve lazy scheduling and cancellation.

## 6. Documentation and deferred work

The README introduces optional module resolution with a bare-package import on the existing RSC entry point. The [module resolution guide](../../module-resolution.md) and its [Webpack supplement](../../module-resolution-webpack.md) document verified usage, the trust model, CSR limits and representative benchmark results. [ROADMAP.md](ROADMAP.md) distinguishes deferred research from implementation stages. Publishing and release decisions remain with the maintainer.
