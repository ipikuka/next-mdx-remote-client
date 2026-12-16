# MR18E · Independent production audit (source review)

**Status:** Source review and isolated probes completed; integrated release gates remain open.

**Candidate:** The maintainer-supplied `nmrc-MR18D-source-audit.zip`, SHA-256 `947b1a29a1d2c2e5dc6a7dbde4618037b6706a1ee504588fe587a3408dca2b5f`. Its manifest identifies the candidate as `3.1.0-beta.4` because MR18D did not change the version. It is not the published beta.4 baseline.

**Authority:** [MR18 final contract](MR18-FINAL-CONTRACT.md), [MR18D implementation plan](MR18D-IMPLEMENTATION-PLAN.md), [MR18C audit](MR18C-FINAL-ARCHITECTURE-AUDIT.md), and the supplied production sources and tests.

## Verdict

The implementation follows the approved analysis-only architecture. Retain the public API, existing resolver and preparation flow, native cloning, and lightweight WeakMap accessor. No evidence in the reviewed source warrants redesigning the feature or introducing a second compiler. The most important follow-up is to confirm the late compiler observation boundary: two native clones used by the recma observer bypass the mdast safety/deferred-error guard. An isolated synthetic ESTree probe reproduces getter invocation and a synchronous DataCloneError at that boundary; reachability through the real MDX pipeline has not been established. Classic JSX lowering is also outside the current expansion recognizer. Resolve or explicitly narrow these cases before claiming complete contract verification.

Do not mark MR18E fully passed or advance release readiness on this report alone. MR18D's reported 467 passing tests, coverage and compatibility matrix are historical validation evidence, not independent results obtained here.

## 1. Environment and evidence limitations

- Linux x86_64, AMD EPYC 9V74, five visible logical CPUs, Node v22.16.0 and npm 10.9.2. Node is below this package's declared `^22.18.0 || >=24.11.0` engine range.
- The source archive contains 134 entries (1,341,406 uncompressed bytes), 38 `*.spec.*` files, the lockfile, and the relevant production implementation and documents. It does not include node_modules, a built package, Git history, the published beta.4 tarball, the ignored MR18 research probes or packed-smoke fixtures.
- `curl -I --max-time 5 https://registry.npmjs.org/unified` failed with DNS resolution error. Dependencies could not be restored. The archived test configuration references `vitest-setup-tests.js`, and the manifest references `scripts/test-react18.sh` and `LICENSE`; these files were not included in this source-only archive.
- No full Vitest run, package build, strict project type check, lint, coverage, actual Unified/MDX execution, published beta.4 comparison, actual package-load trace, Webpack/Turbopack build, React compatibility matrix or end-to-end memory benchmark was performed independently in this environment.
- Actual local source functions were transpiled with the environment's TypeScript `transpileModule` and exercised in isolation. This is not a type check. Imports of unavailable external runtimes are guarded stubs that throw if accessed. The synthetic ESTree and pre-reconciled document fixtures are not real compiler output.
- No production files, production tests, package metadata, user Git state or consumer applications were modified.

## 2. Production organization and size

| New file                      | Physical lines, including comments and blanks | Responsibility                                                           |
| ----------------------------- | --------------------------------------------: | ------------------------------------------------------------------------ |
| `src/rsc/in-composed-ast.ts`  |                                           102 | Marker, target validation and phase routing                              |
| `src/rsc/node-document-id.ts` |                                            16 | WeakMap association and public lookup                                    |
| `src/rsc/composed-ast.ts`     |                                           432 | Capture, safety validation, compiler observations, assembly and metadata |
| Total                         |                                           550 | Excludes modifications to existing files                                 |

The actual test file is `tests/test.mrf-composed-ast.spec.tsx` (1,112 physical lines, 23 `it` cases). A complete MR18D diff cannot be reconstructed without the reference source or Git history. No total added-line count for existing files is claimed.

The three-file division is appropriate. The largest complexity is in compiler reconciliation, not tree splicing. In `composed-ast.ts`, lines 33–118 define cloning constraints; 120–186 register document IDs and discover candidate uses; 188–274 inspect generated content and ordering; 276–311 assemble the tree; 315–401 establish per-document observations; 403–432 run Unified and transfer metadata. Do not split these responsibilities into a framework without an actual maintenance need.

## 3. Contract compliance matrix

