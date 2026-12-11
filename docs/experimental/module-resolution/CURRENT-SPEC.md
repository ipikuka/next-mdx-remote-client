# Current implementation specification

This document records accepted technical decisions. See [AGENTS.md](../../../AGENTS.md) for working rules, [STATUS.md](STATUS.md) for completed work and [ROADMAP.md](ROADMAP.md) for planned stages. Historical proposals are indexed in [RESEARCH-INDEX.md](RESEARCH-INDEX.md).

## 1. Purpose and scope

NMRC accepts MDX as data (local text, CMS, database, API) and compiles it with `@mdx-js/mdx` to a JS function body. Bundlers cannot see imports embedded in that source string. The feature bridges such imports to application-supplied namespaces and, in experimental RSC, to supplied MDX source text. NMRC does not bundle TypeScript, scan files, or fetch modules. Use cases include package and subpath imports, asset imports, nested MDX and layouts, and relative and alias specifiers. `components` handles component mapping and `scope` supplies lexical data.

### Accepted architecture

- `next-mdx-remote-client@3.1.0-beta.0`, branch `experimental`, linked worktree `next-mdx-remote-client-experimental`. Stable v3.0.0 is baseline. Existing three worktrees and branches are strictly out of scope. Local pack only, no publish or tag changes.
- The `/experimental/rsc`, `/experimental/csr` and `/experimental/serialize` exports use independent experimental compiler, runtime, cache and lifecycle code. The type-only MDX JSX augmentation re-export is the sole sharing exception. Stable behavior, compatibility and tests remain unchanged.
- Experimental RSC `evaluate` and `MDXRemote` accept `options.modules`, whose values are preloaded namespace objects or primitive strings containing raw MDX. The RSC `Modules` type reflects this union. Experimental CSR `hydrate`, `MDXClient`, `hydrateLazy` and `MDXClientLazy` retain top-level namespace-only `modules`, as does the internal runtime. `ModuleNamespace` remains `object` to accept ESM and virtual namespaces. Validate invalid function and Promise values at lookup without probing `then`.
- The registry is optional. Missing entries use the existing error handling, with no native fallback. There is no new source option, public loader, resolver callback or execution mode. Preserve serialization `{compiledSource, frontmatter, scope}` and its error shape. The browser uses its own preloaded namespaces.
- CSR retains its synchronous and deferred-synchronous lazy lifecycle, and RSC `evaluate` remains async. Static lowering removes only compiler-generated awaits. Authored awaits are preserved, including top-level await, which can produce a construction error on the sync path. Dynamic imports resolve namespaces already available at runtime through Promise-based lookup. Import attributes and upstream ESM lowering limitations are outside this contract.
- Keep trusted-MDX security model; no sandbox. Edge/Workers special compatibility out of scope (dynamic code evaluation is restricted; do not claim Reflect itself is universally absent). No new module cache, global registry or cached execution results.

Use namespace imports to supply the original module objects. The runtime uses their exports directly, including bundler-generated defaults.

Experimental RSC prepares raw MDX only when a static registry lookup reaches it. A used raw source key must equal its canonical URL, and the root must have a valid `mdxOptions.baseUrl` when preparation is needed. Each imported document uses its key as `baseUrl` and shares the root compiler options. Relative and absolute specifiers follow the existing resolution rules. Namespace-only lookups keep their existing requirements. The caller supplies the source text and retains ownership of its registry. Each reachable MDX document compiles and executes once per call, shared dependencies retain their namespace identity, and cycles report their URL chain. Dynamic-only imports require a namespace already available at runtime. Source discovery and acquisition belong to the application.

A successful experimental `evaluate`, `hydrate` or ready `hydrateLazy` returns the complete compiled MDX module in `mod`. Its `default` is the original compiled component and can be rendered with props and `components` or supplied to another document through `modules`. The `content` field remains the rendered element with the entry point's component mapping and layout behavior. Error and pending lazy results have an empty `mod`. Frontmatter remains separate unless the document explicitly exports one of its values. Stable result contracts retain their named-export behavior.

```tsx
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";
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
import { serialize } from "next-mdx-remote-client/experimental/serialize";
const serialized = await serialize({ source });
// Client module
import { MDXClient } from "next-mdx-remote-client/experimental/csr";
import * as DateFns from "date-fns";
// Supply the namespace locally, outside the serialized Flight/JSON data.
<MDXClient {...serialized} modules={{ "date-fns": DateFns }} />;
```

## 2. Compiler contract (MR4B)

`composeCompileOptions` in `compile.ts` composes all experimental compiler plugin lists. User remark plugins precede conditional ESM removal. User rehype plugins precede `rehypeModuleProvenance`. After MDX function-body lowering, `recmaModuleProvenance` runs before user recma plugins, and `recmaModuleResolution` runs after them. The three internal plugins share typed, invocation-local state kept outside VFile data. Preserve export, destructuring, layout, spread and side-effect shapes. Distinguish generated static awaits from authored awaits using provenance rather than missing positions alone. Reject unproven transformations while allowing legitimate plugin replacements. Keep AST rewriting in internal compiler plugins, without regex-based rewriting or compiler tooling in the browser.

The compiler allocates one lexical resolver binding based on the final AST, independently of `scope`. Its name stays internal to the compiler. The generated declaration reads `arguments[0].moduleResolution`, which initializes one resolver lazily for that execution. Imports-free generated code does not read the getter. The runtime receives registries as invocation arguments and keeps them outside the constructed-function cache. Dynamic imports can retain their invocation's resolver. `runMdxOptions` is reserved in `scope` and checked before static dependency preparation can read registry entries and again before function construction.

Compiled JavaScript carries no module trailer or version marker. The runtime does not inspect the source to enable the resolver. The ordered static dependency keys remain internal compiler output for RSC preparation. Experimental `compiledSource` is an internal compiler/runtime contract. Use matching NMRC versions for serialization and execution. Compatibility across incompatible versions is not guaranteed.

Static resolution returns the original namespace directly, without cloning, enumeration, Promise assimilation or speculative export access. MDX itself may destructure or spread exports. Preserve existing error, frontmatter, scope, components, provider, `disableImports` and `disableExports` semantics. `disableImports` removes static ESM declarations and does not sandbox execution.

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

Registry lookup uses exact own keys. Unknown keys and invalid registries or namespace values use the established error paths. Dynamic lookup preserves coercion and rejection behavior, including Promise assimilation of a callable `then` export. Adapters are execution-local. The independent experimental cache stores only constructed functions, with separate sync and async modes, a 64-entry limit, a 2 MiB key budget, opt-out and eviction. Registry values, modules, results and React content stay outside the cache. Concurrent calls keep their inputs isolated. The CSR sync and lazy APIs use registry reference changes to reexecute, while unrelated renders with a stable reference preserve state. In-place registry mutation is not tracked. Preserve lazy scheduling and cancellation.

## 6. Documentation and deferred work

MR8 limits the README change to a small intro link and a standalone experimental section before Security/Types. Document verified package and asset imports, registry keys, `baseUrl`, RSC source preparation, CSR limits and trusted MDX. Preserve stable examples and sections. [ROADMAP.md](ROADMAP.md) distinguishes deferred research from implementation stages. Publishing and release decisions remain with the maintainer.
