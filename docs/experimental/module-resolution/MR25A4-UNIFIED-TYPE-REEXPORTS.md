# MR25A.4 — Unified type re-exports

## Changes

- Upgrade the existing runtime utility range to `unified-ast-transform@^1.1.0`. The maintainer published its four Unified type aliases: `Plugin`, `Pluggable`, `PluggableList`, and `Transformer`. Their generic parameters and constraints match the original types.
- Import these aliases from the utility in all eight production modules that previously imported types directly from Unified. Keep the original Unified imports in tests to check upstream plugin compatibility.
- Explicitly annotate the existing `routeComposedPlugins` return union. Otherwise TypeScript infers `import("unified").PluggableList` in the emitted declaration even after the source import has been redirected. Preserve the original return shape and all wrapper constraints.
- Remove Unified from `peerDependencies`. Keep its existing `^11.0.5` development dependency. No new package, new runtime dependency, release version change or public NMRC API change.

## Verification

Use the reconstructed MR25A.3 baseline accepted by the maintainer, Node 24.24.0, TypeScript 6.0.3 and the actual published `unified-ast-transform@1.1.0` package.

- All 39 emitted NMRC JavaScript files are byte-identical to MR25A.3. The utility's executable code is also unchanged, as checked by removing comments from its original and updated source.
- No direct Unified imports remain in NMRC production source or emitted JavaScript or declarations. The actual declaration traversal from the five package exports reaches 21 local declaration files; none directly imports Unified.
- `npm run build`: passed, type coverage 100% (4657/4657).
- `tsc --noEmit`: passed.
- `npm run lint`: passed.
- `npm run test-coverage`: 42 files, 506 tests passed; all four coverage metrics 100%.
- React 18.3.0 and 18.3.1: separate scratch runs of build, React 18 TypeScript check and coverage passed (40 files and 471 tests each; 100% type and V8 coverage). The maintainer's Git-based matrix script was not available.
- Packed pnpm isolated consumer: installed the actual tarball without root Unified or AST type dependencies, with automatic peer installation disabled, strict peer checks enabled, and no public hoisting. All five exports typechecked with both NodeNext and bundler resolution under strict TypeScript and `skipLibCheck: false`.

The strict no-hoist consumer still exposes the pre-existing `@mdx-js/mdx@3.1.1` omission: its own `lib/core.d.ts` imports `mdast` without declaring `@types/mdast` directly. As a diagnostic only, adding that missing dependency to MDX via a scratch pnpm package extension made both typechecks pass even with all hoisting disabled. No such extension or new dependency is shipped by NMRC.

Unified remains an indirect install dependency of the MDX compiler and the transformer utility. NMRC consumers do not need to declare or install Unified themselves for NMRC's public types.

## Application

The ZIP contains only changed project-relative files. It omits the maintainer's unshared lockfile; run `npm install` after applying the ZIP to update the existing lockfile. Rerun the existing checks before committing. MR25B is unchanged and remains pending.