“Source” means the control flow is present and consistent on inspection, not independently verified on the complete runtime. “Probe” means the actual local helper was tested in isolation. “Reported” refers to the existing MR18D status record.

| Contract section                                            | Assessment                                                                                                                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–2: static content analysis and architectural principles   | Source: detached view, one existing compiler invocation per document, no runtime simulation. Existing raw preparation is reused.                                                                                            |
| 3–4: public API and targets                                 | Source + probe: correct names, optional flag, target routing, original identities and option references. Strict generic typing not independently checked.                                                                   |
| 5: Unified registration                                     | Source + probe: no custom merge engine. Native attachment and merge behavior still require actual Unified tests.                                                                                                            |
| 6: activation                                               | Source + probe: inactive path, disabled marker and actionable error. Unsupported pipeline marker throws at attachment. No engine import until effective routing.                                                            |
| 7: lifecycle                                                | Source: ordinary metadata, existing child preparation, then root finish before execution. Full lifecycle parity reported, not independently run.                                                                            |
| 8: tree structure                                           | Probe: single root and independent copies; ESM nodes removed; original order preserved for pre-reconciled sites.                                                                                                            |
| 9–11: expansion, opaque content and compiler reconciliation | Partial: props are accepted without evaluation; use sites, HAST observations and final default bindings are checked. Classic lowering unrecognized; late snapshot safety needs closure. Actual compiler evidence not rerun. |
| 12: Markdown nodes                                          | Source: no heading, footnote, link or slug-specific logic. Ordinary containers are traversed and copied.                                                                                                                    |
| 13: mutable analysis                                        | Probe: changes to one copy did not affect captured source or a second copy. Real HTML/JS parity is reported.                                                                                                                |
| 14: cloning                                                 | Probe: guarded mdast clone rejects functions, symbols, proxies, accessors and shared memory; ordinary Map cycle and views detach. Late recma snapshots do not use this guard.                                               |
| 15: document identity                                       | Source + probe: weak association; same source ID for repeated copies, moved nodes retain association. mdast/HAST integration reported. Canonical raw source URLs only, as required by existing resolver.                    |
| 16: repeated occurrences                                    | Probe: independent copies; source includes explicit budgets. Full compiler stress tests not rerun.                                                                                                                          |
| 17: metadata                                                | Source: fresh analysis VFile; callback final file; top-level commit after success; only produced keys reinjected using existing helper. Actual setter/error/alias behavior reported.                                        |
| 18–19: companion interoperability                           | Source: no companion production dependencies or special handling. Published integration remains MR18F.                                                                                                                      |
| 20: limitations                                             | Existing static-analysis limits retained. Clarify classic runtime scope and duplicate anchor limitations.                                                                                                                   |
| 21: isolation/performance                                   | Source and partial probe only; engine lazy import, weak keys, no obvious cache link. Integrated performance, memory and bundle results pending.                                                                             |
| 22: exclusions                                              | Source: no barrier, second compilation, projection, mutation diff, custom merging, clone engine or expanded provenance API.                                                                                                 |
| 23–24: acceptance and final principle                       | Architecture conforms broadly; release validation incomplete.                                                                                                                                                               |

## 4. Lifecycle and baseline compatibility

`src/rsc/evaluate.tsx:29–64` routes markers before the existing dispatch. The standard branch invokes `compile` once (`83–89`), injects ordinary metadata, then optionally awaits `finish` before its existing runner (`91–109`). The MRF branch passes an optional composition object to the existing evaluation callback (`evaluate-with-module-resolution.tsx:25–41`), observes each compile (`75–82`), keeps ordinary metadata injection before preparation (`84–93`), and invokes composition only for the root (`94`). The existing `prepare-raw-mdx-modules.ts:28–91` owns the pre-lookup shallow scope snapshot, registry reads, canonical source checks, cycle detection and raw namespace caching. The composed state is not passed to the constructed function cache or runtime runner.

These are the expected integration points. The previously reported packed beta.4 comparison cannot be independently confirmed from this archive. The new inactive test at `tests/test.mrf-composed-ast.spec.tsx:193–217` compares the candidate with flag omitted versus true without wrappers. It does not compare the candidate with the published beta.4 artifact. Retain the test and run an independent packed baseline comparison.

## 5. Wrapper and Unified semantics

