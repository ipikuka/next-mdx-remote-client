# NMRC experimental worktree — project instructions

## Authorization and hard boundaries

This repository is the existing linked worktree `next-mdx-remote-client-experimental`, branch `experimental`, package `next-mdx-remote-client@3.1.0-beta.0`. Do not create another worktree or switch branches. The maintainer authorizes writes only in these two real directories:

1. This worktree root (resolve via `pwd -P` and `git rev-parse --show-toplevel`).
2. Its sibling `../nmrc-module-resolution`, for the consumer/test application and local package tarballs. Creating this directory is authorized if it does not exist. Do not replace an existing directory or follow a symlink outside either root.

Read access outside these roots is allowed when needed. Do not write, move, delete, install, format, generate, or redirect output to any other project or user/system directory. Never touch the other three NMRC branches/worktrees, their files, or shared Git refs/config. Do not request permission to bypass the sandbox to do so. Codex's own designated session/log/cache/temp files may be maintained by Codex itself. Keep project-specific npm caches, browser downloads, test outputs and temporary project artifacts within the authorized roots where practical. Do not change global npm/Codex/VS Code configuration, global packages, shell profiles, credentials, or Git config. No broad permission escalation. Ask for narrowly scoped network approval when necessary; if execution would write elsewhere, stop or redirect the output/cache into an authorized root.

Before edits, confirm branch, physical root, package version, linked worktree, git status and diff. Verify consumer root is the expected sibling, not a symlink. Read the existing repo-level instructions and preserve stricter restrictions. Do not discard existing edits. Git is read-only for the agent by default: no `git add`, commit, stash, checkout, reset, clean, fetch that mutates refs, push, tag, branch creation/deletion or worktree operations. The maintainer commits and manages versions. Provide an English Conventional Commit suggestion for each validated stage. Do not publish or change publish workflows/dist-tags. Use `npm pack` only; avoid global installs.

## Project scope and workflow

Read `archive/nmrc-module-resolution-handoff/CURRENT-SPEC.md`, `ROADMAP.md`, `RESEARCH-INDEX.md` and `STATUS.md` first. Use the project skill `nmrc-module-resolution` for each implementation stage. These current documents supersede conflicting historical research; original ZIPs are evidence, not patches to apply to this repo. MR4A is user-validated GREEN. Start at MR4B, not MR4A, and never rerun the bootstrap script. Work in small reviewed stages; do not skip ahead before maintainer acceptance. Explain decisions in Turkish, write code, tests, comments and engineering docs in English. Keep progress concise and report real commands/results, blockers and remaining risks. Update STATUS.md after each stage (if sandbox permits; do not escalate to write protected agent instructions). No false PASS claims.

## Stable isolation and engineering rules

- Stable `/rsc`, `/csr`, `/serialize`, root and `/utils` exports, source files, tests, workflows, and behavior must stay unchanged. `src/experimental/` contains independent copied implementation; duplication is intentional. No shared runtime/compiler/core refactor. Existing type-only MDX JSX augmentation re-export from MR4A is the sole accepted internal sharing exception.
- Only additive experimental files and tests, necessary package/build metadata, and later limited experimental README additions. Package version remains `3.1.0-beta.0` unless maintainer says otherwise. Do not upgrade Vitest or change existing test assertions, fixtures, or configuration to make tests pass. Preserve 100% type coverage, strict checks (do not enable skipLibCheck), ESM conventions, license headers, current build/lint scripts.
- Initial public feature: optional `modules`, preloaded namespaces only, synchronous static resolution, no native fallback, no module/result cache, no loaders or resolver callback, no extra serialize option. Preserve authored await and established error handling. Compiler-only internal Unified plugins; no AST tools in client bundle.
- Tests in the consumer must install the real locally packed NMRC tarball, not reimplement NMRC or use source aliases. Do not add `@next/mdx` to NMRC or the first consumer phase. Prefer latest stable framework features for experimental consumers, verified at time of installation, without legacy compatibility work. Use real browser/build tests for bundler claims.
- No new dependency without a concrete need and disclosure; do not change stable dependency versions or baseline lock unnecessarily. Treat MDX as trusted executable code, never as a sandbox.

## Context and Token Efficiency

Maintain high reasoning quality while minimizing unnecessary token consumption.

- Read only the files relevant to the current task.
- Do not repeatedly scan the entire repository.
- Consult archived research and PoC files only when necessary.
- Reuse established architectural decisions instead of reconsidering them without new evidence.
- Prefer targeted searches and focused file reads.
- Avoid dumping entire files, large diffs, generated artifacts, lockfiles, or dependency trees into the conversation.
- Keep successful test output concise. Inspect detailed logs only when failures occur.
- Run targeted tests during implementation and full regression tests at milestone completion.
- Avoid unnecessary subagents, repeated tool calls, and redundant verification.
- Keep progress updates and final responses concise.
- Update STATUS.md at each completed milestone.
- Stop at the requested milestone boundary.
- Never sacrifice correctness, type safety, test coverage, or architectural integrity to save tokens.

## Proportional Engineering

Apply these principles in every subsequent stage.

- Match the depth of analysis, implementation and validation to the complexity and risk of the work.
- Keep routine operations such as copying files, running `npm pack` and installing dependencies simple. Use the verification required by the task and its risks.
- Reserve deep reasoning for complex architecture, algorithms, compiler, runtime and lifecycle problems.
- Reuse successful, accepted checks and decisions. Revisit them only when new evidence or a changed requirement gives a concrete reason.
- When production code is unchanged, run only the regression checks justified by the current task.
- Use straightforward terminal commands when they are sufficient. Create temporary scripts or test infrastructure only when the work requires them.
- Perform file-by-file comparisons, checksum verification and integrity checks only when a concrete problem, risk or task requirement calls for them.
- Favor direct implementations and avoid unnecessary abstractions, overengineering and defensive code.
- Remove temporary development tools once their purpose is fulfilled.
- Keep reports concise, clear and focused on outcomes.
- Preserve production code quality, type safety and required test coverage while using context and tokens efficiently.

## Milestone Reporting

At the end of each implementation milestone, explicitly report:

- Implementation status: COMPLETE, INCOMPLETE, or BLOCKED.
- Validation status: GREEN, PARTIAL, or FAILED.
- Remaining problems and their causes.
- Whether the milestone is ready for acceptance and commit.
- Suggested commit message, if ready.
- Next milestone.
- Expected action from the user.

Do not leave the expected user action implicit. Keep the report concise and communicate in Turkish.
