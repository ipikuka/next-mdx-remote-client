# Milestone status and validation history

**The stress findings on beta.17 to beta.19 all have a decision, in beta.21.** N4, S7 and S4 became MR53, MR54 and MR55. The others needed no NMRC code and are documented with examples: S2 uses `remarkMdxResolveExpressions` of `unified-mdx-expression-values` 1.3.0, S3 uses `components={{ p: "span" }}` on the tag, and S11 adds the name of the article to the slug prefix. An `instancePrefix` option, automatic removal of `<p>` and compile warnings were rejected. The stress application (App Router, Next.js 16.5.3, React 19.3.1, Node 24.22.3) reported on the published beta.21: Turbopack and Webpack 269 passed and 1 skipped each, the four standalone variants 32/32 each, and all 47 cards as expected in `next dev` with both bundlers. MR53, MR54, MR55 and the solutions for S2, S3 and S11 work as documented, and only the S7 card failed before its test was changed, as intended. Open before stable 3.1.0: merge `experimental` into `main`, keep the stable `publish.yml` of `main` (the one of `experimental` accepts only betas), and remove `"tag": "beta"` from `publishConfig` in `package.json`. The 3.1.0 release note for 3.0.0 users is drafted.

**MR56 is complete and published.** The maintainer published `v3.1.0-beta.22` on 2026-12-28: npm `gitHead` is `17a0719`, the `beta` dist-tag points to it and `latest` stays `3.0.0`. In SCF and SICF, `serialize` wrote the values of `vfileDataIntoScope` into the scope before it compiled the imported documents. When one of them failed, the result had the `error` and, for example, `toc: undefined`, because the CAST plugin that writes it had not run. Next.js cannot serialize `undefined` in `getStaticProps`, so the build stopped with its own message and hid the real error. An `error` result now has the given scope, as it already had for an error in the article. Successful results and `evaluate` are unchanged. Tests are in `tests/test.scope-copy.spec.ts`. Node 24.22.3: 1007 tests in 65 files, 100% V8 and type coverage (9220/9220), TypeScript, ESLint, Prettier and build passed. In the Pages Router application (Turbopack production), first with the local package and then with the published beta.22, the error page builds without a workaround. React 18.3.1: 972 tests in 63 files, 100% V8 coverage, TypeScript, ESLint and build passed.

**React 18 and Pages Router checks of beta.21 (2026-12-28).** React 18.3.1: 964 tests in 63 files (the two React 19 files are excluded), 100% V8 coverage, TypeScript, ESLint and build passed. Pages Router with the published package (Next.js 16.5.1, React 19.3.1, Node 24.22.3): the compared pages have the same HTML in Turbopack production, Webpack production and `next dev`. The solutions for S2 and S3, MR53 and MR55 work with `serialize` and `MDXClient` in both modes, and in the browser (Turbopack production) the counters and the TOC links work without console messages. MR54 does not apply, because `serialize` has no native imports. Webpack was built without the two `/discovered` pages, which use `import.meta.glob` of Turbopack. `/sicf/[slug]` was not requested. These checks found the bug of MR56.

**MR55 is complete and published.** The maintainer published `v3.1.0-beta.21` on 2026-12-28, from commit `aa397f1`. With `format: "detect"`, a document in `sources` whose key ends with `.md` or `.markdown` (or an extension of `mdExtensions`) is compiled as Markdown, in SCF and SICF, `evaluate` and `serialize`. Without `format` and with `"mdx"`, every source stays MDX, by decision, so that a `.md` source with expressions does not silently change. With approval, the `./child.md` case in `test.scf-format.spec.tsx`, which expected MDX with `"detect"`, was removed; the new `test.source-format.spec.tsx` covers it. A missing `vfileDataIntoScope` field stays `undefined` in the scope, as since 3.0.0, and the README now says so. Node 24.22.3: 999 tests in 65 files, 100% V8 and type coverage (9212/9212), TypeScript, ESLint, Prettier and build passed. React 18 and a Next.js application were not run.

**MR54 is complete and published.** The maintainer published `v3.1.0-beta.21` on 2026-12-28, from commit `aa397f1`. A named or default import that a natively loaded module does not export is now an error, `Module "…" has no export named "…"`, instead of `undefined`. It covers static imports, re-exports and imports added by recma plugins in MRF, SCF and SICF. Namespace and dynamic imports are not checked, and standard MDX without a registry is unchanged. An unused misspelled name, which worked before, fails too, as in JavaScript. With approval, the `missing` export was removed from one test in `test.mrf-hybrid.spec.ts` that expected `undefined`. Node 24.22.3: 952 tests in 64 files, 100% V8 and type coverage (9169/9169), TypeScript, ESLint, Prettier and build passed. React 18 and a Next.js application were not run.

**MR53 is complete and published.** The maintainer published `v3.1.0-beta.21` on 2026-12-28, from commit `aa397f1`. An error about a missing import ends with `Did you mean "…"?` when a key of `sources` is similar: the same file name in another folder, case or extension, or at most two typos (fewer in a short name). It covers `evaluate` and `serialize` in SCF and SICF, with and without native imports. MRF alone and lookups at execution in the client are unchanged, so the client bundle does not grow. The comparison (`src/lib/scf/suggest-source.ts`) runs only after an import has failed. No existing assertion changed. Node 24.22.3: 931 tests in 64 files, 100% V8 and type coverage (9118/9118), TypeScript, ESLint, Prettier and build passed. React 18 and a Next.js application were not run.

**MR52 is complete and published.** The maintainer published `v3.1.0-beta.20` on 2026-12-28: npm `gitHead` is `6079417`. SCF CAST now follows the rule of MR51: the headings of a document used as `<Note>…</Note>` are in the composed AST, and the children of the tag take the place of `{props.children}`. The page, the IDs and the number of compilations do not change, only what wrapped plugins see. Children that are rendered with another expression, such as `{open && props.children}`, were in the composed AST before and are not now. Two existing tests changed with approval. The tests of MR51 moved to `tests/test.cast-tag-children.spec.ts` and run with both values of `sourcesCompilation`. Build, 100% type coverage (8940/8940), TypeScript, ESLint and the full suite (904 tests in 63 files) passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run.

**MR51 is complete and published.** The maintainer published `v3.1.0-beta.20` on 2026-12-28: npm `gitHead` is `6079417`. `@ipikuka/mdx` reported that in SICF `<Card>…</Card>` was not a use: it silently rendered the compilation of the first `<Card />`, so its IDs came twice, and its headings were missing from the composed AST. Now every simple flow tag is a use, and its children replace `{props.children}` in the composed AST (CURRENT-SPEC §7). Each such tag is compiled separately, and some heading IDs change. A generated binding for the first use was rejected, because every document would then be compiled once more. SCF CAST followed in MR52. Two existing expectations changed with approval. New tests are in `tests/test.cast-tag-children.spec.ts`. Build, 100% type coverage (8822/8822), TypeScript, ESLint and the full suite (886 tests in 63 files) passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run.

**MR50 is complete and published.** The maintainer published `v3.1.0-beta.19` on 2026-12-28: npm `gitHead` is `39300f0`. It changes an earlier decision after a consumer report: in `evaluate`, an imported document that declares a name of `scope` failed, but worked with `serialize`. Now its own name wins in both, because `evaluate` also runs imported documents as nested functions. In the article the clash is still an error, and the message now names `scope`. One existing test changed with approval. New tests are in `tests/test.scope-name-clash.spec.ts`. Build, 100% type coverage, TypeScript, ESLint and the full suite (868 tests in 62 files) passed on Node 24, with 100% V8 coverage. The messages of Safari and Firefox were tested as texts, not in these browsers. React 18 and a Next.js consumer were not run.

**MR49 is complete and published.** The maintainer published `v3.1.0-beta.19` on 2026-12-28: npm `gitHead` is `39300f0`. A consumer reported that invalid frontmatter in the article made `evaluate` reject, so `onError` of `MDXRemote` did not run; `serialize` did the same, and an error in an imported document had no name. Both now return the error, with the name of the document and the line of the file (`FrontmatterError` in `src/lib/prepare.ts`). Code that catches the rejection must read `error` instead. Tests are in `tests/test.frontmatter-error.spec.tsx`. Build, 100% type coverage, TypeScript, ESLint and 848 tests in 61 files passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run.

**MR48 is complete and published.** The maintainer published `v3.1.0-beta.19` on 2026-12-28: npm `gitHead` is `39300f0`. A consumer reported that `vfileDataIntoScope` writes into the `scope` object of the caller, so calls that share a `scope` got the values of each other, also in 3.0.0. `evaluate` and `serialize` now work on a copy (`copyScope` in `src/lib/util.ts`). Code that reads the values from its own `scope` after the call must read `result.scope` instead. New tests are in `tests/test.scope-copy.spec.ts`. Eight existing expectations that relied on a changed `scope` of the caller were updated with approval. Build, 100% type coverage (TypeScript and `type-coverage`), ESLint and 833 tests in 60 files passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run. On a busy machine two SICF tests can time out; the full suite passed with `--maxWorkers=4`.

**MR47 is complete and published.** The maintainer published `v3.1.0-beta.18` on 2026-12-27: npm `gitHead` is `d3c0784`. It fixes a bug that a consumer reported: in SICF, `getSourceId` returned `undefined` for a document that is imported but not placed as an element, so a plugin took it for the article. SCF was correct. Such a document now has its source ID and still no instance. A plugin that prefixes heading IDs with `getSourceId` now also prefixes these headings. Tests are in `tests/test.source-id.spec.ts`. Build, 100% type coverage (8575/8575), TypeScript, ESLint and 817 tests in 59 files passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run.

**`recma-mdx-share-react` is published (1.0.0 on 2026-12-27; 1.0.1 leaves `createContext` undefined, so that libraries such as `react-icons` load).** It is a separate package of the maintainer and not a dependency of NMRC. It gives natively imported modules the React and the JSX runtime of the page, with `module.registerHooks`, so that they can use hooks. NMRC needed no change. The packed plugin was checked with Next.js 16.5.1 (Turbopack and Webpack production, Turbopack development), without a registry and with `modules`, SCF and SICF. The README and the module resolution guide now recommend it for components that cannot be registered. A consumer tested 1.0.0 with beta.18 in Next.js 16.5.3: standalone output and Webpack in development passed too.