`in-composed-ast.ts:21–50` returns a typed marker with a private WeakMap association. `53–102` unwraps markers into the original plugin identities and parameters, preserves ordinary order and uses Unified for execution/merging. Preset settings are retained for a preset containing composed registrations. The marker's throwing attacher provides a diagnostic for unsupported paths. The isolated routing assertions passed, including option identity, activation error, disabled/bare repeat and explicit reactivation. Native merging and transformer execution were not invoked in this probe.

Accepted limitations: a dual-target non-idempotent plugin may transform the same logical content again; externally owned references remain shared; duplicate Unified registrations may mutate a shared options object. Do not add a custom merge engine.

**Test-quality finding T1 (low):** the duplicate-options test (`119–152`) records the same option reference in `calls` and compares both values after composed registration has merged the object. This can hide the actual ordinary attachment-time value. Preserve the identity assertion, but record a separate snapshot at attachment time and verify the expected per-phase values with real Unified. This is a test-strength issue, not a demonstrated production defect.

## 6. Compiler reconciliation findings

### E1 — Late observer snapshots bypass capture safety (medium; isolated reproduction, integrated reachability pending)

`composed-ast.ts:343–355` correctly validates and catches the detached mdast capture. However, `364` calls `structuredClone(defaultComponent(tree))`, and `368` calls `structuredClone(renderPrelude(content))` without that guard. These run before child preparation and execution. `358–362` and `370–395` also perform observations outside the capture try/catch. An observer-only failure can therefore escape as a compile failure instead of preserving the ordinary execution flow.

The included probe calls the actual `beforeRecma` transformer with a synthetic generated default function. An enumerable getter was invoked once. Adding a function-valued metadata property caused an immediate DataCloneError. These results demonstrate a gap at the observer boundary, not a proven user-facing reproduction through real MDX. Whether relevant unsafe data survives MDX's HAST-to-ESTree generation into those specific snapshots must be tested with the installed compiler.

Minimal next step: verify with ordinary remark/rehype fixtures and actual lowering. If reachable, avoid cloning unsafe or irrelevant compiler metadata; validate only the necessary snapshot or conservatively invalidate the affected expansion without changing ordinary compiler/runtime error precedence. Do not build a generic clone or semantic analysis framework. Keep a meaningful mdast capture error distinct from an uncertain late reconciliation observation.

### E2 — Classic JSX runtime expansion is unrecognized (medium; source limitation)

`loweredUses` (`189–235`) recognizes call expressions with identifier callees `_jsx`, `_jsxs` and `_jsxDEV`. A synthetic `React.createElement(Child, null)` shape produced zero recognized sites. Existing `tests/test.mrf-compiler.spec.ts:431–435` establishes that classic JSX compilation is already a supported MRF option. No new composed test exercises that option. The current static expansion grammar does not explicitly narrow to automatic JSX lowering.

Run one real classic-runtime raw-child fixture. If it remains opaque, document automatic-runtime-only expansion for the initial release or add a small, proven classic branch if the maintainer explicitly wants it. Do not widen runtime semantic analysis merely to support rare compiler configurations. Ordinary classic compilation must remain unaffected.

### E3 — Conservative reconciliation boundaries (accepted limitations; no mandatory fix)

The observer compares original binding/name and source spans, post-user HAST usage, surviving lowered call identity, final static default-binding evidence, relative candidate order, and generated render prelude/default function. This is narrower than full-program fingerprinting. Arbitrary recma changes to runtime behavior still cannot be exhaustively proven. Changes to the render prelude may suppress otherwise valid expansions; changes relative to noncandidate ordinary content are not comprehensively modeled. This is compatible with an authored static analysis tree, not a render tree. Avoid solving general JavaScript semantics.

`hosts` is explicitly limited to fragment, article, aside, blockquote, div, main and section. Preserve opaque authored children. Do not add children substitution or arbitrary wrapper expansion.

## 7. Cloning, occurrence and identity

The mdast validator (`71–118`) uses descriptor inspection, Node proxy/shared-buffer detection and bounded recursion. The actual isolated tests demonstrated zero getter reads and zero proxy ownKeys traps for the rejected test objects, rejection of SharedArrayBuffer and both view types, and detached Map cycles and buffers. These tests do not establish support for all possible custom JavaScript values, which the contract does not require.

