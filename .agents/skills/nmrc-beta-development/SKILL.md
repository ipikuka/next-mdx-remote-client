---
name: nmrc-beta-development
description: Develop, fix, test, document and prepare beta releases of next-mdx-remote-client (NMRC) on the `experimental` branch. Use for work on evaluate, serialize, hydrate, MDXRemote or MDXClient, module resolution (MRF, `modules`), source composition (SCF and SICF, `sources`), composed AST (CAST), plugin utilities, compile errors, the consumer applications, the guides and the release notes.
---

# NMRC beta development

NMRC 3.1.0 is developed as `3.1.0-beta.N` on the branch `experimental`. The features are integrated in `src/`; there is no separate experimental implementation. `AGENTS.md` has the write boundary, the Git policy and the reporting rules. This skill describes how a change is made.

## 1. Get the context

Read the parts that the task needs, in `docs/development/`:

| File                | Content                                                                      |
| ------------------- | ---------------------------------------------------------------------------- |
| `STATUS.md`         | The latest milestones at the top, their checks, and what is open             |
| `CURRENT-SPEC.md`   | The accepted behavior. Do not change it without a decision of the maintainer |
| `ROADMAP.md`        | The list of milestones (`MR…`)                                               |
| `RESEARCH-INDEX.md` | Old evidence. Use it only for a concrete question                            |

Check the branch, the version and `git status`. The code is the truth if a document differs from it; report the difference.

## 2. Know the terms and the code

| Term                              | Enabled by                                                    | Code                                           |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------- |
| MRF, module resolution            | `modules`; `enableModuleResolution` in `serialize`            | `src/lib/mrf/`, `src/{rsc,csr}/*-with-mrf.*`   |
| SCF, source composition           | `sources`, compiled once per document                         | `src/lib/scf/`, `src/{rsc,csr}/*-with-scf.*`   |
| SICF, source instance composition | `sources` with `sourcesCompilation: "compile-per-occurrence"` | `src/lib/sicf/`, `src/{rsc,csr}/*-with-sicf.*` |
| CAST, composed AST                | `operateInComposedAst`, `operateOnlyInComposedAst`            | `src/lib/cast/`                                |

- `src/rsc/` has `evaluate` and `MDXRemote` (App Router). `src/csr/` has `serialize`, `hydrate` and `MDXClient` (Pages Router).
- Native imports exist only in `evaluate`. `serialize` has none.
- A fix in one path often applies to others. Check `evaluate` and `serialize`, both values of `sourcesCompilation`, and the path without `modules` and `sources`.

## 3. Make the change

1. **Reproduce first.** For a reported bug, write a small script or test that fails, and compare with 3.0.0 if the behavior is older than 3.1.0.
2. **Ask before a new behavior.** Explain the problem with an example, propose one solution, and wait for the decision. Work on one topic at a time.
3. Add the failing regression test, then the smallest fix that follows the existing style.
4. Put the test in `tests/mrf/`, `tests/scf/`, `tests/sicf/` or `tests/cast/` if it belongs to one feature, otherwise directly in `tests/`. The tests of 3.0.0 stay directly in `tests/`, so that they are easy to compare.
5. Do not change an existing expectation without approval.
6. Keep these rules:
   - Without the new options, a project works as with 3.0.0.
   - The compiler and Node.js built-ins stay out of the client bundle.
   - No new dependency, option or cache without approval.

## 4. Check it

Use a Node.js version that `engines` in `package.json` allows. Run heavy checks one after another, not at the same time: on a busy machine, tests time out.

```bash
npm run build                                # also checks 100% type coverage
npx tsc --noEmit
npx eslint .
npx prettier --check .
npx vitest run --coverage --maxWorkers=3     # 100% coverage
```

- Run `npm run build` before anything that uses `dist`. `.npmrc` disables the `pretest` script.
- **React 18:** `npm run test:react18` creates a Git worktree, so it is for the maintainer. Otherwise, run its steps in a temporary copy.
- **Consumer:** if the change affects Next.js, bundling or page props, test it in `../../nmrc-projects/nmrc-module-resolution/apps/`. Pack with `npm pack` into `../../nmrc-projects/nmrc-module-resolution/artifacts/` under a new file name, such as `…-beta.21-mr56.tgz`, and install that file. Never use a source alias. After the publication, switch to the published package.
- For a change in documentation only, check the facts and Prettier.

Report what did not run, too.

## 5. Document it

- Public behavior: `README.md`, `docs/module-resolution.md`, `docs/module-resolution-webpack.md`, `docs/source-composition.md`, `docs/source-instance-composition.md`, and the migration guides in `docs/`. Write simple English with complete examples that you have run.
- `CURRENT-SPEC.md` for changed behavior, `ROADMAP.md` for a new row, and `STATUS.md` for the milestone and its checks.

## 6. Hand it over

1. Give a commit message in English: one imperative line, with `(docs)` at the end if only documentation changed. The maintainer commits.
2. For a beta, write the release note for users: what to check in their code, what is new, what is fixed, with short examples and no internal names such as `MR56`.
3. The maintainer changes the version, tags and publishes a GitHub prerelease. `.github/workflows/publish.yml` then publishes to npm. A new version can take some minutes to appear.
4. After the publication, check the version, `gitHead` and dist-tags on npm, and update `STATUS.md` and `ROADMAP.md`.
