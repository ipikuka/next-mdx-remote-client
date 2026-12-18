# SICF Core — implementation report

**Status:** implementation complete in an isolated copy of beta.5 plus the prior MR25B.1c changes; maintainer application and acceptance pending. No version or dependency change, commit, or publication. The stage does not add occurrence-aware CAST.

## Implementation

- `src/rsc/evaluate.tsx` explicitly dispatches to the lazy SICF evaluator, validates the mutually exclusive composition flags, and permits the existing raw `sources` registry with either feature. The missing-feature diagnostic now names both flags. The existing SCF evaluator, SCF preparation, CAST, MRF compiler and CSR runtime files are unchanged.
- `src/rsc/evaluate-with-source-instance-composition.tsx` independently manages raw text reuse, parent-local namespace registries, canonical base URLs, inherited root scope, per-document frontmatter, ordered static preparation, active canonical-key cycles and independent compilation limits.
- `src/lib/source-instance-composition/instance-plan.ts` discovers verified static childless flow JSX occurrences in the final ordinary HAST. It keeps the first local canonical binding and creates hygienic private ESM aliases only when additional occurrences need them. It protects generated aliases from late recma imports and final scope collisions. A shared eligible JSX node reference is rejected rather than silently misbinding two sites.
- `src/lib/source-instance-composition/source-zone.ts` stores a single immutable descriptor per eligible occurrence, associated with ordinary stage nodes and VFiles in a lazily allocated private WeakMap. `getSourceZone` is exported from RSC along with `SourceZone`. No AST or VFile data is modified for identity tracking.
- `src/lib/source-instance-composition/run-with-source-instances.ts` delegates namespace validation and function construction to existing MRF/runtime helpers while keeping private static instance keys separate from author-visible dynamic import resolution. Hybrid native fallback, registry-only lookup, and synchronous execution with disabled imports are preserved.
- The [public SICF guide](../../source-instance-composition.md) includes the requested SCF–SICF comparison, identity contract, actual slug-plugin example and limitations. The README and existing SCF guide explain the new alternative.
- Added 28 SICF regression tests and extended the existing exact public-export assertion with the new RSC accessor. No existing behavioral assertion was relaxed. Tests cover lazy activation, conflicting flags, aliases, dynamic isolation, native fallback, registry getter behavior, final HAST edits, ordinary node/file zones, concurrent evaluation, reused files, nested/base-URL behavior, scope/frontmatter, format policy and actual safeguards.

## Validation

Local environment: Node 24.24.0, React 19.3.1, @mdx-js/mdx 3.1.1.

| Check                      | Outcome                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run build`            | PASS — 5748/5748 type-coverage (100%)                                                                        |
| `tsc --noEmit`             | PASS — strict project type check                                                                             |
| `npm run lint`             | PASS                                                                                                         |
| `npm run test-coverage`    | PASS — 44 files, 541/541 tests                                                                               |
| V8 coverage                | 100% statements, branches, functions and lines                                                               |
| `npm pack`                 | PASS — actual beta.5 local tarball includes SICF implementation/declarations                                 |
| Packed consumer TypeScript | PASS — strict NodeNext and bundler module resolution, using actual installed declaration files               |
| Packed Node SSR            | PASS — public RSC export, actual rehype-flexible-slug source, diamond composition, native node:path fallback |

Packed SSR output from the real slug plugin (prefix derived from `getSourceZone(node)`):

```html
<h1 id="article">Article</h1>
<h2 id="1-1-note">Note</h2>
<h2 id="2-1-note">Note</h2>
native
```

The actual default boundary tests permit 256 raw-source compilations and depth 100, rejecting the next raw source before its getter runs. The budget counts conventional unzoned raw dependencies too. A repeated source getter is read once per invocation; module execution is independent per eligible occurrence. An authored computed dynamic import cannot address a generated private key, even with native fallback.

## Remaining scope

The qualification is **Core only**. React 18, installed Next.js Turbopack/Webpack production browsers, standalone deployment and realistic SICF performance/memory measurements were not rerun here. Dynamic render multiplicity, existing/custom IDs and plugin-defined reference policies are not automatically reconciled. Existing CAST remains SCF-only. Prior user-approved SCF/MRF validation evidence applies only to its original tested versions; this report does not claim a new consumer matrix.

Recommended commit message:

```text
feat(rsc): add source instance composition and ordinary composition zones
```