`assemble` (`276–311`) clones each captured document independently, registers document IDs, replaces verified flow uses with child content, and preserves other nodes. The actual isolated assembly test verified two independent child copies, consistent identities and no mutation of the captured input. Expansion limits are 10,000 occurrences, depth 64, and a 250,000-unit structural budget; the latter counts visited values/properties during validation, not simply mdast node count or bytes. This is a bounded expansion safeguard, not a general memory cap.

A root snapshot is cloned once when captured and again when assembled. The first copy provides detachment from the executable tree; the second implements the uniform occurrence-copy policy. There may be a small optimization for a uniquely used root, but it is not necessary before real workload measurements. No recommendation to replace native cloning or add a dependency.

`node-document-id.ts:6–16` allocates the map on first registration, uses weak keys and does not attach metadata to syntax nodes. `observe:324–334` uses canonical base URL, then VFile path. The existing resolver requires a raw child key to be a canonical URL (`prepare-raw-mdx-modules.ts:51–69`); bare/alias keys are supported for namespaces, not arbitrary raw source strings. Do not change this existing policy to widen provenance. A plugin-created node may have no identity until an internal registration boundary. Reusing the exact same externally owned AST object across evaluations with different IDs is outside the ordinary fresh-tree fixtures; the first association is retained. This is not evidence of a leak or a reason for AsyncLocalStorage or a public provenance framework.

## 8. Metadata and scope

`finish:403–429` constructs a fresh source-facing VFile, uses the callback overload of Unified.run to retrieve the final file, and commits only after successful processing. The original root VFile receives produced keys and diagnostics. The existing scope helper receives only selected produced keys/aliases; composed phase assignment happens after ordinary assignment. Deleting an analysis key before commit creates no write. The code does not promise transactional commit-time setters, which is consistent with the contract.

The tests at `910–1068` cover replacement VFile, child snapshot, aliases, source text, frontmatter, ordinary getter counts, failed composition and commit-time setter errors. They provide substantial regression intent. Real execution was not independently run. Preserve the distinction between executable AST isolation and intentional metadata-driven root output.

## 9. Dependency graph and tree shaking

A TypeScript syntax scan ignores type-only imports and follows local static imports from the package entries. A separate search of `src/csr` and `src/lib` found no runtime references to the three composition modules or to the RSC directory. The source observations are:

| Entry                  | Initial local static composition modules    | Conditional composition import |
| ---------------------- | ------------------------------------------- | ------------------------------ |
| `src/rsc/index.ts`     | `in-composed-ast.ts`, `node-document-id.ts` | `composed-ast.ts`              |
| `src/csr/index.ts`     | None                                        | None                           |
| `src/csr/serialize.ts` | None                                        | None                           |

`evaluate.tsx:41` is the only engine load in the normal RSC dispatcher and is conditional on a composed route. `node-document-id.ts` has lazy WeakMap allocation; the marker map is initialized when the wrapper is constructed, even when a subsequently disabled registration never composes. `unified` is in runtime dependencies at `^11.0.5`; the lockfile resolves `11.0.5`. No additional direct clone dependency was introduced.

This verifies the source design, not emitted chunks or tree shaking. An application using the normal RSC evaluator can still emit a lazy engine chunk; a runtime flag does not prove dead-code elimination. Webpack/Turbopack build graphs and actual runtime loading need independent evidence. The manifest in this archive does not declare `sideEffects: false`; do not claim a property it does not contain or add it without a separate verified reason.

## 10. Isolated performance and memory observations

These are assembly-only measurements using actual `assemble`, synthetic pre-reconciled records, minimal source positions, one heading per document and two child occurrences at each nonleaf. They exclude MDX parsing, ordinary compilation, capture, reconciliation, Unified, module execution and React rendering. Five warm-ups and 25 measured calls per row, no beta.4 comparison, shared virtual CPU environment. Values are milliseconds; report only the final probe run.

| Documents | Occurrences | Median |     Q1 |     Q3 |
| --------: | ----------: | -----: | -----: | -----: |
|         1 |           1 |  0.020 |  0.019 |  0.023 |
|         4 |          15 |  0.504 |  0.355 |  0.669 |
|         7 |         127 |  2.566 |  1.342 |  4.948 |
|        10 |        1023 | 14.779 | 12.989 | 16.817 |

This confirms that occurrence expansion has a nonzero, growing cost, but is not suitable for comparison with MR18C end-to-end measurements on an Intel Mac. Realistic document workloads, inactive-path comparison and full stage timings remain open. Do not optimize based on these isolated samples alone.