**A native module that throws while it loads stops `next dev`: a bug of Node.js, not of NMRC (2026-12-28).** In development, React installs an `async_hooks` hook whose `promiseResolve` calls `performance.now()`. While a module that throws is evaluated, Node.js throws the error of the module from that call, and an error in a hook ends the process. It happens without NMRC and without Next.js, in Node.js 22.23.5, 24.22.3 and 26.13.1, but not in 20.20.2. Production is not affected, and `evaluate` returns the error there. A syntax error, a missing file, a CommonJS module and a module with a top-level `await` before the error do not stop the process. NMRC needs no change. The bug is open as [nodejs/node#67964](https://github.com/nodejs/node/issues/67964), where a comment reports that a build of `main` from November is not affected.

**MR46 is complete and published.** The maintainer published `v3.1.0-beta.18` on 2026-12-27: npm `gitHead` is `d3c0784`. The maintainer decided to include it in 3.1.0: `debug: { nativeImports: true }` prints the imports that bypass `modules` and `sources` (CURRENT-SPEC). Tests are in `tests/test.native-import-log.spec.tsx`. The README now documents the `debug` option, which already had `compiledSource`. Build, 100% type coverage (8565/8565), TypeScript, ESLint and 813 tests in 58 files passed on Node 24, with 100% V8 coverage. In a packed Next.js 16.5.1 production build (Turbopack), the line appears before the hook error, with and without `modules`. "matches evaluate() configuration errors" in `tests/test.sicf-serialization.spec.tsx` can time out (5 s) on a busy machine; alone it takes about 0.5 s, the same as before this change.

**Documentation after beta.17 (published in beta.18):** a consumer reported that a natively imported component that calls a hook fails with a null dispatcher. It was reproduced with Next.js 16.5.1 and React 19.3.1 in production builds with Turbopack and Webpack, with the packed beta.17: a local `.mjs`, an ESM package and a CommonJS package fail with `useId`, with and without `modules`; without hooks, or registered, they render. `recma-mdx-import-react` also works (checked with Turbopack). The README has a new section "Passing components to MDX", and the module resolution guide has "Components and hooks". The code did not change.

**MR45 is complete and published.** The maintainer published `v3.1.0-beta.17` on 2026-12-26: npm `gitHead` is `4a37c6e`. It comes from a report of a consumer application about beta.16: a compile error did not name the imported document, and its line did not count the frontmatter. The message now names the document (`error compiling MDX in p.mdx:`) and ends with the line of the file (CURRENT-SPEC, "The file and its line"). What plugins see and the compiled output did not change. The maintainer rejected replacing the frontmatter with spaces. New cases are in `tests/test.error-position.spec.ts`; five inline snapshots in three existing test files gained the new last line. Build, 100% type coverage (8497/8497), TypeScript, ESLint and 788 tests in 57 files passed on Node 24, with 100% V8 coverage. Two tests timed out in one run in parallel with other checks and passed when the suite ran alone.

**MR44 and MR43 are complete and published.** The maintainer published `v3.1.0-beta.16` on 2026-12-26: npm `gitHead` is `b78c5c4`, the `beta` dist-tag points to it and `latest` stays `3.0.0`.

- **MR44:** the code frame of a compile error marks the whole reported range. Most MDX syntax errors report their position only in `error.place`, which was not read, so they had no code frame; a wrong closing tag marked the opening tag. The rules and the protection against unusable positions are in CURRENT-SPEC, "Code frame of a compile error". The request came from an audit of a consumer application. New `tests/test.error-position.spec.ts` checks the frames of 29 MDX syntax errors in `evaluate` and `serialize`, errors in imported documents with both values of `sourcesCompilation`, `file.fail` in plugins, and unusable positions. Six inline snapshots in four existing test files changed, only in the marker: `^` became `^^^^^^^^^^^^^` for `<GITHUB_USER>`.
- **MR43:** `getSourceDeclarations` reads the tree once for each plugin instead of on every call. With `withExpressionValues` and `getDeclarations` in an ordinary plugin, 200 headings with an expression now take about 3 ms more instead of 60 ms, and 20 headings no measurable time.
- Documentation: the table of contents examples in the README and in the SCF and SICF guides now pass `getDeclarations: getSourceDeclarations`, after the report from the `@ipikuka/mdx` update. That report found no error in the NMRC code.
- Build, 100% type coverage (8414/8414), TypeScript, ESLint and 774 tests in 57 files passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run.

Open before stable 3.1.0: the React 18 tests and a packed Next.js consumer check for the changes since beta.14, a release note for users of 3.0.0, and the merge of `experimental` into `main` before publishing (see MR41).

**MR42 is complete and published.** The maintainer published `v3.1.0-beta.15` on 2026-12-26: npm `gitHead` is `bb9c9da`, the `beta` dist-tag points to it and `latest` stays `3.0.0`. `getSourceDeclarations` gives a plugin the `import` and `export` statements of a node's own document, also in a composed AST (CURRENT-SPEC §9). An audit of a consumer application found that values of `export const` are missing from heading IDs and the table of contents, and that the table of contents shows the value from `scope` if the same name is there. This stage is the NMRC part and does not change those results alone. `unified-mdx-expression-values` 1.1.0 computes `const` values and accepts `getDeclarations` in its options, and 1.2.0 adds objects and arrays; both are published. With the local builds, the cases of the audit gave correct IDs and table of contents in 26 runs of `evaluate` and `serialize`. Next: `@ipikuka/mdx` passes `getSourceDeclarations`, only to the table of contents plugin in CAST, because the slug plugin finds the statements in the tree. A name in both `scope` and an imported document works in `serialize` and is a JavaScript error in `evaluate`; the maintainer decided to leave it so. Build, 100% type coverage (8260/8260), TypeScript, ESLint and 715 tests in 56 files passed on Node 24, with 100% V8 coverage. React 18 and a Next.js consumer were not run. Compared with beta.14, the compile time without `getSourceDeclarations` did not change measurably, the package grew by 2 KB and the client code did not change.

**MR41 is complete and published.** The maintainer published `v3.1.0-beta.14` on 2026-12-25: npm `gitHead` is `aac2501`, the `beta` dist-tag points to it and `latest` stays `3.0.0`. A compile error now has the value that was caught as its `cause`, so a user can see which plugin threw (CURRENT-SPEC, "Compile errors"). A thrown string appears in the message instead of an unrelated `TypeError`. `serialize` returns the cause as plain JSON without `undefined` fields and `ancestors`. Messages and code frames did not change, and no existing test changed. Build, type coverage, TypeScript, ESLint and 698 tests in 55 files passed on Node 24; `ignore-scripts=true` in `.npmrc` makes `npm test` skip its build, so run `npm run build` first. The packed package was checked with Next.js 16.5.1 (React 19) in development and production, with `onError` as a Server and a Client Component and with `serialize` in the `pages` router: five error cases each, all 200. React 18 was not checked in a real application. Beta.14 also changes the SICF guide example for custom IDs and links to `prefixExistingIds` and `rehypeSeparateLinks`. After beta.14, only the SICF guide changed: what a use without its own name shares, and why a use should stand alone. Before publishing 3.1.0, merge `experimental` into `main`: the relative `docs/` links of the README point to the default branch on npm, and those files are not on `main` yet.

**MR40 is complete and published.** The maintainer published `v3.1.0-beta.13` (tag at `d10cd9b`) on 2026-12-24. Without `sources`, plugins wrapped with `operateInComposedAst` or `operateOnlyInComposedAst` now run as ordinary plugins instead of reporting an error, so a wrapper package can use one plugin list for every call (CURRENT-SPEC, "RSC composed AST"). `sourcesCompilation` without `sources` is still an error. The request came from the `@ipikuka/mdx` update. Tests that expected the error now expect the plugin to run. Build, type coverage, TypeScript, ESLint and 681 tests in 54 files passed. Beta.13 also extends the public guides after the same review: options per router, custom IDs and links in SICF, and what counts as a use. `v3.1.0-beta.12` contains only the move of the CAST files to `src/lib/cast` and a guide section, without a change in behavior.

**MR39 is complete and published.** The maintainer published `v3.1.0-beta.11` on 2026-12-24: npm `gitHead` is `8934744`, the `beta` dist-tag points to it and `latest` stays `3.0.0`. `getSourceContext`, `getSourceId` and `getSourceInstanceId` returned `undefined` for nodes after a plugin that returns a new tree, such as `rehype-raw`. Ordinary compilation now records the tree after every user plugin, also inside presets (CURRENT-SPEC §9). Build, type coverage, TypeScript, ESLint and 673 tests in 53 files passed. Compile time was unchanged with 0 and 20 plugins, and about 10% lower when a plugin asks after a rebuild. The test suite uses a plugin that clones the tree; the published package was also checked with the real `rehype-raw`, `rehype-flexible-slug` and composed `rehype-flexible-toc` in `evaluate` and `serialize` with SICF, including a remark plugin that adds an `html` node. Open: in SICF, an ordinary rehype plugin that rebuilds the tree still hides the imported documents from composed remark plugins, without an error; the SICF guide documents this.

**MR38 is complete and published.** The maintainer published `v3.1.0-beta.10` on 2026-12-22: npm `gitHead` is `feb1769`, the `beta` dist-tag points to it, `latest` stays `3.0.0`, and its `dist` is identical to the package validated in MR38C. The four public guides (module resolution, Webpack, SCF and SICF) were then rewritten as step-by-step tutorials; their examples ran on Next.js 16.5.1. A pre-3.1.0 check of the beta.10 `dist` against 3.0.0 (Next.js 16.5.1, Node 24.22.3) found no measurable difference in `evaluate`, `serialize`, `hydrate` or load time with the new features unused; the client code of a page with `MDXClient` grew by 0.6–0.75 KB gzip. In standalone output with Turbopack, the `outputFileTracingIncludes` key `/articles/[slug]` copies nothing, while `/articles/*` works with both bundlers; the guide now uses the latter. No further stage is approved. The [contract](contracts-and-reports/MR38-OPTIONS-CONTRACT.md) removes the `enable*` flags, except `enableModuleResolution` in `serialize`. MR31A–E and MR32–MR37 are accepted. The maintainer published `v3.1.0-beta.9` (MR36 and MR37) on 2026-12-21: npm `gitHead` is `2d3f566`, the `beta` dist-tag points to it, `latest` stays `3.0.0`, and a local `npm pack --dry-run` of that commit has the same shasum (`cb9004b`) and 199 files. **MR29, the beta.7 release and performance audit, is complete.** The maintainer published `v3.1.0-beta.7` with the MR27 optimizations and the MR28 source identity rename. The SCF/SICF performance audit confirmed the expected improvement over beta.6; see the [MR29 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR29-BETA7-PERFORMANCE-AUDIT.md). SICF-Audit C native fallback documentation is complete. The standard and isolated standalone Next.js consumer audits cover beta.6 and reported no NMRC runtime defect. No further optimization stage is approved.

**MR9 is the baseline for `3.1.0-beta.0`.** The beta includes the accepted experimental Module Resolution Feature from MR9. The beta was subsequently published. MR10A integrates the feature as an opt-in on the existing entry points, with MR10B reserved for cost measurements.

The pre-MR5H documentation audit used existing evidence and ran no builds, tests, benchmarks or packaging. The active documents live in `docs/experimental/`. [AGENTS.md](../../AGENTS.md) governs document paths, validation and packaging while the protected project skill still contains legacy references.

The entries below record results at the time of each stage. Paths beginning with `../nmrc-module-resolution/` are relative to the repository root. See [RESEARCH-INDEX.md](RESEARCH-INDEX.md) for the independent MR2A–F PoCs and the offline MR3C.1/C.2 results, which did not establish live compiler/build/browser compatibility. [CURRENT-SPEC.md](CURRENT-SPEC.md) records the accepted contracts.

## Progress log (append after each stage)

- MR4A skeleton: accepted on 2026-12-09 at `c5a25e0`. The maintainer reported GREEN without local commands or counts. The temporary bootstrap and skeleton validation scripts were retired during MR4B review.
- MR4B implemented and validated against installed MDX 3.1.1 on Node 24.22.3.
- MR4C wired optional preloaded namespaces into the experimental RSC and CSR APIs.
- MR4D added four targeted lifecycle and cache regression tests.
- MR4E built, inspected and installed the exact local tarball in a disposable package verification directory.
- MR5A installed the existing tarball in a real Next.js consumer and verified six basic import scenarios.
- MR5B added five relative import and document base URL scenarios to the existing consumer.
- MR5C added explicit Turbopack image module examples and separate public image examples.
- MR5D added a recursive image discovery demo using Turbopack's eager glob support.
- MR5E reproduced a compiler compatibility issue with the real media plugin and verified public URL preservation.
- MR5E.1 extended the existing experimental resolver to lower supported late import declarations.
- MR5E.2 and MR5E.3 repacked the accepted compiler and verified real media rendering through the installed tarball.
- MR5F verified URL rewrites and combined plugin ordering against the same installed tarball.
- MR5G.1 verified bundler-compiled local MDX modules from remote MDX and recorded the subsequent research stages.
- MR5G.2 verified manual dependency preparation with the current NMRC evaluation results and shared compiler options.
- MR5G.3A exposed the complete experimental MDX module and removed the loader-free demo adapter.
- MR5G.3B added internal collection of static registry dependency keys.
- MR5G.3C verified loader-free MDX module preparation in the experimental RSC implementation.
- MR5G.4 verified direct Turbopack loader integration and documented the limits of plugin configuration.
- MR5G.5 compared the four verified approaches and proposed two RSC API shapes for maintainer review.
- MR5G.6 unified experimental RSC module inputs and validated the mixed registry in the installed consumer.
- MR5H replaced the demo's manual MDX entries with automatic Turbopack source discovery.
- MR6 verified that discovered child MDX can resolve plugin-generated imports against discovered media namespaces while preserving public URLs.
- MR6.1A separated experimental compiler passes and artifact handling while preserving the existing behavior and quality gates.
- MR6.1B separated safe cleanup from candidates that require MR7 measurements.
- MR6.1C completed the approved cleanup and strengthened the emitted CSR graph checks.
- MR7G.2A removed artifact metadata and made resolver initialization lazy. MR7G.2B limited final recma allocations and scans to the paths that consume them.

## MR4B compiler contract

- Compiler-local Unified plugins capture source ESTree after user rehype, observe MDX lowering before user recma, and rewrite surviving imports after user recma. Only proven generated static awaits are removed. Original destructuring, re-exports and layout shape are retained. A user recma plugin can replace the entire lowered import with a literal URL. Unproven imports, partial rewrites and mutated helper nodes produce compile errors.
- Static root-relative, document-relative and protocol-relative specifiers require a usable `mdxOptions.baseUrl` and emit one canonical URL key. Bare packages, package subpaths, aliases and absolute URL strings keep their exact keys. The test suite compares these keys against the actual helper emitted by MDX 3.1.1. Markdown image and HTML URL references keep their ordinary URL behavior.
- The compiler emits one collision-checked lexical `const` initialized from `arguments[0].moduleResolution`. The adapter receives `resolveStatic(key)` for static keys and `resolveDynamic(value, effectiveBaseUrl)` for dynamic imports. The effective base is the compiler's configured URL string or the incoming runtime base from MDX's binding. Dynamic normalization, coercion and rejection belong to MR4C at invocation. Authored awaits and the upstream `import.meta.url` guard are retained when used.
- The final line `/* nmrc:experimental:modules:v1 binding=<identifier> */` identified a transformed artifact without shifting existing generated lines or changing serialization fields. The compiler allocated the name from the final AST alone. MR4C added artifact and scope checks before function construction, including scope populated from VFile data or changed after serialization.

## MR4B validation

- `node_modules/.bin/vitest --pool=forks run tests/test.experimental-module-compiler.spec.ts --reporter=dot` passed 33 tests.
- `npm run build` passed with 100% type coverage (3492/3492). `npx --no-install tsc --noEmit` passed.
- `npm test` passed 318 tests in 26 files (40 ESM, 278 other), including seven permanent experimental isolation tests. The local npm configuration disables pre/post lifecycle scripts, and the build was run separately.
- The permanent suite covered published export targets, API independence, imports-free rendering parity, cache independence, bidirectional emitted import isolation and compiler/Node dependency exclusion from experimental CSR. During the review, a read-only Git comparison against v3.0.0 replaced the retired worktree path allowlist and showed that stable tracked source, existing tests and workflows matched. Package and lockfile matched MR4A HEAD.
- `npm run lint` passed in a clean copy containing repository files and the new tests. In the active worktree, the same command reported 77 errors in the regenerated `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`. The directory has no tracked files or project script references. It reappeared after deletion and its sender points to the Microsoft GitHub Copilot App Modernization MCP server package. The regenerated tooling files were left in place. The only lint configuration change applies the existing hydration exception to experimental `hydrateLazy.tsx`.
- On 2026-12-10, after the first disable attempt, the directory still reappeared during lint. The build, TypeScript check and all 318 tests passed again.
- After the maintainer uninstalled the extension, the local directory was removed again. `npm run lint` passed in the active worktree with exit code 0. A separate follow-up confirmed `.github/modernize/` was still absent and stable isolation checks passed.

Suggested commit `feat(experimental): lower MDX imports to registry lookups`.

## MR4C runtime contract

- MR4C introduced namespace-only `options.modules` in experimental RSC and `modules` on the experimental CSR synchronous and lazy entry points, with `Modules` and `ModuleNamespace` types. The object type accepted namespace imports and interface-typed exports without an index signature. Runtime lookup rejected primitive values, functions, arrays and Promises recognized in its realm without reading `then`. The serializer kept its existing result shape. MR5G.6 widened only the RSC input.
- The runtime reads the MR4B artifact trailer and checks the corresponding resolver declaration and scope names before function construction. Each marked execution receives its own adapter. Static resolution checks the exact own registry key and returns the original namespace. Dynamic resolution coerces and resolves keys at invocation and uses normal Promise assimilation. The runtime preserves authored awaits and the existing sync, async and deferred execution paths.
- The RSC and CSR examples used actual `import * as` namespace objects. The adapter preserved bundler exports without default wrapping, asset-specific processing or namespace normalization. Consumer bundler evidence was added in MR5.

## MR4C validation

- Compiler and runtime Vitest suites passed 46 tests, including 13 new runtime tests. The permanent isolation suite passed 7 tests separately.
- `npm run build` passed with 100% type coverage (3669/3669). `npx --no-install tsc --noEmit` and `npm run lint` passed.
- `npm test` passed 331 tests in 27 files (40 ESM and 291 other). The build was run separately because the local npm configuration disables pre/post lifecycle scripts.
- The emitted stable and experimental graphs remained isolated. Experimental CSR does not reach the compiler or Node builtins. Stable source, original tests and workflows matched v3.0.0. Package and lockfile matched MR4B HEAD.

Suggested commit `feat(experimental): resolve MDX imports from preloaded modules`.

## MR4D validation

- The new lifecycle suite verifies overlapping RSC requests with distinct namespaces, constructor reuse and cache opt-out, sync recovery after a registry getter throws, eager rerender state and registry replacement, and lazy registry replacement before idle with post-idle error recovery. Stable registry references do not trigger another lookup on rerender.
- The MR4C runtime tests and permanent isolation suite already covered namespace identity and callable `then` exports, exact own keys, artifact errors, sync CSR registry isolation and emitted import boundaries. The cache and idle scheduler implementations matched their stable counterparts byte for byte, whose existing tests covered eviction and scheduling.
- The experimental lifecycle, runtime and isolation suites passed 24 tests. `npm test` passed 335 tests in 28 files (40 ESM and 295 other).
- `npm run build` passed with 100% type coverage (3669/3669). `npx --no-install tsc --noEmit` and `npm run lint` passed. Read-only Git checks confirmed no production source, stable tests, workflows or package metadata changed in MR4D.
- This stage recorded package-level tests. See the MR5 entries for the later consumer checks and their specific scope.

Suggested commit `test(experimental): cover module registry lifecycle and cache isolation`.

## MR4E local distribution evidence

- Artifact `../nmrc-module-resolution/artifacts/next-mdx-remote-client-3.1.0-beta.0.tgz` (78,823 bytes, 203 files). The package version remains `3.1.0-beta.0`.
- SHA-256 `ec0ac2c7fc2b4c2fa6e3e79d8f9231686488b978b8fd7653e00c8643262350fe`.
- npm integrity `sha512-45oUCd2CgALp0KPh/62nzhW58Nrs8ZbRF7uKyH9WpxmVB7m+hUD9YpWVqK/uJIHLfsnuo/t701cSjOUNCWKQGQ==`. The recomputed digest matched both npm pack reports and the installation lockfile.
- `npm pack --dry-run --json` and the actual pack produced the same inventory. The tar entries contain only `package.json`, `LICENSE`, `README.md` and emitted JavaScript, declarations and their maps under `dist/`. Every archived file matched the build or package metadata on disk. The inventory excludes development scripts, tests, agent instructions, skills and research archives.
- Verified all five stable export keys and three experimental export keys, including their JavaScript and declaration targets. The packaged stable export mappings, `main` and `types` match v3.0.0. All eight specifiers imported successfully in Node and resolved to their declared `.d.ts` paths in TypeScript.
- Installed the exact tarball with npm in a disposable verification directory. The install lockfile recorded the tarball path, version and matching integrity, and all installed files matched the archive byte for byte. The installed experimental CSR and RSC entry points preserved the same preloaded ESM namespace reference in smoke tests.
- `npm run build` passed with 100% type coverage (3669/3669). `npx --no-install tsc --noEmit`, `npm run lint` and `npm test` passed (335 tests). Git verified that the source, package metadata and workflows matched MR4D HEAD. The maintainer accepted this distribution check, and the consumer was created in MR5A. MR4E required no project commit.

## MR5A basic RSC consumer

- The Next.js App Router app lives at `../nmrc-module-resolution/apps/next`. It uses the existing `file:../../artifacts/next-mdx-remote-client-3.1.0-beta.0.tgz`, Next.js 16.5.1 with Turbopack, React and React DOM 19.3.1, date-fns 4.4.0 and TypeScript 6.0.3.
- The demo runs the experimental RSC `evaluate` API on each request and exposes the MDX source and registry keys alongside the result. Chrome verified all six cases in development and production. The results were the imports-free paragraph, `2026-01-15` from the bare package, `Ocak` from the locale subpath, `49` from a relative TypeScript utility, `Release: beta` from the application alias and `Squared quantity: 36` from components, scope and modules together.
- Consumer TypeScript and `npm run build` passed. Headless Chrome passed 6/6 with `npm run dev` and 6/6 with the built app served by `npm run start`. The production route is server-rendered on demand. The validation servers were stopped after the checks.
- The consumer uses local namespace imports and existing module keys. No package rebuild, source changes, `@next/mdx`, image imports, discovery or CSR work was needed. Continue only after maintainer review.

## MR5B relative imports and baseUrl

- The existing Next.js demo preserves the six MR5A cases and shows the module URL reference, each case's MDX source, document base URL and registry key. The document bases and one shared namespace key derive from the page's `import.meta.url`. Documents at different depths use `./math.ts` and `../../math.ts` to reach the same entry. The explicit root-relative specifier uses the canonical URL's pathname.
- The missing-base case supplies that same registry and displays an expected compilation error only when the diagnostic identifies the missing `mdxOptions.baseUrl` for `./math.ts`.
- `npm run build` passed. Chrome checked only the five new cases in development and production. The successful outputs were `64`, `81`, `100` and `121`, followed by the expected diagnostic. The existing development server was kept running.
- The consumer excludes generated Next.js directories from automatic TypeScript file discovery. Next's `next-env.d.ts` imports the declarations for the current mode, avoiding duplicate `LayoutProps` declarations when both generated directories exist. NMRC source and dependencies were unchanged.
- Turbopack statically traced the string alias of `import.meta.url` in the two-argument URL constructor and tried to resolve the synthetic MDX document path as an asset. Passing a URL object constructed from `import.meta.url` keeps the document URL derivation at runtime. The production build passed, and Chrome verified the same `file:` reference to `app/page.tsx` and canonical `app/demos/math.ts` key in both modes. All five MR5B scenarios passed again with the derived URLs.

## MR5C real Turbopack image imports

- The existing demo adds four cards. A real PNG outside `public/` is imported into the application as a namespace. The experimental RSC evaluator resolves that namespace through a demo key, an application alias and a relative specifier with an `import.meta.url` based document URL. MDX passes the bundler-generated default export directly to `next/image` via `components`. The namespace case also uses the generated blur placeholder.
- The separate PNG in `public/` is used by ordinary Markdown image syntax and a JSX `img` in one card without a registry. The two PNGs are distinct fixtures in their final locations. The app uses Next.js built-in image handling.
- `npm run build` passed with Turbopack and TypeScript. Headless Chrome verified the four new cards in both development and production. All five rendered image URLs returned HTTP 200 with image content in each mode. The three imports rendered the same hashed static asset through Next.js Image with intrinsic dimensions of 320 × 192. Both public references served `/public-landscape.png` directly.
- The installed NMRC tarball and prior demo scenarios were retained. No NMRC source or dependency changes were needed. MR5D added automatic asset discovery.

## MR5D automatic asset discovery

- On Next.js 16.5.1, the consumer used `import.meta.glob("./assets/discovered/**/*.png", { eager: true })`. The initial demo used an `import.meta.url`-derived base for both the registry keys and MDX. MR5E separated the discovery module base from the document's `baseUrl`. The map kept the original namespaces and passed their generated default metadata to `next/image`. The gallery rendered relative MDX imports for the discovered files.
- Headless Chrome on the running dev server rendered `alpine/cover.png` (240 × 144) and `coast/nested/cover.png` (208 × 128) with distinct canonical keys and bundled image URLs. Adding `forest/deeper/new.png` (224 × 136) made it appear on the same server without changing application code, the glob or registry configuration.
- `npm run build` passed with Turbopack and TypeScript. Chrome and the rendered image requests verified all three images in the production build. The eager glob is scoped to PNG files in the demo directory. Development discovered the file while running, and production picked it up in the next build.
- Prior demos, package dependencies and NMRC sources were left unchanged. The targeted checks exercised the new discovery card only.

## MR5E media plugin compatibility

- The consumer normalizes glob keys against the module that calls `import.meta.glob()`. It supplies the URL of the individual MDX document separately as `mdxOptions.baseUrl`. The plugin demo uses `app/content/media.mdx` as its document base and the existing discovery registry for the relative cases.
- Added `recma-mdx-import-media@1.2.7` to the consumer. A direct MDX compiler check confirmed that both relative Markdown and JSX media references generate a top-level default `ImportDeclaration` after MDX's function-body lowering. The installed NMRC compiler reports `a recma plugin introduced a raw module declaration` before registry lookup, so preservation of bundler image metadata through the plugin is blocked.
- The production build passed. Chrome reproduced both expected compile errors in development and production. With the plugin enabled, public Markdown and JSX image URLs stayed at `/public-landscape.png`, required no registry entry and returned HTTP 200 in both modes. Only the three new cards were exercised.
- The original proposal was to validate late, top-level default imports and lower them through the existing synchronous registry lookup. A native `img` expects a URL string, and a direct `components.img = Image` substitution failed TypeScript. MR5E.1 implemented generic late import lowering and MR5E.2/E.3 verified rendering through an application adapter.
- MR5E itself made no NMRC implementation or tarball changes.

## MR5E.1 generic late imports

- The recma order remains observer, user plugins, resolver. The existing resolver accepts top-level default, named, namespace, mixed and side-effect imports inserted before the function-body return. It canonicalizes string specifiers with the existing base URL rules and uses one synchronous registry lookup per declaration. It preserves execution order and the directive prologue, and creates the resolver binding and artifact marker when a late import is the only import. Existing lowered-import provenance checks still apply.
- Late imports with attributes or unsupported placement and late raw exports produce compiler errors. The change does not depend on the media plugin.
- The compiler suite passed 38 tests. `npm run build` passed with 100% type coverage (3889/3889). TypeScript and ESLint passed. `npm test` passed 340 tests with npm lifecycle hooks disabled to avoid packing.
- A direct check of the built compiler with the consumer's installed `recma-mdx-import-media@1.2.7` lowered relative Markdown and JSX imports and preserved the public URL. MR5E.1 left image rendering and consumer installation to MR5E.2/E.3.

Suggested commit `fix(experimental): resolve late recma imports through the registry`.

## MR5E.2 and MR5E.3 media rendering

- Packed the accepted build as `../nmrc-module-resolution/artifacts/next-mdx-remote-client-3.1.0-beta.0-mr5e.1.tgz` and installed that file in the Next.js consumer. The package version remains `3.1.0-beta.0`.
- The consumer keeps `recma-mdx-import-media@1.2.7` first and uses `recma-mdx-html-override@1.1.7` for `img` so the same typed component receives both Markdown and JSX images. The component passes the original `StaticImageData` to `next/image` and renders native URL strings as `img`. Relative cases use the existing discovery registry. Public cases need no registry.
- The consumer production build passed. Chrome verified only the three media plugin cards in development and production. The Markdown image rendered at its intrinsic 240 × 144 and the JSX image at 208 × 128. Their distinct hashed image sources returned HTTP 200. Both public image elements kept `/public-landscape.png`, which also returned HTTP 200.
- The stage changed consumer code and dependencies only. Previously accepted NMRC regression and integrity checks were not repeated.

## MR5F change-imports compatibility

- Added `recma-mdx-change-imports@1.2.8` to the Next.js consumer. With `pathname: "/"`, the plugin replaces the authored relative default import with the string `/public-landscape.png`. In the mixed document, that replacement coexists with `resolveStatic("date-fns")` and the artifact marker.
- The combined demo runs `recma-mdx-import-media` before `recma-mdx-change-imports`. The first emits a late image import for the relative Markdown and JSX references. The second replaces it with the same public URL, leaving no media import for registry resolution.
- `npm run build` passed. Chrome verified the three new cards in development and production. The mixed example rendered `2026-01-15`, and the native image URLs in all three cases resolved to `/public-landscape.png` with HTTP 200. No compatibility issue was observed for the tested forms.
- NMRC source and the installed tarball were unchanged. No repack or NMRC regression run was needed.

## MR5G.1 MDX-to-MDX imports

- The existing consumer uses `@next/mdx@16.5.1` with its MDX 3.1.1 peer dependencies for ordinary static namespace imports of four local `.mdx` files. Next.js compiles the imported modules, while the installed experimental NMRC `evaluate` continues to compile the remote document. The app uses one `@next/mdx` configuration for local files and keeps the default page extensions. The production build has no MDX routes.
- The four new cards verify a default component with explicit named exports (`category` and `formatEdition`), a relative import from a document-specific `baseUrl`, a nested local MDX import, a default MDX layout wrapping remote content, and imported component props and provider precedence. Explicit ESM exports are used as authored. No frontmatter or implicit metadata export is involved.
- The local MDX provider comes from the consumer's `mdx-components.tsx`. An imported component uses that provider by default and uses the explicitly supplied `components` prop when present. The remote document's separate `components` mapping applies to its own content.
- `npm run build`, including TypeScript, passed. Chrome verified the four new cards in development and production. Consumer TypeScript explicitly included the ambient `mdx` declarations for the static imports. The existing tarball and NMRC sources were retained.

## MR5G.2 loader-free MDX-to-MDX imports

- The consumer evaluates the child source first and places its exact `mod` object in the parent and remote document registries. The parent consumes explicit named exports and a named child component. The remote document also imports a named layout authored in the child.
- The child, parent and remote source share one `mdxOptions` configuration, with a separate canonical `baseUrl` for each document. The shared HTML override plugin applies to both the remote and the imported default content. Browser output confirmed that the remote and imported content each receive their intended component mapping.
- At MR5G.2, `mod` contained named exports. The consumer used `cloneElement` to expose a default for the parent namespace and forward props and components, then prepared and registered dependencies manually. MR5G.3A removed that adapter. Frontmatter stayed separate unless explicitly exported by the document.
- The consumer build passed, including TypeScript. Chrome verified the three new cards in development and production using the installed API. The earlier `@next/mdx` demos were retained, and this stage made no source, dependency or package changes. It did not exercise CSR.

## MR5G.3A experimental MDX module object

- Successful experimental RSC evaluation and eager or ready lazy hydration retain the compiled module, including its original `default` component. The component is the same reference used to construct the existing `content` element. Error and pending lazy results keep an empty `mod`. The success, error and pending types reflect the availability of the default.
- Targeted tests verified component reference identity, reuse through the registry with caller props and component overrides, retained layout behavior, and lazy readiness. The runtime suite passed 15 tests. `npm run build` passed with 100% type coverage (3917/3917). TypeScript, ESLint and all 342 tests passed.
- Packed and installed `../nmrc-module-resolution/artifacts/next-mdx-remote-client-3.1.0-beta.0-mr5g.3a.tgz`. The loader-free consumer uses `parent.mod` directly as the registry namespace. The consumer build passed, and Chrome verified three affected cards in both development and production. The package version remains `3.1.0-beta.0`.
- Stable API, implementation and package metadata stayed unchanged. Dependency collection and automatic preparation followed in MR5G.3B and MR5G.3C.

Suggested commit `feat(experimental): expose the compiled MDX default in module results`.

## MR5G.3B compiler dependency collection

- The existing final recma transform collects canonical keys where it emits static registry lookups. The internal `compile()` result returns the keys in first-use order, deduplicated per compilation. It includes supported authored import and re-export forms and surviving late imports. Dynamic imports and declarations removed or replaced by recma plugins do not contribute keys. Collection uses the existing traversal and URL resolution for all specifiers.
- Compiled code, VFile data and the public serialization result retained their previous formats. Stable implementation and package metadata stayed unchanged. MR5G.3C and MR5G.6 used the collected keys for source matching and preparation.
- The compiler suite passed 39 tests. Build passed with 100% type coverage (3935/3935). TypeScript and ESLint passed. The full suite passed 343 tests with npm lifecycle hooks disabled to avoid packing.

Suggested commit `feat(experimental): collect static registry dependency keys`.

## MR5G.3C internal automatic MDX module preparation

- The internal prototype accepted a root document URL and a separate canonical source map. It reused the compiler and runtime, prepared each reachable static dependency once per call, preserved shared namespace and default component identity, and reported cycles with their URL chains. In that two-map prototype, preloaded entries took precedence over sources with the same key. MR5G.6 replaced the separate inputs with one registry.
- The prototype verified shared `mdxOptions`, per-document URLs, frontmatter and scope, and authored props and component overrides through MDX layouts. Dynamic-only source preparation and CSR integration were outside the experiment. The public API and serialization contract stayed unchanged in this stage.
- Build passed with 100% type coverage (4081/4081). TypeScript and ESLint passed. All 347 tests passed, including four targeted preparation tests, with npm lifecycle hooks disabled to skip packing.

Suggested commit `feat(experimental): prepare reachable MDX modules for RSC`.

## MR5G.4 direct `@mdx-js/loader` integration

- The existing consumer uses Next.js 16.5.1 (the stable npm release at validation) and `@mdx-js/loader` 3.1.1. Its `*.mdx` Turbopack rule emits `*.js` for `content/loader/` only. `@next/mdx` remains scoped to the previous `app/content/` demos. The new fixtures match only the direct loader rule. Next.js still exposes the existing demo page and no MDX routes.
- The remote NMRC card consumes the imported parent namespace and an explicit named export from its nested child. The parent's relative imports pick up the child and a separate MDX layout. The rendered card shows props forwarded through both components and demonstrates `components` overriding Markdown emphasis in the child.
- The loader rule and NMRC share the serializable `{ format: "mdx" }` option from `lib/mdx-options.mjs`. The loader emits an ESM program, while NMRC compiles a function body and applies its runtime settings separately. The existing recma HTML override remains on the NMRC side of the demo.
- All three plugin hooks accept function plugins in the loader itself. Turbopack rejects those functions in loader options, and the bare loader rejects package-name strings and tuples in all three hooks. The installed `@next/mdx` loader adapter resolves these names before forwarding options. Direct configuration is enough for basic MDX modules, but it cannot share an NMRC plugin pipeline under Turbopack without an adapter that resolves names.
- The targeted card rendered in headless Chrome on `npm run dev` and `npm run start`. `npm run build` passed with TypeScript. The earlier `@next/mdx` provider still rendered in both environments. The consumer used its existing NMRC tarball and dependencies. No NMRC sources were modified, no package was rebuilt, and NMRC regressions were not rerun.

Suggested consumer commit `feat(consumer): add direct Turbopack MDX loader demo`.

## MR5G.5 architecture and developer experience review

- `@next/mdx` fits local MDX authored as ESM and provides Next.js provider wiring and a plugin-name adapter. The direct loader also produces local ESM, but Turbopack rejects function-valued options and the bare loader cannot resolve plugin names. Both perform the local MDX work in the bundler. Manual `evaluate().mod` composition shares NMRC compiler options and works with source strings, with dependency ordering and registration left to the caller.
- The review considered `options.mdxSources` and a separate `evaluateWithMdxModules(props, mdxSources)` export. Both would have used the existing root `mdxOptions.baseUrl` and returned the existing evaluation result. The maintainer instead selected the unified `modules` option implemented in MR5G.6.
- This review performed no implementation or new validation. The deferred research items are listed in ROADMAP.

## MR5G.6 unified RSC modules and automatic MDX preparation

- Experimental `evaluate` and `MDXRemote` accept namespace objects and raw MDX strings through the existing `modules` option. The RSC `Modules` type describes both. CSR and runtime registry types remain namespace-only, and serialization is unchanged.
- The MR5G.3C dependency walk prepares reachable static MDX sources once per call. A reached source key must be canonical, and the root base is required when automatic preparation begins. Child documents use their own keys as `baseUrl` and share root compiler options. The caller's registry and preloaded namespace identities are preserved. Dynamic-only source entries are not prepared. Binding and scope conflicts are checked before preparation can read imports.
- `npm run build` passed with 100% type coverage (4172/4172). TypeScript and ESLint passed. The ESM suite passed 40 tests and the remaining suite passed 311 tests, including eight targeted preparation cases. Lifecycle hooks were disabled to avoid implicit packing during tests.
- Packed `../nmrc-module-resolution/artifacts/next-mdx-remote-client-3.1.0-beta.0-mr5g.6.tgz` and installed it in the existing consumer. The production build passed with TypeScript. Chrome verified the new card in development and production, including `date-fns`, nested raw MDX and its named exports, a shared recma rule, and a real image namespace passed to Next Image with its dimensions intact.

Suggested commit `feat(experimental): accept raw MDX in the RSC modules registry`.

## MR5H automatic MDX source discovery

- The Next.js 16.5.1 consumer uses a recursive eager `import.meta.glob` with `query: "?raw"` and `import: "default"`. A scoped Turbopack rule supplies `type: "text"`. The page maps each discovered path to a canonical URL using the glob caller's `import.meta.url`. Each guide uses its own URL as `baseUrl`, shares compiler options and supplies the existing `date-fns` and image namespaces in the same registry.
- Chrome verified nested relative imports, distinct canonical keys and rendered exports for `north/details.mdx` and `south/details.mdx`, the shared recma override, and the package and image namespaces. On the running development server, adding only `guides/field-note.mdx` produced a new card that imported `south/details.mdx`. The production Turbopack build passed with TypeScript, and Chrome verified both discovered guide cards under `next start`.
- The eager glob includes all matched source texts in the server bundle. NMRC prepares only the static sources reached from each guide. Production additions require a rebuild. Node.js filesystem discovery could read documents at runtime, but it would require the source directory to be present at deployment and was unnecessary for this consumer. The existing MR5G.6 tarball and dependencies were reused. No NMRC source changes, repack or NMRC regression run were needed.

Suggested documentation commit `docs(experimental): record automatic MDX discovery validation`.

## MR6 discovered MDX and media composability

- Reused MR5D asset discovery and metadata, MR5E media rendering and public URLs, MR5F import rewrites, and MR5G.6/MR5H raw MDX preparation and discovery evidence. The remaining gap was the interaction between both discovery registries and media plugins inside an automatically prepared child MDX document.
- One consumer card merges the existing registries and shares `mdxOptions` across a discovered root and its deeper child. `recma-mdx-change-imports` rewrites the authored public media import first. `recma-mdx-import-media` then emits the relative Markdown and JSX media imports that resolve against the child's own `baseUrl`. The existing `MediaImage` adapter passes the original image metadata to Next Image and leaves URL strings on native images.
- Chrome verified only the new card in development and production. The two registry images had distinct optimized sources and dimensions of 240 × 144 and 208 × 128. The child's re-exported namespace was the same object as the corresponding eager glob namespace. The rewritten public import and ordinary public Markdown and JSX all rendered `/public-landscape.png`. The two media plugins apply to their supported media syntax and import forms. Their ordering is configured in the consumer.
- The consumer Turbopack production build passed with TypeScript. This stage used the existing MR5G.6 tarball and dependencies. No NMRC implementation change, repack or NMRC regression run was needed.

Suggested documentation commit `docs(experimental): record discovered MDX and media composability`.

## MR6.1A experimental compiler architecture and code quality

- `composeCompileOptions` now builds all three plugin lists. The compiler-only `plugins/` directory contains `rehypeModuleProvenance`, `recmaModuleProvenance`, `recmaModuleResolution` and shared AST helpers. The phases share a typed object allocated for each compilation outside VFile data. `module-artifact.ts` groups trailer writing and binding parsing without bringing AST or Node.js code into CSR. Public types, generated behavior and the serialization format are unchanged.
- The existing compiler, runtime and MDX preparation suites passed 62 targeted tests. `npm run build` passed with 100% type coverage (4224/4224). `tsc --noEmit` and `npm run lint` passed. All 351 tests passed, including emitted stable/experimental and CSR graph isolation. npm lifecycle hooks were disabled during tests to avoid implicit packing. No tests or stable source were modified. No tarball, consumer demo or benchmark was run.

### Optimization audit for MR6.1B and MR7

- The compiler still walks the tree once in each of the three internal passes on the ordinary path, including imports-free documents. For transformed imports it also verifies the final tree, and a generated base URL pair can require a walk of the remaining body. The two top-level await scans are separate from the full-tree visits. Measure the imports-free overhead and consider reducing traversal or allocation work only where late plugin additions and provenance checks remain observable.
- RSC with static preparation reads the artifact binding before any registry getter and again during function construction. Consider reusing parsed artifact metadata for the same source while checking the current scope at both boundaries. Scope can change while preparation awaits another document.
- Preparation shares an invocation-local target and creates a Proxy and a prefetched-entry Map per document. Map entries are deleted as execution consumes them. Measure allocation and retained heap for nested graphs and exported functions that use dynamic resolution. Evaluate lazy allocation for empty lookups while preserving getter behavior, namespace identity and dynamic lookup semantics.

Suggested commit `refactor(experimental): separate compiler plugin and artifact responsibilities`.

## MR6.1C safe experimental cleanup

- The experimental CSR graph test now rejects emitted `lib/plugins/` paths and compiler-only packages and their subpaths. It retains the existing compiler file and Node builtin checks.
- Removed the unused internal `PrepareProps` type and the unreferenced experimental `getFrontmatter` copy, which had no package export. Removed the redundant RSC frontmatter assertion, used `Object.hasOwn` for explicit VFile field mappings, and corrected the CSR `scope` documentation. Public exports, serialized artifacts, runtime behavior and stable sources were preserved.
- `npm run build` passed with 100% type coverage (4188/4188). `tsc --noEmit` and `npm run lint` passed. One full `npm test` run passed all 351 tests, including the seven isolation tests. npm lifecycle hooks were disabled to avoid implicit packing. No consumer validation or benchmarks ran.
- The [MR7 benchmark plan](ROADMAP.md#benchmark-plan-mr7-formerly-b03) records the measurement candidates from MR6.1B. The cleanup made no performance changes.

Suggested commit `refactor(experimental): tighten CSR isolation and remove unused code`.

## MR7G.2 targeted simplification and compiler optimization

- **A:** Removed trailer generation, parsing and compiler-to-runtime binding metadata. Generated code initializes the resolver on first access to the execution-local getter. The runtime checks the reserved `runMdxOptions` scope key before static preparation and at function construction. The existing serialization result and ordered static dependencies are unchanged. Use matching compiler and runtime versions for experimental `compiledSource`.
- **B:** Without a lowering proof, the final pass skips the top-level await scan and its slot map, along with the seen-import and seen-await sets. With neither proof nor an eligible late import, it skips the binding-name set and identifier collection. The late-import set is allocated on first eligible declaration. The post-user recma traversal and the post-transformation checks remain in place.
- A passed 68 focused tests and B passed 39 focused compiler tests. Six representative compiled outputs and dependency lists matched the prior build after removing only the A trailer. B matched A byte for byte on those fixtures. The final build, `tsc --noEmit` and ESLint passed. Type coverage was 100% (4114/4114). All 353 Vitest tests passed, including seven CSR and stable isolation tests. npm test lifecycle hooks were disabled to avoid an implicit pack.
- Preserved the A-only tarball at `../nmrc-module-resolution/artifacts/next-mdx-remote-client-3.1.0-beta.0-mr7g.2a.tgz`. The MR6.1C tarball and existing benchmark runs were left intact. The current harness imports the removed `module-artifact` module and includes `artifact.read`. MR7G.3 should adapt the candidate loader, omit that retired case from the matched comparison and start with the imports-free E1 compile and serialize workload plus static, dynamic and late-import controls. No performance measurements were run in MR7G.2.

Suggested commit `refactor(experimental): lazily initialize module resolution and skip unused proof work`.

## MR8 public documentation and finalization

- Added an experimental opt-in section to the README and a [public guide](../module-resolution.md) covering the registry, URL keys, media, nested MDX, partials discovery and CSR. Kept the stable README examples and API reference intact.
- Reused the accepted React 19 matched comparisons and React 18 behavior verification. The public summary uses the final stage in the local standard-profile reports under `../nmrc-module-resolution/benchmarks/results/` (`2026-12-11T11-42-04-765Z-10542-mr7g/report.json` for compilation and serialization and `2026-12-11T12-15-33-638Z-12365-mr7g/report.json` for the Vite bundle).
- Reviewed the examples against the final export map, implementation and validated consumer. No new production checks, benchmark runs or packaging were needed for this documentation change.

Suggested commit `docs(experimental): document module resolution for the beta`.

### MR8 guide and developer experience refinement

- Reworked the public guide from its first package import through manual registries, three URL identity approaches, automatic MDX and image discovery, and a dynamic Next.js article page. Kept the README introduction unchanged.
- Used the accepted MR7G.2B tarball in an isolated consumer check with Next.js 16.5.1 and Turbopack. Development and production Chrome checks passed for both articles, direct `MDXRemote` and `evaluate` rendering, logical string bases, filesystem and module-relative URLs, manual and automatic raw MDX and image registries, the query-only text rule, and the CSR logical URL example. A new partial and nested JPEG were picked up without registry edits. Invalid and missing slugs returned 404. A targeted evaluation confirmed the two nested imports shared the same prepared dependency value. The consumer production build and strict TypeScript check passed.
- The public performance summary reports the 487-byte average gzip increase across the four final CSR application fixtures. It separates the earlier registry and preparation measurements from the final React 19 comparisons and React 18 behavior verification. No NMRC production validation, benchmark, packaging, or publication was repeated.
- Prettier, `git diff --check`, local links and heading anchors passed. Checked JS/TS snippet syntax and compiled the MDX examples with the experimental serializer. The complete page in the guide matches the browser-verified source.

Suggested commit `docs(experimental): turn module resolution guide into a Next.js tutorial`.

## MR9 Next.js Webpack compatibility

- The separate consumer verified Next.js 16.5.1 and its bundled Webpack 5.98.0 in development and production. Manual registries, automatic module/MDX/image discovery, combined RSC articles, and CSR in both routers passed with the verified Webpack configuration.
- Native glob was unsupported. The stock precompiled RSC development fixture failed with and without NMRC, and a scoped `react-server` resolution condition resolved the failure. See the [compatibility matrix and reproduction](contracts-and-reports/WEBPACK-COMPATIBILITY.md).
- The public Webpack guide now covers context discovery, TypeScript declarations, and a complete configuration for the three MDX modes. It reuses MR9 development and production evidence.
- Prettier, local documentation links, and `git diff --check` passed. Both public configuration examples match the consumer rules for the features they document.

### Development stream error review

- The local consumer's `.logs/dev-both.log:109` records `Error: The destination stream errored while writing data.` with digest `2612562235` and `at ignore-listed frames`. This was the combined Webpack development run after discovery of a new partial and JPEG. The message appeared between two `GET /csr-app/article-1` entries that both returned 200, after the first Pages Router CSR response. The log has no request identifier tying the error to either response. The browser assertions passed.
- Next.js's vendored React DOM and React Server DOM development renderers use the same message in their destination stream `error` handlers. Both handlers abort with a new generic error and omit the original stream error. The saved log has no underlying error or useful stack that identifies the trigger, the affected request, or the renderer.
- The targeted `dev csr-only` rerun and the production run did not reproduce the error. Its cause remains undetermined.

## Release preparation for 3.1.0-beta.0

- The [beta workflow](../../.github/workflows/publish.yml) validates the published prerelease, version, tag and checked-out commit before installing and building on Node.js 22. It keeps the repository's `NPM_TOKEN` authentication and publishes with provenance, public access and an explicit `beta` tag. The npm manifest also defaults to the `beta` tag.
- Before publication, the registry snapshot reported `latest` at `3.0.0` and `beta` at `3.0.0-beta.8`. The version `3.1.0-beta.0` was absent. No dist-tags were changed.
- The [beta tutorial](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.0/docs/experimental-module-resolution.md) and its [Webpack supplement](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.0/docs/experimental-module-resolution-webpack.md) documented the published beta installation command and experimental entry points.
- On Node.js 22.23.5, build, TypeScript and ESLint passed with 100% type coverage (4114/4114). All 353 tests passed, including seven experimental isolation tests, after directing SWC's native cache into the worktree.
- The workflow guard passed one valid release and rejected ten invalid configurations in local checks. The dry run and local tarball matched at 207 entries. All eight package exports and their declaration files were present. The tarball contained only files under the existing whitelist and npm's required manifest.

## MR10A integrated opt-in module resolution

- The existing RSC and serialization APIs load the MRF compiler only on opt-in. Synchronous CSR keeps a small resolver dependency and installs a lazy getter only when supplied with a registry. The compiled output and runtime use no new marker or metadata. The published experimental reference implementation and its entry points are unchanged.
- The stable tests explicitly expect named exports only in `mod`. Standard execution keeps that shape. Successful opted-in evaluation and hydration also expose the compiled component as `mod.default`.
- A Git comparison against `v3.0.0` found no changes to its 34 tracked test, fixture and helper files. The original serializer matched two representative baseline fixtures byte for byte. Native static and dynamic import tests passed on the standard path.
- On Node.js 24.22.3, `npm run build`, `tsc --noEmit`, `npm run lint`, public guide formatting, local links and `git diff --check` passed. Type coverage is 100% (6106/6106).
- `npm run test-coverage` passed 439 tests in 36 files, including 278 stable cases, 75 accepted experimental cases, and 86 new MRF cases. The three new and seven experimental isolation tests passed. V8 reports 99.69% lines and statements, 99.11% branches, and 98.95% functions under the existing configuration. The requested 100% test coverage remains open. The report includes a type-only experimental bridge and remaining defensive compiler paths.
- MR10B was reserved for module loading, dependency and chunk sizes, tree shaking, compilation and execution across the four baselines.

## MR10A.1 implementation consolidation

- The integrated implementation is canonical. The 27 files under `src/experimental/` and the three beta subpath exports were removed. The five export mappings match `v3.0.0`. The published beta remains the historical MR10B reference.
- The 39 beta compiler cases and eight raw-MDX preparation cases already had integrated equivalents. The consolidated suite keeps the distinct namespace, URL, dynamic coercion, authored await, SSR hydration, error and lifecycle assertions through the opt-in APIs. Imports-free parity and package and CSR graph checks now exercise the integrated implementation. Independent beta API and cache identity checks applied to the retired duplicate tree.
- All 34 tracked v3.0.0 test-related files match Git. On Node.js 24.22.3, `npm run build`, `tsc --noEmit` and `npm run lint` passed. Type coverage was 100% (3269/3269). `npm run test-coverage` passed 372 tests in 33 files (278 stable and 94 MRF, including four isolation checks).
- V8 reports 99.83% lines and statements, 99.43% branches, and 100% functions. The final recma transformation has three uncovered paths: a missing runtime base binding, a native import surviving transformation, and insertion when no non-directive statement exists. Coverage rules were retained. MR10A.2 owns any remaining coverage work.
- The clean build and `npm pack --dry-run --json` contained no experimental JavaScript or declarations. The dry run listed 139 files and included every public target and declaration. The [main tutorial](../module-resolution.md) and [Webpack supplement](../module-resolution-webpack.md) passed formatting and link checks. `git diff --check` passed.

## MR10A.2 compiler coverage closure

- Added two compiler regressions for a missing runtime base URL binding and a native import restored during transformation. The resolver now counts leading directive statements before inserting its binding, preserving the insertion point for directive-only and ordinary bodies.
- The two focused directive and late-import ordering checks passed. `npm run test-coverage` passed all 374 tests in 33 files and measured 100% lines, statements, branches and functions under the existing V8 configuration.
- Build, TypeScript, ESLint, targeted formatting and `git diff --check` passed. Type coverage was 100% (3265/3265). The 34 original v3.0.0 test-related files still match Git. MR10B remains the next stage after maintainer review.

## Unified MDX export results

- Successful synchronous and asynchronous execution both return the compiled MDX component under `mod.default`, alongside the named exports. The import registry still controls opt-in module resolution. `content` keeps the existing render behavior, and error and pending hydration results have an empty `mod`.
- Updated the result expectations in eight v3.0.0 test files for the approved contract change. Inputs, fixtures, inline snapshots and pending and error expectations were preserved. The integrated suite verifies that a component evaluated without a registry can be reused through its returned namespace with its layout, props and component mapping intact.
- Build, TypeScript, ESLint and `git diff --check` passed. `npm run test-coverage` passed 375 tests in 33 files, including the four isolation checks. V8 coverage remained 100% for lines, statements, branches and functions. Type coverage was 100% (3245/3245).
- The README, module resolution guide and migration guide describe the difference between the rendered element in `content` and the compiled component in `mod.default`.

## MR10B minimum-cost opt-in measurements

- Completed the [four-way cost analysis](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR10B-COST-ANALYSIS.md) with the published stable and beta tarballs and a local MR10A tarball from `4241ca4`. The 375-test baseline was reused. The accepted consumer applications and MR7 inputs were preserved.
- Node load hooks, V8 counters and Vite SSR, Turbopack and Webpack traces confirm that OFF leaves the three emitted MRF server chunks unloaded. The retained synchronous registry module loaded in standard RSC and CSR without initializing a resolver. All 58 production browser checks passed, and the CSR graphs stayed clear of MRF compiler, preparation and Node-only code.
- OFF added 417–458 gzip bytes to the initial plain CSR applications over stable. ON added 15–37 bytes over beta on the plain fixture and 97–102 bytes when the application executed a registered import. The warmed hydration confirmation found 0.998 µs for OFF versus 0.920 µs for stable and 2.209 µs for ON versus 2.228 µs for beta. Paired runs span parity in both comparisons. ON's medium serializing and evaluation cost was about 20–23% above OFF.
- The report records the scope, variability, exact reproduction commands and evidence paths. MR10C is subject to maintainer review. This stage makes no implementation changes.

## MR10C final audit

**Validation GREEN. Two diagnostic paths required follow-up and were resolved in [MR10C.1](#mr10c1-audit-findings-resolution).**

- The execution review confirms asynchronous opt-in dispatch at `evaluate` and `serialize`, registry-presence opt-in at RSC and CSR execution, lazy invocation-local resolver initialization, and registry-only lookup. The MRF compiler and raw MDX preparation are isolated from CSR. Standard and registry-enabled successful runs both expose the compiled component as `mod.default`. The raw MDX graph and URL resolution contracts are intact.
- Compared all 34 original v3.0.0 test-related files against Git. The eight approved files differ only in the unified export expectations and their local test wording or aliases. Tests, inputs, fixtures, snapshots and alternative test paths were otherwise intact.
- Node.js 24.22.3 passed the build, strict TypeScript, ESLint and all 375 Vitest tests in 33 files, including the four isolation tests. V8 coverage was 100% for lines, statements, branches and functions. Type coverage was 100% (3245/3245). An additional unused-local and parameter check on production TypeScript found no issues.
- Inspected an actual 139-file tarball. All five export mappings match v3.0.0, with resolvable JavaScript and declarations and no experimental output. A separate consumer probe ran from the extracted package and checked the public entry points, SSR lazy hydration, conditional registry options and compiled defaults. The final tarball includes the audited README. Its SHA-256 is `cd99f5c80a9c590bfd87ea5e3bec6b35308214df3daa99dcf85caaaafe52037a`.
- Corrected public descriptions of native and registry imports, the serializer flag, the legacy async CSR APIs and the approved `mod.default` change. The README retains its bare `date-fns` example. The public cost summary now reflects [MR10B](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR10B-COST-ANALYSIS.md). Both tutorials passed formatting, 55 local and repository-relative links resolved, and `git diff --check` passed. The existing 58 production browser results and Node module-load evidence remain applicable. The runtime, tests and package configuration match the measured artifact's source, so the benchmark and browser matrices were not repeated.

### Audit findings

- **Medium, resolved in MR10C.1.** The generated missing-registry fallback resolved `Error` in the MDX document's lexical scope. With MRF serialization enabled, `import Error from "ui"` followed by `<Error />` failed during hydration without modules with `Cannot access 'Error' before initialization`. Using the supplied namespace succeeded. A shadowed `Error` also replaced the deferred dynamic rejection diagnostic. [Generated fallback access](../../src/lib/mrf/plugins/recma-module-resolution.ts#L303)
- **Medium, resolved in MR10C.1.** With no runtime registry, a conflicting scope entry could replace the first argument. Hydration of MRF output with `scope: { runMdxOptions: undefined }` reported `Cannot read properties of undefined (reading 'moduleResolution')` before the missing-registry diagnostic. [Runtime argument protection](../../src/lib/run.ts#L79)
- **Low, non-blocking.** `HydrateProps.scope` describes frontmatter parsing and the internal `PrepareProps` type has no references. The audit also found a legacy diagnostic prefix, since updated to `[module resolution]`. [HydrateProps](../../src/csr/types.ts#L115), [PrepareProps](../../src/lib/types.ts#L15), [registry messages](../../src/lib/mrf/module-registry.ts#L14)
- **Resolved on 2026-12-29.** The [project instructions](../../AGENTS.md#compatibility-and-engineering-rules) now describe the integrated source, and the project skill was rewritten as [`nmrc-beta-development`](../../.agents/skills/nmrc-beta-development/SKILL.md).

## MR10C.1 audit findings resolution

**Validation GREEN. Both audit blockers resolved. MR10 is ready for maintainer acceptance and closure.**

- The generated resolver binding uses a shared, immutable runtime fallback when no registry is present. Its error constructor is outside the MDX lexical scope. The static lookup throws synchronously and the dynamic lookup rejects at invocation. The runner preserves the first argument after merging scope. Registry-enabled execution retains its reserved-key diagnostic, and standard execution retains ordinary scope and frontmatter precedence.
- Four new MRF regression tests cover static imports binding `Error`, deferred dynamic rejection with authored `Error` and `globalThis`, missing or replaced runtime options through scope, and standard scope behavior. Three cases reproduced the errors before the patch. All 375 accepted tests and their assertions remain intact. Git confirms that the 34 original v3.0.0 test-related files still have only the eight previously approved differences.
- `npm run test-coverage` passed 379 tests in 34 files and reached 100% V8 coverage on all four metrics. `npm run build`, `tsc --noEmit`, `npm run lint`, `git diff --check`, and the four isolation checks on the fresh build passed. Type coverage was 100% (3231/3231). An actual local tarball contained 139 files, the five expected public export and declaration mappings, and no experimental output. Packed runtime probes reproduced the corrected diagnostics and verified successful lookup with a registry.
- Compared with the MR10B integrated artifact, targeted Vite production builds added 245 minified / 97 gzip bytes for plain `hydrate` and changed the registered `MDXClient` fixture by −8 minified / +29 gzip bytes, including its smaller serialized payload. Each fixture remained one client chunk with no compiler or preparation code. The imports-free medium fixture's 55,437 bytes of compiled source stayed identical. The single registered-import payload shrank from 1,013 to 760 bytes.
- The Node 24.22.3 warm hydration check reused MR10B's fixtures and batching with four alternating process pairs, 10 warm-up and 30 measured batches of 3,000 calls. Median before/after values were 0.840/0.756 µs for OFF, 1.538/1.493 µs for ON with an empty registry, and 2.269/2.468 µs for one registered import. For the registered fixture, paired changes ranged from +1.1% to +33.6%, with pooled IQRs of 0.967/0.922 µs. This is a small absolute difference on one fixture with substantial variability. No general speed conclusion or repeat of the MR10B matrix follows from it.
- The upstream MDX missing-`baseUrl` guard for `import.meta.url` also uses a lexical `Error`. A document exporting `Error` reproduced the upstream TDZ diagnostic in both OFF and ON. The patch leaves this separate upstream behavior intact. Hybrid resolution and optional getter setup remain in the backlog.

## 3.1.0 public documentation and diagnostics

- The README, both module resolution guides, and the migration guide describe opt-in module resolution from 3.1.0 onward. README tutorial and migration links use repository-relative paths. The published beta and benchmark records remain historical references.
- At this stage, compiler and runtime module-resolution diagnostics adopted `[module resolution]`. Build, TypeScript, ESLint, formatting, local link checks, and `git diff --check` passed. All 379 tests and four isolation checks passed, with 100% V8 and type coverage.

## MR11 static export validation

- The existing provenance passes retain the explicitly requested names and the resolver checks just those names during execution. This includes unused imports, aliases, named re-exports, and late imports. Namespace identity and lookups without explicit named/default bindings are preserved. Compiler and runtime diagnostics use `[module resolution in mdx]`. The [public registry guide](../module-resolution.md#register-only-the-exports-you-need) covers selective registration and missing-module and missing-binding diagnostics.
- `npm run test-coverage` passed 395 tests in 35 files, including 16 new MRF tests and all four isolation checks. V8 and type coverage were 100%, with 3330/3330 types covered. Build, TypeScript, ESLint, and `git diff --check` passed. The 34 original v3.0.0 test-related files are unchanged from the accepted MR10 baseline. A built-runtime probe also verified the selective `date-fns` registration and all three diagnostics in RSC and CSR.
- The [targeted cost check](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR11-COST-CHECK.md) observed +43 gzip bytes for the imports-free Vite CSR app and +57 gzip bytes for the one-import app. The registered `compiledSource` grew by 11 bytes. Imports-free and no-binding output stayed byte-identical in the tested fixtures. Warm execution comparisons spanned parity. The full benchmark matrix was not repeated.

## MR12 imports-free resolver setup

- Replaced the opt-in runtime accessor with an invocation-local adapter stored in a read-only data property. It creates the real resolver on its first lookup. Static binding validation, deferred dynamic errors, optional registries, and request-local namespace identity are preserved. The compiler is unchanged and the four measured compiled outputs match `v3.1.0-beta.1` byte for byte.
- The [targeted comparison](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR12-GETTER-COST.md) measured median warm execution of 1.590 to 1.048 µs for imports-free ON, 2.272 to 1.179 µs for one static import, and 2.513 to 1.499 µs for dynamic hydration plus one lookup. Estimated allocation bytes per operation declined in all three opted-in fixtures. The OFF-only timing follow-up spanned parity. The selected build added 0–6 gzip bytes in the Vite CSR fixtures. Its built runtime matched the measured probe byte for byte.
- The full V8 run passed 396 tests in 35 files, including five isolation checks and the new deferred-initialization regression. V8 coverage was 100% on all four metrics and type coverage was 100% (3347/3347). Build, TypeScript, ESLint, and `git diff --check` passed. The original stable tests still match the accepted beta.1 baseline. MR12 is ready for maintainer review.

## MR13A RSC hybrid resolution research

- The accepted MR12 implementation is the published `v3.1.0-beta.2` reference. Node.js 24.22.3 and Next.js 16.5.1 with Turbopack and Webpack passed the mixed native/registry fixture in development and production. Referrer tracing identified package or generated server-module contexts. Neither production manifest set included the probe's runtime-only package or native file. The [research report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13A-RSC-HYBRID.md) records the matrix, tested URL forms, registry rules, and the isolated Next.js dev initializer failure.
- Eager preparation can move native effects before authored code and mask an earlier registry validation error. A Node-only ordered probe preserved both order and registry-hit synchrony. Its native re-export under `disableImports: true` exposed a `runSync` conflict. A shared runtime callback increased the targeted Vite CSR bundle by 44 gzip bytes. An RSC-only adapter prototype matched the beta.2 bundle byte for byte. The maintainer approved ordered static fallback and registry-only resolution for surviving lookups under `disableImports`.
- The production implementation, public guides, and existing tests stayed unchanged during MR13A. The accepted 396-test result remained the baseline. New validation was limited to research prototypes, native loading, and the isolated Next.js builds and browser runs.

## MR13B RSC hybrid resolution implementation

- Implementation complete and validation GREEN. RSC uses ordered native fallback on actual registry misses and inherits the effective policy into reachable raw MDX. `disableImports` still uses the synchronous runner with registry-only lookups. The native loader uses the existing construction site, initializes on the first miss, and stays outside CSR.
- Build, TypeScript, ESLint, all five isolation checks, `git diff --check`, and 412/412 tests passed. Type and V8 coverage are 100%. Original stable test paths match beta.2.
- Plain Node.js and Chrome with Next.js 16.5.1 Turbopack and Webpack passed the ordered fixture in development and production. Targeted CSR chunks and standard, CSR, registry-only RSC, and imports-free compiler fixtures matched published beta.2 byte for byte. The [MR13B validation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13B-HYBRID-VALIDATION.md) records timings and production tracing limits.
- The compiler now takes the effective fallback policy through its private options and passes it to the final recma plugin through compilation-local state. Six imports-free, authored import, and late import cases matched the preceding compiled JavaScript and static dependency lists byte for byte. All quality gates remained green.
- Raw MDX graph preparation remains in RSC as [`prepare-raw-mdx-modules.ts`](../../src/rsc/prepare-raw-mdx-modules.ts). The [native runner](../../src/lib/mrf/run-with-native-fallback.ts) lives in the module-resolution runtime library and is reached through the opted-in RSC path. The isolation checks cover both locations.
- The opt-in compiler, evaluator, and serializer use the `*-with-module-resolution` filename convention. The shared compiler AST helpers live in `mdx-module-ast.ts`. A clean build emitted only the renamed files, and emitted RSC evaluation and serialized CSR hydration passed.
- The maintainer accepted the implementation and subsequent refactoring as the MR13C audit baseline.

## MR13C release audit

- Complete and GREEN. Build, strict TypeScript, ESLint, Prettier, local documentation links, `git diff --check`, and 412/412 tests in 36 files passed. All five isolation checks passed. V8 coverage is 100% across all metrics and type coverage is 100% (3,526/3,526). All 34 original stable test-related paths are unchanged relative to beta.2.
- The 143-file local tarball passed package, declaration and export checks. The packed artifact passed Node 22 and 24 engine floors, Next.js Turbopack and Webpack in development and production, and React 18/19 CSR browser checks. Two standalone builds omitted the runtime-only files. Scoped Webpack trace includes restored them. All eight React 19 CSR production chunks and required compiler outputs matched published beta.2 byte for byte.
- The native-miss end-to-end premium was primarily compilation work relative to the standard pipeline. Registry and imports-free end-to-end timing ranges overlapped. The [final audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR13C-RELEASE-AUDIT.md) records the measurements, upstream namespace re-export limitation, documented alternative, and known Next.js dev initializer behavior.
- Ready for the maintainer's `3.1.0-beta.3` release. The local version remains `3.1.0-beta.2`. The beta-tagged prerelease workflow was reviewed and its guard tested with simulated payloads. No production code, test, manifest, or workflow changes were made.

## MDX composition audit fixes

- The RSC preparation phase snapshots the final root scope after VFile injection and before the first static registry lookup. Raw dependencies receive independent shallow copies. Imports-free documents skip the snapshot. The scope getter fixture observed one read, matching beta.3.
- Static imports of ordinary JavaScript or precompiled MDX also trigger the snapshot. The packed beta.3 comparison observed one scope getter read in these cases and the current build observed two. Distinguishing raw sources before lookup would require inspecting the registry separately.
- The 32 composition tests and all 444 tests in 37 files passed. Build, TypeScript, ESLint, and Prettier passed. Type coverage is 100% (3,560/3,560) and all four V8 metrics are 100%. Next.js integration verification remains a separate stage.

## MR18A composed MDX AST feasibility

- The [research report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18A-COMPOSED-MDX-AST.md) records beta.4 package probes on React 18 and 19. Passive capture, JSX-ordered composition and a dedicated Unified analysis phase worked with the tested plugins, including `remark-flexible-toc`. Named JSX exports and runtime expression regions remained opaque in the projection.
- Duplicate and repeated headings produced TOC hrefs that rendered HTML did not contain. Staging the graph made composed metadata available before child execution and changed observable ordering and error precedence. These observations informed MR18B.
- MR18A research is complete. The original analysis-only next step was superseded by the maintainer's mutable AST and root-owned metadata decisions for MR18B.

## MR18B mutable composed MDX AST

- The [mutable PoC](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18B-MUTABLE-COMPOSED-MDX-AST.md) projected a normal remark plugin's edits into independently compiled beta.4 documents. Actual TOC hrefs matched rendered IDs in the admitted fixtures. Conflicting edits to a repeated origin and structural mutations were rejected explicitly.
- Composed metadata reached the root VFile and selected root scope. The probe preserved the tested pre-registry ordinary scope snapshot and exposed observable differences in setter calls, sibling scheduling and error precedence. Later selected VFile writes and unproven compiler binding rewrites were rejected.
- Runtime probes passed on Node 22 and 24 with React 18 and 19. The strict wrapper type check passed. MR18B is complete. The final contract supersedes the executable-projection direction.

## MR18C final composed AST audit

- The [audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18C-FINAL-ARCHITECTURE-AUDIT.md) verifies the revised `inComposedAst` and `enableComposedAst` design. A detached mutable analysis tree supplied root metadata before evaluation. Ordinary compiler bytes, child effects, scope snapshot timing and tested error precedence matched beta.4.
- Unified's duplicate options merge mutates caller containers without protection. Copying all duplicate containers can detach meaningful third-party references. The audit recorded open questions on metadata, cloning, provenance and late binding. The final contract and implementation plan below track their disposition.
- The probe passed all four Node 22/24 and React 18/19 combinations, the React 19 `react-server` condition, strict TypeScript and documentation checks. MR18C research is complete. Its proposed decisions are historical where superseded by the final contract.

## MR18 final architecture contract adoption

- The [approved contract](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18-FINAL-CONTRACT.md) is the active specification. It adopts `inComposedAst`, `enableComposedAst` and `getNodeDocumentId`, native cloning, prop-bearing static expansion and root-only composed metadata with phase precedence.
- The [MR18D plan](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18D-IMPLEMENTATION-PLAN.md) identifies the existing integration points and the remaining production risks. Short probes on Node 22.23.5 and 24.22.3 confirmed native getter invocation, shared buffer aliasing, function clone rejection and Unified's callback delivery of a replacement VFile.
- The adoption phase completed the documentation and production plan. Companion plugin availability is independent of the core work.

## MR18D composed AST implementation

- The RSC entry exports `inComposedAst` and `getNodeDocumentId` and accepts `enableComposedAst`. The original Unified plugin identities, tuples and option references are routed to the applicable phases. Native duplicate option merging can mutate shared options. An effective wrapped registration is required to import the analysis engine.
- Ordinary mdast and HAST receive document identity through a private WeakMap. A detached remark snapshot follows ordinary transforms. Analysis expands surviving default flow JSX bindings at supported occurrence sites, with independent copies for repeated uses. Recognized transparent JSX containers are fragments, `article`, `aside`, `blockquote`, `div`, `main` and `section`. Late compiler changes that break use-site or default-binding proof remain opaque.
- Native cloning rejects unsafe AST data and defers capture errors until the affected document contributes. Expansion errors are explicit. A fresh Unified analysis processor runs after ordinary raw child execution and before root execution. Successful composed metadata and messages reach the original root VFile. Only selected produced metadata is reinjected into root scope. Ordinary child scope inheritance and execution order stay in the existing preparation path.
- The existing Unified range `^11.0.5` moved from development to runtime dependencies. The packed candidate and published beta.4 matched compiled bytes, namespace values, render output and registry/child event order for the tested inactive graph. Isolated installs passed RSC and CSR smoke checks on Node 22.23.5 and 24.22.3 with React 18.3.1 and 19.3.1. React 19 also passed under the `react-server` condition on both Node versions.
- Node load tracing showed the wrapper and accessor on initial RSC import, the engine on the first effective composed evaluation, and no composition modules from CSR or serialization. Production bundler emission, chunk loading, performance and memory remain MR18E work. Next.js integration, streaming, hydration and the published companion plugins remain MR18F work.
- All 467 tests in 38 files passed, including 23 composed AST tests. V8 reported 100% for statements, branches, functions and lines. The production build, strict TypeScript, installed RSC declaration check, 100% type coverage (4,997/4,997), ESLint, Prettier and both Git diff checks passed. The existing exact export-list assertion includes both approved RSC exports.
- MR18D is complete and ready for maintainer review. MR18E starts after acceptance.

## MR18E independent production source audit

- The [source audit](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR18E-PRODUCTION-AUDIT.md) inspected the MR18D source archive, approved contract and 23 new regression cases. The architecture follows the analysis-only direction, with no evidence requiring redesign. The actual routing, guarded clone validation, independent assembly and weak associations were exercised through isolated source probes.
- The source audit reproduced unguarded late recma snapshot behavior on synthetic ESTree and identified an unrecognized classic JSX lowering shape. Real compiler reachability and the supported boundary require targeted follow-up; the duplicate-options test can also be strengthened with invocation-time snapshots. No integrated production failure is claimed from synthetic fixtures.
- The source import graph places the lightweight wrapper and accessor on the RSC entry and the engine behind a conditional dynamic import; CSR and serialization have no composition-specific source dependency. Actual production bundle emission and loaded chunks remain unverified independently.
- The audit environment lacked installed dependencies, the published beta.4 archive and supported Node versions, and registry DNS resolution failed. Full runtime regression, quality gates, realistic performance, retained-result memory and production bundler verification remain pending. MR18E is partially complete (source audit), not accepted for release. MR18F remains gated by maintainer review.

## MR19 — Architectural separation (implementation candidate)

The maintainer approved the [revised MRF / SCF / CAST contract](contracts-and-reports/MRF-SCF-CAST-ARCHITECTURE-CONTRACT.md) after the MR18E source audit. The candidate separates `modules` and `sources`, uses explicit flags, gives SCF an independent evaluator and isolates the CAST engine within that evaluator. Existing experimental API tests are migrated without maintaining compatibility aliases. Full validation is pending because the source-only archive has no npm dependencies and registry DNS access failed in the audit environment. See [MR19 implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR19-IMPLEMENTATION-REPORT.md) for actual checks, remaining risks and maintainer actions. Do not treat the MR18D green results as evidence for MR19.

## MR20–MR23 — CAST consolidation

- MR20 integrated `mdast-util-compose@1.0.0` and made root node identity undefined.
- MR21 delegated snapshot cloning and safeguards to `mdast-util-compose@1.1.0`. The maintainer reported all checks passed after correcting the typed mock in `test.scf-format.spec.tsx`.
- MR22 removed CAST cross-stage verification and established final mdast authority. The maintainer accepted the change after local formatting corrections. MRF executable provenance and ordinary identity registration remain intact.
- MR23 implements the accepted container/layout decisions and sequential processor-free composed transformer execution. It updates the current contract and documentation. The maintainer subsequently confirmed the MR23 local regression checks. Performance/memory audit is deferred until after MR24.

See [MR23 implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR23-IMPLEMENTATION-REPORT.md) for decisions, limitations and verification instructions.

## MR24 — Composed HAST

- Maintainer confirmed MR23 local checks. MR24 implements composed HAST alongside composed mdast without new public options or wrappers. Each stage captures its own final ordinary AST; only its effective registrations load its composition utility. Both stages share a root-facing analysis VFile in remark-then-rehype order. No cross-stage reconciliation or composed ESTree.
- [MR24 implementation report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR24-IMPLEMENTATION-REPORT.md) records changes and actual verification. The maintainer confirmed the local MR24 checks after correcting the provenance fixture type. MR25 performance/consumer checks remain pending.

## MR25A — Findings and dependency consolidation

- MR25A.1 addresses findings A/B: lowercase JSX source mapping and same-tree transformer contracts. See [the findings report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A-FINDINGS-AND-DEPENDENCY-AUDIT.md).
- MR25A.3 removes Unified from regular dependencies, declares it as a peer and a development dependency, reuses the AST type exports from the composition utilities, and resolves the four type-only unused-value lint errors. No separate composition package or runtime/public API change.
- [MR25A.3 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A3-DEPENDENCY-CONSOLIDATION.md) records the validation, including packed type resolution and the upstream no-hoist limitation. The maintainer confirmed the local MR25A.3 checks.
- MR25A.4 uses the type re-exports from the published `unified-ast-transform@1.1.0`, removes Unified from peer dependencies and retains it only for development. Preserve the plugin type contracts and runtime output. See [MR25A.4 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25A4-UNIFIED-TYPE-REEXPORTS.md) for validation and the local lockfile update.

## MR25B.1a — Registry conflict scan optimization

- The [focused report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25B1A-REGISTRY-SCAN-OPTIMIZATION.md) records the beta.5 baseline, unchanged Proxy and diagnostic semantics, 100% validation and the measured trade-off for the reverse registry shape. The candidate is ready for maintainer review. Other performance findings remain unchanged.

## MR25B.1c — Composed AST provenance delegation

- [Implementation and memory comparison](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR25B1C-PROVENANCE-OPTIMIZATION.md): remove the redundant composed-node registration pass, retain ordinary identities, and lazily delegate composed identity to the existing utility getters. The intentional extension to independently composed nodes is documented. The focused and full regression suites pass with 100% type and V8 coverage. Await maintainer review; occurrence-aware SCF remains separate backlog work.

## SICF Core — independent source instances

- Maintainer accepted the research direction and initial module/zone/limit contracts. Implemented the independent RSC evaluator, private generated bindings, ordinary node/VFile zones and opt-in routing. Existing SCF/CAST and MRF implementation files are unchanged.
- Node 24.24.0 / React 19.3.1 / MDX 3.1.1: 44 files, 541/541 tests passed; 100% V8 statements, branches, functions and lines; 100% type coverage (5748/5748); strict project TypeScript and ESLint passed.
- Actual locally packed package passed Node SSR with real rehype-flexible-slug, native import fallback, nested diamond zones, and strict packed NodeNext/bundler type checks. No new dependency or package version change; no publication.
- Maintainer accepted the original Core. The next milestone refines zone names before SICF CAST.

## SICF readable occurrence identities

- Source names replace numeric hierarchy paths: `note`, `note-1`, `note-2`. Allocation is evaluation-local, globally unique, and shared by nested and root-level occurrences; canonical identity and immutable parent links are unchanged.
- Reached zoned sources compile in final HAST depth-first order, but namespace execution retains the original static dependency order. Compile-time plugin/getter timing and compilation-failure precedence can differ from the original Core; no extra MDX compilations or runtime ID rewriting. Module-only dependencies compile lazily at execution time.
- Node 24.24.0 / React 19.3.1 / MDX 3.1.1: 44 files, 543/543 tests passed, including 30 SICF tests; V8 coverage 100% in all four categories; type coverage 5852/5852 (100%); strict TypeScript and ESLint passed. Actual Node SSR using the real rehype-flexible-slug source produced sequential unique Note IDs in a repeated/nested fixture with reversed imports.
- No changes to SCF, its CAST, the MRF implementation or package dependencies/version. The CAST comparison is recorded in the roadmap for inclusion in the public guide when SICF CAST ships.
- Next: maintainer review, SICF CAST implementation, regression/package verification, beta.6, then consumer audit. SICF performance audit remains deferred.

## SICF CAST — occurrence-aware analysis

- Implemented the isolated SICF composition engine for mdast and HAST using existing CAST flags and wrappers. Capture and expansion use actual occurrence identities, preserve immutable ordinary zones and leave the rendered program unchanged. Only effective composed stages load their utilities.
- The MDAST-to-HAST correspondence uses a wrapped lowering handler instead of temporary AST markers. Preserve custom handlers and only expand earlier use-sites with unambiguous actual reached occurrence bindings. Replaced or ambiguous earlier sites remain opaque. Retain independent snapshots and the utility safeguards, including the second cloning pass.
- Updated `mdast-util-compose` to 1.1.1 and `hast-util-compose` to 1.0.1. No new dependency or public option. SCF evaluator and composition engine are unchanged; the shared document-ID accessor excludes SICF zones so utility-owned occurrence IDs cannot leak into SCF identity.
- Node 24.24.0 / React 19.3.1 / MDX 3.1.1: production build passed with 6620/6620 type coverage (100%); strict TypeScript and ESLint passed. Full suite: 45 files, 564/564 tests, including 22 SICF CAST tests; V8 statements, branches, functions and lines all 100%.
- `npm pack` passed. Node SSR of the extracted packed artifact using the real rehype-flexible-slug and rehype-flexible-toc sources, with nested/repeated sources and reversed imports, produced eight distinct heading IDs in static order: article, intro-intro, note-note, disclaimer-disclaimer, note-1-note, intro-1-intro, note-2-note, end. All eight TOC hrefs matched the rendered IDs. No Next.js production build or SICF performance audit was performed in this stage.
- The [public SICF guide](../source-instance-composition.md#should-i-use-it-always) contains the requested comparative table and executable configuration example. Await maintainer review, then beta.6 preparation. No version bump or publication.

## Beta.6 consumer audit and SICF-Audit A

- Maintainer confirmed publication of `v3.1.0-beta.6`. The supplied consumer report covers `next16-app-router-module-resolution-and-import` with Next.js 16.5.3 App Router, React 19.3.1, TypeScript 6.0.3, Playwright 1.66.1 and Node 24.22.3. Published NMRC beta.6, rehype-flexible-slug 1.0.0, rehype-flexible-toc 1.0.1 and remark-flexible-toc 1.4.1 were used.
- Reported strict typechecks, both production builds and the 112-case Playwright suite (56 JS-disabled and 56 JS-enabled) passed with Turbopack and Webpack. No SCF, MRF, CAST or CSR regression was reported apart from the expected updated configuration-error text. Manual and discovered sources, nested/repeated instances and the SICF TOC were verified. The report reproduces the pre-existing SCF duplicate-ID and composed remark slugger mismatch; SICF resolves the tested repeated static instance case.
- SICF-Audit A switches the SCF guide's primary composed TOC example to ordinary rehype-flexible-slug plus composed rehype-flexible-toc, documents slugger scope differences and the shared-module duplicate-ID limitation, and explains why SICF zones and HAST TOCs are useful. Both guides state that occurrence prefixes do not guarantee globally unique or permanent anchors. SICF documents the SCF-specific accessor migration, positional ID stability limitation, preference for HAST-based TOCs and compilation trade-off.
- Replaced obsolete standard production validation caveats with the reported beta.6 scope. This is not proof of standalone native fallback, emitted bundle graph isolation or SICF performance. No additional browser runs were performed for this documentation-only stage.
- The standard consumer audit is treated as complete based on the supplied report. Additional edge-case UI cards are not required for this milestone; existing package regressions and the report's Node SSR probes cover those contracts. Standalone native fallback is a separate consumer task. Stable Occurrence Identity remains research backlog only; no API change. Empty heading IDs and TOC numbering are companion-plugin topics, not NMRC runtime issues.
- No production code, tests, package version, dependencies or release workflow changes. Await maintainer review of the documentation candidate.

## SICF-Audit C — native fallback deployment

The maintainer supplied the results of an additional consumer audit of the published beta.6 package. The consumer added a dedicated `/native-fallback` route. The report summary records 104 isolated import probes across eight feature/fallback modes covering Node built-ins, npm packages, local files, registered namespaces, static and dynamic imports, and root/nested raw sources. The standalone server was copied outside the original project and tested with restricted filesystem permissions. This avoided a false positive in which Webpack's build-machine file URL resolved against the original source tree.

| Reported build / deployment mode               | Turbopack | Webpack |
| ---------------------------------------------- | --------- | ------- |
| Standard production, full suite                | 136/136   | 136/136 |
| Isolated standalone, default tracing           | 24/24     | 24/24   |
| Isolated standalone, explicit tracing includes | 24/24     | 24/24   |

Passing means the probe returned its expected value **or expected error**, not that every native import succeeded without deployment configuration.

- Runtime-only npm packages and transitive dependencies can be absent from standalone output. In the reported fixture, route-specific includes for `native-modules/**` and `node_modules/date-fns/**` restored the intended native imports. Incidental inclusion of local files through statically analyzable filesystem access is not a guarantee.
- The audited Webpack build retained a build-machine file URL derived from `import.meta.url`, while the audited Turbopack build used a runtime deployment location. Use the actual deployed content root for native file URLs; tracing alone does not fix stale absolute paths.
- `nativeModuleImportFallback: false` has no effect when MRF is disabled, including SCF/SICF alone. This is the existing option contract, not a new defect.
- Updated the public MRF guide, Webpack supplement, SCF and SICF guides and README option documentation. The MRF guide is the central reference for using preloaded namespaces, explicitly including runtime dependencies, resolving native file URLs and testing isolated deployment artifacts.
- No NMRC implementation, tests, package metadata or dependencies were changed. Validation claims are based on the maintainer-supplied audit summary; the full `AUDIT-NATIVE-FALLBACK.md` and consumer project were not provided for independent inspection in this documentation stage. No consumer/build/test runs were repeated. The Next.js file tracing configuration was checked against its official documentation.
- Native fallback consumer validation is treated as complete for the tested scenarios. Await documentation review. Stable Occurrence Identity and SICF performance remain separate backlog items.

## MR27 — AST traversal and composition optimizations

- MR27A reduces allocations in the shared MRF AST walker. MR27B skips the final MRF walk for documents without imports when no user recma plugins are supplied, as a narrow exception to MR7G.2. Both passed the full quality gates; MR27B passed 566/566 tests with 100% type and V8 coverage. Performance gains were not measured.
- NMRC now depends on `mdast-util-compose@1.1.2` and `hast-util-compose@1.0.2`, which contain the linked validation optimization. The full suite passed with them.
- See the [MR27 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR27-AST-TRAVERSAL-OPTIMIZATION.md) for the walk inventory, behavior, evidence, rejected candidates and next step. MR27 is committed and unreleased.

## MR28 — Source identity rename

- The public RSC accessor `getNodeDocumentId` is now `getSourceId`, without an alias. This is a breaking API change. Internal names follow: `registerSourceId`, `ordinarySourceIds`, `src/lib/source-composition/source-id.ts` and `tests/test.scf-source-identity.spec.tsx`.
- Behavior is unchanged. `getSourceId` still returns `undefined` for root-origin and SICF nodes; `getSourceZone` remains the SICF accessor. Names that refer to an MDX document or a composed AST snapshot keep "document".
- The README, SCF and SICF guides and CURRENT-SPEC use the new name. Earlier milestone reports and entries keep the old name as history.
- Build, TypeScript and ESLint passed, with 566/566 tests and 100% type and V8 coverage.

## MR29 — beta.7 release and performance audit

- The maintainer published `v3.1.0-beta.7`. It contains MR27, the updated composition utilities and MR28. The "unreleased" notes in the MR27 entry and report describe the state before this release.
- The published beta.6 and beta.7 packages were compared on the same night with the beta.6 audit method. beta.7 was faster in all 120 SCF and SICF cases, with median gains of 8–13% per configuration. Standard `evaluate()` was unchanged. No memory regression was confirmed.
- This supersedes the MR27 note that performance gains were not measured, and completes the deferred SICF performance audit.
- See the [MR29 report](https://github.com/ipikuka/next-mdx-remote-client/blob/v3.1.0-beta.22/docs/experimental/module-resolution/MR29-BETA7-PERFORMANCE-AUDIT.md) for results, limits and open candidates. This stage changed documentation only, so no build or test was run.

## MR30 — Pages Router composition contract

- Completed a contract for SCF, SICF and CAST in `serialize` and `hydrate`, governed by the maintainer's policy that developers who enable nothing can upgrade from 3.0.0 without changes or noticeable cost.
- The contract uses one bundled `compiledSource`, which leaves the client API and bundle unchanged. A prototype outside the repository matched `evaluate()` output; a real browser and a real Next.js application were not tested.
- With all features off, beta.7 output matched 3.0.0 in the tested document and median `serialize`, `evaluate` and `hydrate` with render times stayed within 2%. The client bundle is 596 B gzip larger because of MRF, and `mod` now includes `default`.
- No production code, tests or dependencies changed. The maintainer decided D1–D7 and wants the feature in 3.1.0. Implementation is planned as MR31A–E; no stage is approved yet. Next: MR31A, the SCF serializer.

## MR31A — SCF in `serialize`

- `serialize` accepts `enableSourceComposition` and `sources`. `serialize-with-source-composition.ts` compiles each reached source once, and `bundle-documents.ts` nests the compiled documents and a small runner in one `compiledSource`. Both load only when SCF is enabled. The RSC evaluators are unchanged; the `Sources` type moved to `src/lib/types.ts` and is re-exported.
- Scope names cannot collide with the runner. Documents without module lookups carry no runner. `sources` without SCF is a serialization error; previously it was ignored.
- One leniency compared with RSC: a child may declare a top-level name that also exists in `scope`, because the child is a nested function. RSC reports a syntax error.
- Corrected the RSC activation text in the v1/v2 migration guide and the `HydrateProps.modules` comment. Public guides for this feature follow in MR31D.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 46 files, 585/585 tests, 19 of them new; 100% V8 and type coverage (6921/6921). The React 18 suite was not run.
- The emitted client JavaScript is byte-identical to the previous build (gate U3). With features off, `serialize` JSON and HTML still match the locally built 3.0.0 in the tested document, with medians between −1.7% and +2.0%.
- The packed tarball was checked in `../nmrc-module-resolution/apps/next-pages-router` (Next.js 16.5.1, Pages Router, `getStaticProps`). Dependencies were assembled from existing local installations, not installed from npm. Turbopack and Webpack production builds and the Turbopack development server hydrated without console errors. Repeated sources kept independent state, client modules worked in the root and a nested child, and no compiler code was found in client chunks. A changed `scope` reaching children and client navigation were checked in the Turbopack production build.

## MR31B — CAST for SCF in `serialize`

- `serialize` accepts `enableComposedAst` with SCF and reuses the RSC CAST engine unchanged. The engine and each compose package load only when an active wrapper needs them. `/serialize` exports `operateInComposedAst`, `operateOnlyInComposedAst` and `getSourceId`, the same functions as `/rsc`.
- Composed values reach the root through `scope`. For names that CAST adds or changes, the bundle stores the earlier value for children. Replacing such a value on the client affects only the root (D5).
- `enableComposedAst` without SCF, and an active wrapper without `enableComposedAst`, are serialization errors. A wrapper disabled with `false` is unwrapped. The message for wrappers in an unsupported plugin list no longer says "RSC".
- `tests/test.core.spec.ts`, inherited from 3.0.0, now lists the three new `/serialize` exports. The isolation test allows only the wrapper and accessor files in the `/serialize` graph.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 47 files, 593/593 tests, 8 of them new; 100% V8 and type coverage (7055/7055). The React 18 suite was not run.
- Emitted client JavaScript is byte-identical to beta.7 (gate U3). With features off, JSON and HTML match the locally built 3.0.0 in the tested document, with medians between −1.1% and +1.0%. The static `/serialize` graph grew from 4 files and 8734 B to 7 files and 16018 B, unminified and server-only (3.0.0: 4 files, 7909 B), with no added external package.
- The packed tarball was checked in the Next.js 16.5.1 consumer (`pages/toc.tsx`): Turbopack and Webpack production builds hydrated a composed TOC with matching heading IDs and no console errors, and no compiler code was found in client chunks. Development mode was not repeated for this stage.

## MR31C — SICF with CAST in `serialize`

- `serialize` accepts `enableSourceInstanceComposition`, mutually exclusive with SCF. `serialize-with-source-instance-composition.ts` compiles every reached occurrence and module-only import, and reuses the RSC planning, zone and CAST modules unchanged. `/serialize` also exports `getSourceZone` and the `SourceZone` type, the same as `/rsc`. Option errors now use the RSC wording.
- `bundle-documents.ts` writes the SCF and SICF programs from shared parts; each program carries only its own runner. In the SICF program every document has its own dependency map. Generated instance keys are unreachable from authored `import()`, and a document cannot resolve a child of another document.
- Naming, execution order, cycles, the depth limit (100) and the compilation limit (256) match `evaluate()` in tests. Module-only imports compile during `serialize` instead of at execution.
- Payload for three sources of about 2 KB, each used twice: SCF 23.3 KB (1.4 KB gzip), SICF 45.0 KB (1.9 KB gzip). The sample text is repetitive, so real content compresses less.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 48 files, 601/601 tests, 8 of them new; 100% V8 and type coverage (7631/7631). The React 18 suite was not run.
- Emitted client JavaScript is byte-identical to beta.7 (gate U3). With features off, JSON and HTML match the locally built 3.0.0 in the tested document. `serialize`, `evaluate` and `hydrate` with render have medians between −1.7% and +0.7%. The static `/serialize` graph is 7 files and 16831 B, unminified and server-only.
- The packed tarball was checked in the Next.js 16.5.1 consumer (`pages/instances.tsx`, with MRF and CAST): Turbopack and Webpack production builds and the Turbopack development server hydrated, repeated occurrences kept independent state and unique heading IDs, and the composed TOC linked to them. No compiler code was found in client chunks. Client navigation was checked in the Turbopack production build. The MR31B page (`pages/toc.tsx`) also hydrated in development mode, which MR31B had left open.

## MR31D — Pages Router guides and audit

- The SCF guide has a tutorial section for the Pages Router: an article page with partials, client `modules`, scope, stable references, a composed TOC with the prop pattern, and the differences from RSC. The SICF guide has a shorter section with a complete page and the payload cost. RSC-only statements in both guides were corrected.
- The MRF guide explains stable `modules` and `scope` references. The v1/v2 migration guide has the `mod.default` separation example, and its raw MDX section describes the current `sources` option.
- The README was not changed. It needs an update before 3.1.0 stable.
- Audit on Next.js 16.5.1, React 19.3.1 and Node 24.22.3, with the MR31C tarball. The complete example pages ran as written; the guide fragments ran inside complete pages. Turbopack and Webpack production builds and the Turbopack development server were checked in the Browser pane: `getStaticProps`, `getStaticPaths` and `getServerSideProps`; raw source discovery with each bundler (Turbopack glob in development too); client `modules`; a changing scope; composed TOC links with rehype-flexible-slug 1.0.0 and rehype-flexible-toc 1.0.1; `MDXClientLazy`, `MDXProvider`, independent state, and `onError` for a missing module. A stable scope kept component state on re-render; an inline scope or `modules` object reset it, as documented.
- Raw partial text and compiler code were absent from client chunks in both production builds.
- Limits of the audit: dependencies were assembled from existing local installations, not installed from npm. Standalone output, React 18 and browsers other than Chromium were not checked. No production code changed, so the NMRC test suite was not repeated.

## MR32 — Clear errors for imports missing from `sources`

- Finding: documents that import only registered `.mdx` sources need no MRF, in RSC and in `serialize`. A forgotten source, however, produced a bare Node.js loader error in RSC, and `serialize` suggested only MRF.
- RSC with SCF or SICF now names the import, says that it is not registered in `sources`, and appends the native error. This applies to `ERR_MODULE_NOT_FOUND`, `ERR_UNSUPPORTED_ESM_URL_SCHEME` and `ERR_UNKNOWN_FILE_EXTENSION`, for static and dynamic imports. The new error keeps `code` and has the original as `cause`. Errors thrown by a loaded module, successful imports and MRF alone are unchanged.
- `serialize` first suggests adding an MDX document to `sources`, then MRF for other imports.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 49 files, 610/610 tests, 9 of them new; 100% V8 and type coverage (7682/7682). No existing RSC test changed. The emitted client JavaScript is byte-identical to beta.7.
- The RSC messages were checked in a Next.js 16.5.1 App Router page: Turbopack and Webpack production builds and Turbopack development.

## MR33 — Non-enumerable `mod.default`

- Reason: passing the whole `mod` to a Client Component worked in 3.0.0 and returned 500 with an enumerable `default`. The maintainer wants `mod.default` for everyone and no upgrade work for 3.0.0 users.
- `toRunResult` in `src/lib/run.ts` hides `default` from enumeration for every runner. The bundled program of `serialize` does the same for raw MDX children, so RSC and CSR agree. `mod.default`, destructuring and `modules[key] = mod` work as before. A spread copy loses `default`; code that registers one needs `default: mod.default`.
- Eight inherited test files are back to their 3.0.0 text, except for one compiler option in `test.evaluate.spec.tsx`. Only three inherited files now differ from 3.0.0: the export list and two debug output expectations. Nine assertions in five beta test files changed, and `test.mod-default.spec.tsx` adds 24 tests.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 50 files, 634/634 tests; 100% V8 and type coverage (7688/7688). React 18.3.1: build, types and 599/599 tests.
- Against published 3.0.0: 1,135 of 1,146 outputs identical on React 18 and 19. The other 11 are the new exports and one `scope` name that 3.0.0 could not render. Seven unchanged Next.js 16.5.1 pages returned identical HTML with Turbopack and Webpack.
- Cost: 0.2 to 0.55 µs per `hydrate` call. A cached `hydrate` alone takes 2.2 to 2.7 µs, so it is 9% to 23% slower than 3.0.0 and exceeds the 3% limit of U2 on its own. With rendering, the difference is mostly within noise (−2.2% to +2.9% in isolated runs). The client bundle grows by 22 B gzip.
- Known limit: in development, React logs "Only plain objects can be passed to Client Components" when `mod` itself is passed. A copy, `{ ...mod }`, avoids it. The migration guide describes this.
- The README is unchanged. Its statements about `mod.default` remain correct but do not mention enumerability.

## MR34 — Feature abbreviations in source file names

Files and folders that carry a whole feature now use its abbreviation. Files named after a specific job keep their names. Earlier sections and MR documents use the old names; this table maps them.

| Old path in `src/`                                             | New path in `src/`                    |
| -------------------------------------------------------------- | ------------------------------------- |
| `lib/module-resolution/`                                       | `lib/mrf/`                            |
| `lib/source-composition/`                                      | `lib/scf/`                            |
| `lib/source-instance-composition/`                             | `lib/sicf/`                           |
| `lib/module-resolution/compile-with-module-resolution.ts`      | `lib/mrf/compile-with-mrf.ts`         |
| `lib/module-resolution/run-with-native-module-resolution.ts`   | `lib/mrf/run-with-native-fallback.ts` |
| `lib/source-instance-composition/run-with-source-instances.ts` | `lib/sicf/run-with-sicf.ts`           |
| `rsc/evaluate-with-module-resolution.tsx`                      | `rsc/evaluate-with-mrf.tsx`           |
| `rsc/evaluate-with-source-composition.tsx`                     | `rsc/evaluate-with-scf.tsx`           |
| `rsc/evaluate-with-source-instance-composition.tsx`            | `rsc/evaluate-with-sicf.tsx`          |
| `csr/serialize-with-module-resolution.ts`                      | `csr/serialize-with-mrf.ts`           |
| `csr/serialize-with-source-composition.ts`                     | `csr/serialize-with-scf.ts`           |
| `csr/serialize-with-source-instance-composition.ts`            | `csr/serialize-with-sicf.ts`          |

- `run-with-native-fallback.ts` is not named after MRF because SCF also uses it without MRF.
- By maintainer decision, `recma-module-resolution.ts`, both `composed-ast.ts` files and all function names are unchanged.
- The public API, options, error messages and behavior are unchanged. Apart from import paths and six trailing commas in import and export lists, the emitted JavaScript and declarations are identical.
- The file patterns in `test.mrf-isolation.spec.ts` use the new names, and each was confirmed to match emitted files. Otherwise these negative checks would pass without checking anything.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 50 files, 634/634 tests; 100% V8 and type coverage (7688/7688).

## MR35 — README update

- The README introduces MRF, SCF and SICF with a short description, a simple example for both routers and a link to the guide. SICF shows only the App Router example, with one sentence for the Pages Router. Details stay in the guides.
- Option lists, the `hydrate` and `MDXClient` props and the Types section no longer describe SCF, SICF and CAST as RSC-only. The `serialize` options now include them. `mod.default` is described as non-enumerable.
- By maintainer decision, the section headings carry the feature names and abbreviations. External links to the old `#module-resolution`, `#source-composition` and `#source-instance-composition` anchors no longer reach the sections. Internal links were updated and checked.
- The TSX examples of the three sections and the new `serialize` and type examples pass a strict type check, with a stub for `date-fns`. The SICF heading IDs come from a run with `rehype-flexible-slug`. No production code changed.

## MR36 — `getSourceContext` contract

- Motivation: a plugin that resolves `{frontmatter.title}` or `{version}` in headings, so that slug and TOC plugins see the rendered text. Passing `getFrontmatter(source)` and `scope` as plugin options works without NMRC changes, but SCF and SICF sources then get the root frontmatter. Tested on the MR32 tarball with `rehype-flexible-slug` 1.0.0 and `rehype-flexible-toc` 1.0.1: correct IDs and TOC values for the root and for scope values; wrong ones for source frontmatter.
- Findings from those tests: temporary text nodes must be added and removed in the same stage, because `mdast-util-to-hast` drops their `data`. CAST snapshots the final ordinary trees, so a composed TOC needs the plugin wrapped with `operateInComposedAst` too.
- Maintainer decisions: the name `getSourceContext`, the merged result, no copying of values, release in beta.9. The merge order follows the runtime, so a `frontmatter` key in `scope` wins.
- An imitation built from `getSourceZone`, `getSourceId` and `getFrontmatter` matched the rendered text, heading ID and TOC entry for all 14 headings in plain `evaluate`, SCF with CAST and SICF with CAST. In SICF, source frontmatter and both occurrences were correct. It was not run with `serialize`. It led to one change: the node form works in both phases, with the file form as a fallback.
- Not covered: `{props.title}` in sources, and root `vfileDataIntoScope` values, which do not exist yet while the root compiles.
- No code was written. The contract is in CURRENT-SPEC §9.
- Implementation: `src/lib/source-context.ts`, registrations in the eight evaluators, tree tracking in both compile functions and both CAST engines, and exports from `/rsc` and `/serialize`. The README has a new section on `getSourceId`, `getSourceZone` and `getSourceContext`.
- `tests/test.source-context.spec.tsx` adds 13 tests: plain, MRF, SCF and SICF in `evaluate` and `serialize`, CAST nodes, a `frontmatter` key in scope, no `parseFrontmatter`, values not copied, outside NMRC, unknown nodes and concurrent evaluations. The inherited `tests/test.core.spec.ts` lists the new export.
- Node 24.22.3 / React 19.3.1: build, strict TypeScript and ESLint passed; 51 files, 647/647 tests; 100% V8 and type coverage (8007/8007). React 18.3.1 in a scratch copy: build, types and 612/612 tests. `scripts/test-react18.sh` was not used, because it creates a Git worktree.
- Cost without use, plain `evaluate` and `serialize` against a build of HEAD, six alternating process pairs: +1.1% and −1.0% medians, within noise.
- Next.js 16.5.1 consumer with the packed tarball (`artifacts/next-mdx-remote-client-3.1.0-beta.8-mr36.tgz`): an App Router page (`app/context-rsc`) and a Pages Router page (`pages/context.tsx`) use a heading expression plugin with SICF, CAST, `rehype-flexible-slug` and `rehype-flexible-toc`. Turbopack and Webpack production builds rendered six headings whose IDs matched the TOC links, including source frontmatter and both occurrences. The Pages Router page hydrated in the Browser pane without console messages. The Webpack build needed `pages/discovered/[slug].tsx`, which uses Turbopack's `import.meta.glob`, moved aside during the build. Development servers were not checked.

## MR37: consistent source identity utilities

- Renamed without aliases: `getSourceZone` → `getSourceInstance`, `SourceZone` → `SourceInstance`, `occurrenceId` → `instanceId`, and `src/lib/sicf/source-zone.ts` → `source-instance.ts`. Internal local variable names such as `zone` were kept.
- `getSourceId` accepts a node or a VFile, works without CAST and returns `instance.sourceId` in SICF. `getSourceInstance` also resolves nodes that a plugin added to an ordinary tree. Both fall back to the document through the MR36 tree index; the internal CAST resolvers use only recorded identities. The SCF evaluators record each source VFile with its key.
- Intended assertion changes: two SICF tests expected `getSourceId` to be `undefined` and now expect `instance.sourceId`; two test call sites were typed for the narrower `Node | VFile` parameter; the isolation test follows the renamed file. `tests/test.source-utilities.spec.tsx` adds 10 tests for SCF with and without CAST, SICF, no composition, plugin-added and detached nodes, in `evaluate` and `serialize`.
- Node 24.22.3 / React 19.3.1: build with type coverage, ESLint and Prettier passed; 52 files, 657/657 tests; 100% V8 coverage. React 18 and a performance run were not repeated: the plain `evaluate` and `serialize` paths are unchanged.
- Next.js 16.5.1 consumer with `artifacts/next-mdx-remote-client-3.1.0-beta.8-mr37.tgz`: the four SICF pages (`/context-rsc`, `/context`, `/instances`, `/sicf/[slug]`) were updated to the new names and built with Turbopack and Webpack; all headings had the expected IDs and the TOC links matched. Development servers were not checked.
- `getSourceInstanceId(target)`, a shortcut for `getSourceInstance(target)?.instanceId`, was added to MR37 at the maintainer's request. It returns `undefined` in SCF, by decision, and is exported from `/rsc` and `/serialize` between `getSourceId` and `getSourceInstance`. After it: 52 files, 657/657 tests, 100% coverage, build, type coverage, ESLint and Prettier passed. The consumer was not rebuilt for this addition.
- README: the plugin utilities section has the four-column table for a `note.mdx` node. The SICF and SCF guides use the new names and describe the new `getSourceId` behavior.

## MR38A: options without `enable*` flags

- Implements decisions D1–D10 of the [contract](contracts-and-reports/MR38-OPTIONS-CONTRACT.md) in `evaluate`, `MDXRemote` and `serialize`. `SourcesCompilation` is exported from `/rsc` and `/serialize`. The two composition evaluators and serializers receive `sources` as a separate argument. `/csr` is unchanged.
- `src/lib/sources-compilation.ts` holds the `sourcesCompilation` checks shared by `evaluate` and `serialize`. It is outside `src/lib/scf` so that the standard path loads no composition code.
- Tests: flags were replaced in 27 existing files; no 3.0.0 test file changed. Assertions changed only for activation and its errors. One case moved: disabling the fallback without a registry was ignored and is now an error (D9). New checks cover empty and `undefined` registries, D6 with `sources` alone in SCF, its children and SICF, and the D7, D9 and D10 errors.
- Node 24.22.3 / React 19: build, 100% type coverage (8060/8060), TypeScript and ESLint passed; 52 files, 657/657 tests; 100% V8 coverage. React 18 and the Next.js consumer were not run; the consumer is part of MR38C.

## MR38B: documentation of the new options

- The README, the module resolution, Webpack, SCF and SICF guides, both migration guides and CURRENT-SPEC describe the MR38 options. No removed option remains in them.
- The module resolution and SCF guides each have an "An empty registry" section with an example of why `{}` enables the feature and `undefined` does not (D5); the SICF guide and the README link to them.
- A temporary test confirmed the guides' claims about empty registries, `disableNativeImportFallback`, CAST wrappers and `baseUrl`. Internal links resolve. The complete guide pages were not run in Next.js; that belongs to MR38C.

## MR38C: packed consumer validation

- The Pages Router consumer (Next.js 16.5.1, React 19.3.1, Node 24.22.3) installs the tarball of commit `81b58f9` (`next-mdx-remote-client-3.1.0-beta.9-mr38.tgz`) and uses the new options. TypeScript passes.
- Its 18 existing pages return the same HTML and page props as with published beta.9, in the Turbopack production build and in `next dev`. With Webpack, 16 pages are identical; the two `/discovered` pages were left out because they use `import.meta.glob`, which only Turbopack supports.
- A new `/options` page covers `modules`, `sources`, both, empty and `undefined` registries, `disableNativeImportFallback`, a CAST wrapper with `sources: {}`, and the three configuration errors. Results are the same in Turbopack, Webpack and dev.
- In the browser, against the Turbopack production build: state, re-render and scope changes work on `/`; counters work on `/instances` and `/variants`; every TOC link has a target; no page errors.
- React 18.3.1 in a scratch copy: build, types and 622/622 tests. The isolated standalone deployment and performance were not repeated.
