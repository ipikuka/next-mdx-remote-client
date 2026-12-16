# MR18C · Final composed AST architecture and public API audit

**Baseline** The published `next-mdx-remote-client@3.1.0-beta.4` archive, matching Git tag `a4984c4`. The probes use its compiler, preparation, scope injection and runtime. The archive SHA-256 is `f2d1e5328f4a5cb98b317a6c18ae0783384f8d8de4295cf98845ace93e6083a4`.

**Verdict** The approved mutable analysis-only direction can preserve the tested beta.4 compilation and child execution order. The composed processor runs between child preparation and root execution. Structural and field edits in its mdast affect later composed plugins and root metadata. In the matched fixtures, compiled JavaScript and rendered HTML are byte-identical to their ordinary beta.4 counterparts. Release gates remain for duplicate Unified option identity, metadata collision policy, and the boundaries of AST cloning and late compiler reconciliation.

[MR18A](MR18A-COMPOSED-MDX-AST.md) and [MR18B](MR18B-MUTABLE-COMPOSED-MDX-AST.md) record historical experiments. Their API names and any executable AST projection are superseded for this feature.

## Public API and activation

The confirmed identifiers are `inComposedAst` and `enableComposedAst`. `/rsc` is a suitable initial export. It already owns raw MDX preparation and provides a server-only integration point. Keep the marker lightweight and the AST machinery behind the active RSC branch. The audit introduces no package exports or changes to CSR or serialization.

```ts
type ComposedAstOptions = {
  target?: "only-composed-ast";
};

const remarkPlugins = [
  remarkGfm,
  inComposedAst(pluginA),
  pluginB,
  [inComposedAst(remarkFlexibleToc, { target: "only-composed-ast" }), { tocName: "toc" }],
];
```

| Configuration                                            | Ordinary processor            | Composed processor            |
| -------------------------------------------------------- | ----------------------------- | ----------------------------- |
| `plugin`                                                 | Original function and options | Absent                        |
| `inComposedAst(plugin)` or `inComposedAst(plugin, {})`   | Original function and options | Original function and options |
| `inComposedAst(plugin, { target: "only-composed-ast" })` | Absent                        | Original function and options |

Each phase keeps its own relative order. It receives the original function identities, with standard Unified tuple syntax. The [strict type probe](../../../archive/mr18-probes/mr18c/wrapper-types.mts) preserves the parameters of real `remark-flexible-toc` and a multi-argument typed plugin and rejects a wrong argument type, the wrong TOC option and a second target literal. Unified's broad `PluggableList` does not enforce every function-to-options pairing. Generic, overloaded and property-bearing plugin signatures have not been certified. [Unified 11.0.5 plugin registration](https://github.com/unifiedjs/unified/tree/11.0.5#processoruseplugin-options) · [remark-flexible-toc options](https://github.com/ipikuka/remark-flexible-toc#options)

| `enableComposedAst` | Effective composed registrations | Verified dispatch                                                  |
| ------------------- | -------------------------------- | ------------------------------------------------------------------ |
| Omitted or false    | None                             | Packed beta.4 delegate                                             |
| Omitted or false    | At least one active wrapper      | Configuration error before attaching or compiling                  |
| True                | None                             | Packed beta.4 delegate                                             |
| True                | At least one active wrapper      | Existing compilation with capture, followed by composed processing |

The active misuse diagnostic was verified verbatim.

```text
[composed ast in mdx] Using inComposedAst() requires enableComposedAst to be set to true.
```

The [router](../../../archive/mr18-probes/mr18c/entry.mjs) treats registration as phase-local. It unwraps both marker instances around the same original identity. A trailing `false` disables that identity in the phase where the tuple participates. A later bare entry keeps the previous parameter list. Explicit `true` can reactivate it. Preset `plugins` lists can be traversed recursively while preset settings stay in the ordinary processor. A nested array that Unified would interpret as an invalid tuple is rejected with a preset suggestion. The probes reject nested wrapper calls, unknown targets and recognizable markers in unsupported pipelines or stages. A marker attached programmatically inside an arbitrary third-party attacher can only fail at attachment, so it cannot always be diagnosed by the entry-point check. Sharing a marker between multiple copies of the package remains a packaging question.