Forced-GC isolated observation: 24 short-lived assembled trees and one heading per tree were referenced weakly, while retaining only 24 small summary objects. After six asynchronous GC turns, 46/48 weak references cleared. This is consistent with weak associations not retaining the bulk of trees; the two uncleared references do not establish a leak. It is not an evaluate-result/function-cache retention test and cannot certify integrated memory behavior.

## 11. Test quality and validation gates

The new file includes 23 substantial cases covering routing, native merging intent, inactive behavior, root-only operation, props, authored children, late rewrites, identity, detached data, unsafe values, budgets, replacement VFiles, scope aliases and concurrency. The existing exact public export-list assertion was reported as updated to include the two approved exports. The archive includes 38 spec files, but no fresh test execution is claimed.

Additional focused checks recommended:

1. Real MDX pipeline test for E1, including an unused raw document and an ordinary child error preceding an observer issue.
2. Real classic-runtime raw-child composition fixture for E2.
3. Attachment-time options snapshots (T1), without changing native merge semantics.
4. Actual published beta.4 packed comparisons for inactive RSC and MRF paths, including active registry getter/child ordering and compiled bytes.
5. Runtime package and Webpack/Turbopack graph inspection; actual cold and warmed evaluation timing on the supported Node versions, representative document sizes, and retained-result GC tests.

Coverage scope note: `vite.config.js` uses `coverage.include: ["src/**/*.ts"]`. This pattern does not explicitly include TSX evaluator files. The reported four 100% coverage figures should not be interpreted as measured line/branch coverage of every TSX production file. This appears to be the existing configuration, not a reason to change Vitest versions or coverage thresholds during this audit.

## 12. Severity and recommended disposition

| Finding                                                               | Severity                                                                | Evidence                                                                 | Disposition                                                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| E1 unguarded recma clone snapshots                                    | Medium, potentially higher if ordinary errors change in actual pipeline | Isolated actual observer reproduction; real compiler propagation pending | Focused integrated verification; minimal correction if confirmed |
| E2 classic lowering not recognized                                    | Medium                                                                  | Source and synthetic ESTree                                              | Verify real case; choose documented boundary or small support    |
| T1 duplicate-option test uses shared references                       | Low                                                                     | Actual test source                                                       | Strengthen invocation-time assertion                             |
| Global WeakMap first identity for externally reused object            | Accepted edge limitation                                                | Source                                                                   | No new architecture unless real usage demonstrates need          |
| Duplicate anchors for repeated modules / normalized prefix collisions | Accepted limitation                                                     | Approved contract                                                        | Companion integration documentation                              |
| Full independent runtime/performance/bundle checks unavailable        | Verification blocker, not production defect                             | Environment and missing artifacts                                        | Complete on supported local environment                          |

No critical production defect has been demonstrated in a real installed MDX pipeline during this source audit. Do not promote synthetic probes to integrated PASS or FAIL claims. The approved architecture stands. Recommend retaining MR18D and performing a small targeted MR18E closure rather than reopening MR18 research or implementing speculative optimizations.

## 13. Reproduction and handoff

The included dependency-free-runtime source probe requires a local TypeScript installation (it may be the project's existing devDependency). From the source root:

```sh
NODE_PATH="$PWD/node_modules:$(npm root -g)" node --expose-gc \
  archive/mr18-probes/mr18e/mr18e-source-probes.cjs "$PWD"
```

The captured run is included alongside the probe. The script reads the source and transpiles selected modules in memory, exposing private helpers only within its own probe. It does not edit production source or perform real Unified or VFile work.

On the maintainer's existing fully installed worktree, run the normal quality gates with a supported Node version:

```sh
npm run test-coverage
npx tsc --noEmit
npm run lint
npx prettier --check .
git diff --check
```

The packed runtime comparison and real bundle measurements require the actual baseline and installed dependencies; reuse the existing ignored MR18D packed-smoke fixture and authorized consumer infrastructure rather than inventing a new environment. Compare the published beta.4 package with the current packed candidate. Do not publish the candidate under beta.4.

Next.js integration, browser streaming/hydration, and published remark-flexible-toc/rehype-flexible-slug interoperability remain MR18F, after MR18E acceptance. No changes to companion packages are needed for this source audit.
