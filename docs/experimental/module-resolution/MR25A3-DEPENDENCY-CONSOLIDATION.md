# MR25A.3 — Dependency and declaration consolidation

## Changes

- Use the maintainer's supplied `3.1.0-beta.4` manifest. Move `unified: "^11.0.5"` from regular dependencies to development and peer dependencies. Keep all other manifest values, including package version and dependency ranges.
- The published `mdast-util-compose@1.1.0` and `hast-util-compose@1.0.0` both export their upstream `Root` aliases and declare their corresponding AST type packages. Import those aliases directly in NMRC's compiler and CAST code. Derive root content types from the root children's element types. No direct `@types/mdast` or `@types/hast` dependency and no copied AST declarations.
- Replace four values used only as types (`convert`, `reverse`, `asyncConvert`, `callbackConvert`) with type aliases while preserving all MR25A.1 negative type assertions. Apply the repository's Prettier configuration.
- No runtime changes, new package, public API changes, or version changes.

## Declaration and dependency verification

Inspection of emitted declarations reachable from every package export found no direct imports of unowned AST packages. The Unified types remain reachable through the wrapper API, so a peer declaration is appropriate. The compiler-only ESTree imports and MDX augmentation are not required by the packed public declaration graph. No additional dependency is needed for the npm development workflow. A fully unhoisted source-development installation is not claimed.

There are no direct runtime imports of Unified in the emitted NMRC code. Both the MDX compiler and the transformer execution utility depend on Unified, so it remains present transitively.

A fresh pnpm isolated consumer installed the actual packed NMRC package, React and its type packages. It did not add Unified, mdast, hast, or their type packages as root dependencies. With normal hidden hoisting, public hoisting disabled, strict TypeScript and `skipLibCheck: false`, the root, CSR, serialize, RSC, and utils exports typechecked using both NodeNext and bundler resolution.

With `hoist: false`, the upstream `@mdx-js/mdx@3.1.1/lib/core.d.ts` cannot resolve its own import from `mdast`: that package omits `@types/mdast` from its direct dependencies. Adding a direct AST type dependency to NMRC would not fix that upstream package's isolated dependency declaration. No upstream patch, consumer hoisting workaround, or new dependency is added to this deliverable.

## Verification and application

Validation uses a reconstructed MR25A.1 source snapshot, the maintainer's manifest, Node 24.24.0 and TypeScript 6.0.3. The maintainer-reported earlier fixture and formatting corrections were restored in the scratch baseline. Obsolete archived source files already relocated in earlier milestones were omitted from the scratch build. These unrelated corrections and obsolete files are not included in the deliverable.

- `npm run build`: passed; type coverage 100%.
- `tsc --noEmit`: passed.
- `npm run lint`: passed, including all four formerly reported unused-value errors.
- `npm run test-coverage`: 42 test files, 506 tests passed; statements, branches, functions, and lines all 100%.
- Packed isolated consumer: passed under the conditions above.
- React 18.3.0 and 18.3.1: separate scratch runs of the build, React 18 TypeScript configuration and coverage suite passed. Each ran 40 test files and 471 tests, with all four V8 metrics and type coverage at 100%. The Git-worktree-based matrix script itself was not run because the maintainer's Git checkout is not available.

The ZIP contains only changed project-relative files. The current local lockfile was not supplied, so it is intentionally excluded. Apply the files and run `npm install` to update the existing lockfile, then rerun the maintainer's build, TypeScript, lint, coverage, and React 18 gates before committing. MR25B remains pending.