With only disabled markers, the ordinary list can still need unwrapping. The engine remains unloaded. Root-only processing works with the standard RSC compiler and with an empty registry. An unwrapped configuration adds at most marker recognition to the entry, with zero added capture, composition, compilations and executions. Normalizing options for duplicate wrapped entries is limited to requests containing markers.

## Unified lifecycle, ordering and option identity

A default-target prefix plugin configured twice as the same original identity attached once to the ordinary processor and once to the composed processor. Each processor had separate closure state and `this.data()`. A subsequent ordinary plugin used the preceding wrapped plugin's processor data and heading mutation. The ordinary compiler emitted the same bytes and HTML as beta.4 configured with both original plugin tuples. The output heading read `tag One`. The composed TOC read `tag tag One` from the transformed mdast after the same plugin ran again. The doubled transformation is part of the selected dual-target contract. Non-idempotent plugins that should affect only the view can use `only-composed-ast`.

The real Unified processor applied sync, Promise-based and callback-based transformers. A transformer-returned replacement root flowed to subsequent plugins. The GFM fixture produced a table when GFM ran in both phases. Moving it to the composed phase alone left the same input as ordinary Markdown text. Composed attachers get their own processor settings and data. Parser extensions in that processor have no parsing phase to customize. Plugin-owned external option values and side effects can be observed twice under dual targeting, including attachers that never return a transformer.

**Duplicate options are a release gate.** Unified 11.0.5 deep-merges repeated plain options into the first registered object. A direct delegate mutated an input branch in an isolated probe, and passing a frozen first options object failed. The probe's alternative protects duplicate registration merge targets by copying plain containers per phase and retaining the original attacher. It preserved merged values and kept the frozen tuple inputs unchanged. It also detached an otherwise untouched `tocRef` array when the TOC plugin appeared twice. A single registration retained that external array, and a shallow manual copy for the duplicate case also retained it when the second registration edited only `tocName`. A shallow copy was insufficient when the later option edited a shared nested branch. Production needs a decision on copy-on-write protection for actual merge paths, or a narrowed duplicate contract. Delegating raw tuples and deep-copying all caller options each violate part of the intended compatibility contract. Arbitrary writes by a third-party attacher to intentionally shared options are separate from changes caused by NMRC and Unified's registration merge.

## Integration with beta.4

[The research adapter](../../../archive/mr18-probes/mr18c/evaluate.mjs) uses the existing packed compiler and [`prepareRawMdxModules`](../../../src/rsc/prepare-raw-mdx-modules.ts) with an instrumented document evaluation callback. Its root branch mirrors the [standard RSC](../../../src/rsc/evaluate.tsx) and [MRF RSC](../../../src/rsc/evaluate-with-module-resolution.tsx) control flow. It performs no independent lookup or second compile.

