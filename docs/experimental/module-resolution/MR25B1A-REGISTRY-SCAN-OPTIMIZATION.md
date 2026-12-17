# MR25B.1a — Registry conflict scan optimization

## Scope and baseline

The maintainer requested only the first optimization identified in MR25B.1. The published `v3.1.0-beta.5` GitHub tag, `experimental` head and npm `gitHead` all resolve to `5f531192343775aa51ef9841dfb742d0c3d7c573`. The implementation and tests start from that GitHub source archive. The comparison baseline is the published npm tarball, not a reimplementation.

## Contract

- For ordinary registries, check own string keys of `modules` against `sources`. An omitted source registry skips conflict detection. A conflict-free evaluation does not enumerate the raw source registry.
- On a conflict, keep the original source-order diagnostic, including non-enumerable keys. Neither registry's values are read. Inherited and symbol keys retain their existing semantics.
- Proxy registries retain the original source-side scan, including the existing compatibility guarantee for module proxies whose `ownKeys` trap throws. `node:util`'s `types.isProxy` is used only in the RSC evaluator; the compiler already depends on `node:util`. No new npm dependency or public API is introduced.
- The normal non-conflict scan changes from O(S) to O(M), where S and M are own source and module string key counts. A conflict takes O(M + S) in the worst case. JavaScript has no inexpensive general-purpose own-property count for choosing the smaller registry without enumeration. This change favors the expected SCF workload (many raw sources, few preloaded namespaces); the opposite registry shape can regress.

## Performance

Node 24.24.0/Linux x64/React 19.3.1; paired beta.5/candidate production evaluations with alternating order, ten warm-up pairs and 31 measured pairs per cell. Registries are created outside the timed section. `evaluate()` is timed, errors and identical `<h1>Root</h1>` HTML are checked outside the timed section. Both MRF and SCF are enabled, no CAST transformer registered. Warm medians in milliseconds:

| Source count | Module registry     | Published beta.5 | Candidate |
| -----------: | ------------------- | ---------------: | --------: |
|            0 | omitted             |             0.53 |      0.52 |
|            0 | empty               |             0.61 |      0.65 |
|            0 | one unrelated entry |             0.50 |      0.47 |
|      100,000 | omitted             |            41.71 |      0.56 |
|      100,000 | empty               |            42.65 |      0.46 |
|      100,000 | one unrelated entry |            35.75 |      0.43 |

Reverse workload, 100,000 unrelated module entries:

| Source registry     | Published beta.5 | Candidate |
| ------------------- | ---------------: | --------: |
| omitted             |             0.61 |      0.78 |
| empty               |             0.54 |     42.63 |
| one unrelated entry |             0.48 |     42.26 |

These are focused microbenchmarks, not end-to-end Next.js performance claims. Large module registries paired with explicit small source registries remain a trade-off; no adaptive registry policy or cache is introduced.

## Verification

- Targeted tests: 23/23 (SCF activation and MRF preparation). The original three no-source-enumeration tests failed on beta.5 before the fix. Existing module proxy coverage is unchanged.
- Six regression cases added: omitted, empty and small disjoint module registries; source proxy fallback; omitted sources; and stable first-conflict order/inherited module keys.
- Full React 19 suite: 42 files, 512 tests passed; 100% V8 statements, branches, functions and lines.
- Production build and type coverage: 100% (4,676/4,676); strict TypeScript, ESLint and focused Prettier check passed. `npm pack --ignore-scripts --pack-destination ./dist --json` succeeded.
- Compared with the published tarball, only the RSC source-composition evaluator's compiled JS and source/declaration maps changed. Package metadata, dependencies, other production JS and public declaration shapes are unchanged. No published version, Git ref or lockfile changed.
- The React 18/Node 22 matrix and Next.js consumer builds were not repeated in this narrowly scoped change.

MR25B.1a is ready for maintainer review. Clone validation, provenance WeakMaps and consumer integration are out of scope.