1. Plan the lists before document compilation. Capture detached document mdast at the end of the ordinary remark list during each existing compile. The probe observer precedes the internal ESM remover. The final dependency set and late observation guard expansion. In production put the capture at the appropriate compiler-owned remark boundary and reuse compiler provenance.
2. Complete the root compile and copy selected ordinary VFile metadata using [the existing helper](../../../src/lib/util.ts#L104). Let the unchanged preparation code take the pre-lookup scope snapshot, prepare reachable sources and execute children in its existing order.
3. Materialize the view from the captured root and completed raw documents only. Run one composed Unified processor against a source-facing analysis VFile. Transfer its committed metadata to the original root VFile and inject only selected produced fields into the original root scope.
4. Construct and execute the root with the same [runners](../../../src/lib/run.ts) and component binding, with the final scope available to authored initialization and named exports.

In the matched graph both paths compiled and ran five documents. The trace in both was root remark, Left getter, Left remark, shared Note remark and execution, Left execution, Right getter, Right remark and execution, unused document remark, then root execution. The active path inserted one composed step just before root execution. Each instrumented registry getter ran once. The shared Note's default function compared identical across both parent namespaces, and its initializer ran once. It kept its own exported state, scope, frontmatter and file URL. The supplied component mapping rendered its custom component, and ordinary named exports and root compiled output were preserved. A child failure stopped preparation at the same point in both paths and skipped composed processing. Canonical cycle errors, static and dynamic native fallback, `disableImports` and a late-only recma import through the stock dependency graph were exercised.

Ordinary and composed processing cannot share an executing processor instance, and a shared composition plan need not unify all existing RSC orchestration. The minimal production change can keep the existing branch and add a small per-request hook for capture and `beforeRootRun`. Use [the normal compiler](../../../src/lib/compile.ts) for a standalone document and [the MRF compiler](../../../src/lib/module-resolution/compile-with-module-resolution.ts) for registry-enabled evaluations. Child scope and runtime construction can stay unchanged. [MDX compiler API](https://mdxjs.com/packages/mdx/#createprocessoroptions)

## Mutable view and provenance

The view is a free-standing mdast built in JSX occurrence order. Probes changed text, properties and nested node data, inserted and removed nodes, replaced nodes, reversed existing headings and returned an entirely new root. Downstream TOC, word-count, reading-time and structural plugins consumed the changed tree. One output reported six words, 0.03 minutes at a fixture setting of 200 words per minute, and three node types. The retained executable heading and nested ordinary values were unchanged, and the HTML still contained the original heading and paragraph. No mutation diff or executable patch is used.

The [tested clone policy](../../../archive/mr18-probes/mr18c/analysis.mjs) detaches arrays and ordinary records, supported parser ESTree node objects, and exact clean `Map`, `Set` and `Date` instances. It clones nested Maps and Dates without sharing them with the executable AST. Functions, accessors, proxies, symbol data and unsupported prototypes produce an explicit error when the affected tree is needed. The accessor rejection observed zero getter calls. Capture failures are recorded and surfaced in the composition phase so ordinary child failure precedence is preserved. This is a conservative prototype, and the final whitelist and error granularity need review. Aliases across separate occurrence copies are not part of the current view contract. Freezing caller data or indiscriminately cloning via `structuredClone` would not meet all the cases.

Recommended provenance has two layers. A phase-local VFile context supplies one immutable document identity to ordinary and composed plugins, with canonical URL from `baseUrl` when available and an optional VFile path. Source without a usable URL or path is anonymous within the request. A private node WeakMap supplies origin identity as document plus original traversal index, document-relative position or offset, occurrence number and each nested JSX call site. Store no provenance in ordinary `VFile.data` or arbitrary node data, where `vfileDataIntoScope: true`, serializers and plugins could capture it. Expose a small read-only accessor only if approved. [Provenance probe](../../../archive/mr18-probes/mr18c/provenance.mjs)

Moving a node within the analysis tree preserves its recorded origin and original occurrence. A new, replaced or cloned node has no known origin unless a future explicit operation adopts provenance. The probe verified all these distinctions for retained, replaced and cloned nodes. Positions refer to the owning document's post-frontmatter-strip text. The analysis VFile maps the root source only. Root diagnostics are preserved on the caller file. Plugins emitting a message for a child should use the child identity and position explicitly. Exact source mapping after scope-agnostic replacements remains out of scope.

## Static graph and rendering limits

Direct empty flow JSX uses of reached raw defaults, aliases, nested use, fragments, and an explicit transparent `section` were verified. A document is expanded at its JSX occurrence, so unused static imports still execute but contribute no nodes. Multiple uses produce distinct nodes with a shared source origin. Imports that were never reached are not inspected. Each expanded edge must match a captured default binding, the final canonical dependency set and a completed raw document. Re-exports, namespace member calls, named JSX functions, precompiled modules and native imports remain opaque at their use sites. JSX with children or props, conditions, loops, arbitrary wrappers and an explicit imported layout remain opaque. Their executable behavior continues through the normal compiler and runtime.

A same-key rehype rebind and a rehype deletion of a JSX use are both invisible to a key-set-only check. The PoC additionally compares admitted default-binding and use-site signatures from mdast and post-user-plugin HAST, making affected document expansions opaque while their HTML still renders. For configured user recma plugins its before/after observer accepts metadata-only transforms, including the fixture that supplied ordinary root metadata. A code-changing recma plugin continued executing through beta.4 while its uncertain uses were left opaque. A late recma import still caused the stock resolver to prepare its raw dependency, with no invented early JSX mapping. This coarse guard is evidence of feasibility, not a proof for arbitrary rewrites. Equivalent AST transformations can be conservatively omitted, and a transform at a boundary not observed can still change eventual HTML. MR18D should prefer existing [rehype provenance](../../../src/lib/module-resolution/plugins/rehype-module-provenance.ts) and [recma lowering evidence](../../../src/lib/module-resolution/plugins/recma-module-provenance.ts) over copying full program fingerprints.

## Root metadata and compatibility

The composed processor receives a fresh root-source VFile with the root path and post-strip Markdown text. The original caller VFile keeps its identity and compiled JavaScript value throughout the composed phase. The fresh analysis data bag protects existing ordinary metadata references. Composed plugins can share values inside that bag. They start without ordinary `file.data`, including frontmatter metadata. The existing compiler maintains ordinary frontmatter on the root and child VFiles. Decide whether an explicit read-only ordinary metadata view is needed before promising access from composed attachers.

| Case                                            | Observed behavior                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordinary metadata from remark, rehype and recma | All selected root values arrived in the pre-lookup child scope. Child-local VFile metadata stayed local. The root scope and caller VFile object identities remained stable.                                                                                                                                                                                                                     |
| Composed replacement                            | A successful assignment commits to the original root VFile. Selected composed fields win in the root scope. Earlier children retain the ordinary values they captured. A normal scope getter was read twice in both baseline and active runs. The colliding scope setter ran once under beta.4 and twice under composition.                                                                     |
| Explicit names, aliases and `true`              | Only keys produced by the composed phase are injected in its pass. For an initially missing explicitly selected alias, the ordinary helper wrote `undefined`, then the composed phase wrote the value. Different source keys aliased to the same destination followed phase priority in the probe, even if the ordinary key appeared later in the selection list. That priority needs approval. |
| Root VFile accessor                             | For one selected key defined as an accessor, the merge called its setter once, which normalized the value. Scope received that effective root value. The metadata getter was read once per phase. Unchanged ordinary fields were not replayed.                                                                                                                                                  |
| Deletion and shared references                  | Deleting an analysis-produced field before commit cancels its composed write and leaves an existing ordinary value intact. No deletion of ordinary VFile or scope metadata is inferred. Ordinary object references retain shallow identity. Explicit references obtained through plugin options or closures remain shared by application choice.                                                |
| Diagnostics and failures                        | Analysis diagnostics are appended to the original root VFile. A user plugin error used the existing error-result shape in the probe, skipped root execution, and preserved prior child effects and messages. Staged data was not transferred on plugin failure. An accessor that throws during commit could still leave earlier writes applied.                                                 |

## Independent TOC and slugging

This architecture performs no slugging or TOC-specific rewriting. The real `remark-flexible-toc` consumed the composed tree after a dual-target heading prefix changed it a second time. Ordinary `rehype-slug` still used the document compilation's heading text. The fixture deliberately produced composed `#tag-tag-one` while the rendered ID remained `tag-one`. Separate downstream plugins can align IDs across independently compiled documents with compatible normalization and document-aware prefixes. Repeated calls to one compiled default still share its literal heading IDs, and custom components and runtime effects can alter or remove targets. Document-aware prefixing alone does not guarantee unique occurrence anchors. The audit changes neither companion package and adds no package dependencies. [remark-flexible-toc](https://github.com/ipikuka/remark-flexible-toc) · [rehype-slug](https://github.com/rehypejs/rehype-slug)

## Performance and memory

One process, Node 24.22.3, React and React DOM 19.3.1, Intel i7-9750H and macOS 26.7.3. Evaluation times exclude React rendering. Each row used five warm-up rounds and 15 timed rounds alternating execution order. Both active variants compute trivial metadata in the composed pass. The dual variant also writes ordinary metadata. Repeated use of a raw child doubles the next level's occurrences. The baseline is the published package.

| Unique documents | Occurrences / view nodes | Beta.4 | Disabled, no wrapper | Enabled, no wrapper |  Dual | Composed only |
| ---------------: | -----------------------: | -----: | -------------------: | ------------------: | ----: | ------------: |
|                1 |                    1 / 2 |   0.48 |                 0.44 |                0.53 |  0.66 |          0.73 |
|                4 |                  15 / 30 |   3.41 |                 3.57 |                3.54 |  4.31 |          4.67 |
|                7 |                127 / 254 |   6.11 |                 5.79 |                5.82 |  9.06 |          9.13 |
|               10 |            1,023 / 2,046 |   7.40 |                 7.53 |                7.47 | 20.45 |         20.10 |

Values are median ms. At 10 documents the dual path's IQR was 19.66–21.40 ms. Its cumulative compilation bracket was 8.61 ms, inclusive of 0.89 ms for capture. Building the view and side-table provenance cost 11.11 ms, the trivial Unified phase 0.018 ms and metadata transfer 0.009 ms. Provenance allocated one association per view node and one path per occurrence, with byte cost combined into view allocation. Recognition-only medians from nine batches of 4,000 calls were 0.34 µs disabled, 0.24 µs enabled without a wrapper, 0.71 µs dual and 0.47 µs composed-only. These small-path timings fluctuate. A loader hook observed zero composition-engine imports without active wrappers. Budget checks limited expanded nodes and depth. The compiler path remains unchanged for unwrapped evaluation.

Two concurrent evaluations with identical code and different composed metadata captured independent values using one constructed function. In a forced-GC observation that retained 12 returned results, 24/24 ordinary trees and 11/12 composed views had cleared weak references. Heap was about 19.50 MB before, 36.43 MB before collection, and 19.51 MB after it. A composed view remained observable in that sample. This observation does not establish leak freedom, per-request bytes or independent collection timing. MR18D should repeat with allocation profiling and longer retention checks. Neither the composed view nor its provenance is assigned to the function cache.

## MR18D plan and decisions

1. Add the approved typed RSC wrapper and flag, and keep the no-marker path light. Validate lists and activation before compilation. **Decision required** on duplicate merge protection, externally owned option references and diagnostics for unsupported pipeline usage. Recommend targeted copying of actual merge destinations, then verify it against the existing `tocRef` cases.
2. Add one server-only capture hook and one root continuation. Keep ordinary compiler, `prepareRawMdxModules`, pre-registry snapshot and runners intact. Reconcile admitted boundaries with actual final keys and available compiler provenance. **Decision required** on the exact grammar, ambiguous downstream mutations and whether to omit these uses silently or emit diagnostics.
3. Choose and document the analysis file's metadata semantics. **Decision required** on fresh versus read-only ordinary metadata input, collisions and setter counts, aliases, top-level deletion and failure diagnostics. Recommend staged fresh data and commits of only produced fields after successful analysis, with explicit phase priority if approved.
4. Adopt bounded detached cloning with controlled values and immutable provenance. **Decision required** on clone errors for arbitrary custom node data, initial budgets and whether to export a small shared document/provenance accessor. Keep experiments with executable mutations and runtime anchor generation outside the feature.
5. Confirm option immutability, stream and hydration behavior with a packed Next.js consumer, runtime and browser graph isolation, and existing test/build gates before release. This audit exercised Node SSR and the React 19 `react-server` condition. No Next.js streaming or CSR bundle measurement was made for an integrated feature.

## Reproduction

The probe scripts live in the Git-ignored local folder `archive/mr18-probes/`.

Use the [MR18A private fixture setup](MR18A-COMPOSED-MDX-AST.md#reproduction), choosing `coverage/.mr18c-research` for the fixture. The audit reused the [MR18B package loader](../../../archive/mr18-probes/mr18b/fixture-pack.mjs) and its environment variable. It extracted the same downloaded npm archives into an ignored fixture directory and used existing GFM, rehype and slugger installations read-only. Versions were MDX 3.1.1, Unified 11.0.5, TypeScript 6.0.3, `remark-flexible-toc` 1.3.4, `remark-gfm` 4.0.1 and `rehype-slug` 6.0.0.

```sh
fixture="$PWD/coverage/.mr18c-research"
MR18B_FIXTURES="$fixture" node archive/mr18-probes/mr18c/probe.mjs
MR18B_FIXTURES="$fixture" node --conditions=react-server archive/mr18-probes/mr18c/server-condition.mjs
NODE_ENV=production MR18B_FIXTURES="$fixture" node --expose-gc archive/mr18-probes/mr18c/probe.mjs --measure
cp archive/mr18-probes/mr18c/in-composed-ast.mjs "$fixture/"
cp archive/mr18-probes/mr18c/wrapper-types.mts "$fixture/"
./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --allowJs --checkJs \
  --target es2022 --module nodenext "$fixture/wrapper-types.mts"
```

The regular probe passed all four combinations of Node 22.23.5 and 24.22.3 with React/React DOM 18.3.1 and 19.3.1. It includes a packed CSR `serialize` and `hydrate` server-render smoke test. Align `@mdx-js/react` with the private fixture's React instance when reproducing that smoke test with links. The React 19 `react-server` condition probe, strict wrapper type check, project `tsc --noEmit`, targeted Prettier and Git diff checks passed.
