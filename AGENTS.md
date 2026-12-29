# NMRC experimental worktree — project instructions

## Authorization and hard boundaries

This repository is the existing linked worktree `next-mdx-remote-client-experimental`, branch `experimental`, package `next-mdx-remote-client`, version `3.1.0-beta.N` (see `package.json`). Do not create another worktree or switch branches. The maintainer authorizes writes only in these two real directories:

1. This worktree root (resolve via `pwd -P` and `git rev-parse --show-toplevel`).
2. Its sibling `../nmrc-module-resolution`, for the consumer/test application and local package tarballs. Creating this directory is authorized if it does not exist. Do not replace an existing directory or follow a symlink outside either root.

Read access outside these roots is allowed when needed. Do not write, move, delete, install, format, generate, or redirect output to any other project or user/system directory. Never touch the other three NMRC branches/worktrees, their files, or shared Git refs/config. Do not request permission to bypass the sandbox to do so.

Codex's own designated session/log/cache/temp files may be maintained by Codex itself. Keep project-specific npm caches, browser downloads, test outputs and temporary project artifacts within the authorized roots where practical.

Do not change global npm/Codex/VS Code configuration, global packages, shell profiles, credentials, or Git config. No broad permission escalation.

Before edits, confirm branch, physical root, package version, linked worktree, git status and diff. Verify consumer root is the expected sibling, not a symlink. Read the existing repo-level instructions and preserve stricter restrictions. Do not discard existing edits.

Keep these preflight checks concise. Reuse verified environment facts within the same session when they remain valid. Repeat checks when relevant state may have changed, without weakening authorization or safety boundaries.

Git is read-only for the agent by default: no `git add`, commit, stash, checkout, reset, clean, fetch that mutates refs, push, tag, branch creation/deletion or worktree operations.

The maintainer commits and manages versions. Provide an English Conventional Commit suggestion for each validated implementation stage. Do not publish or change publish workflows/dist-tags. Use `npm pack` only when packaging is required; avoid global installs.

## Pre-authorized local development and validation

The maintainer explicitly authorizes the following routine operations within the authorized project roots without additional maintainer confirmation:

Starting, restarting and stopping consumer development, preview and production servers.

Binding consumer servers to any available local port or local network interface, including localhost, IPv4, IPv6 and wildcard addresses when necessary. Prefer loopback addresses for ordinary local validation.

Running consumer production builds using Turbopack, Webpack, Vite or other configured bundlers.

Starting the child processes, worker processes, worker threads and local IPC mechanisms required by development servers, production servers, builds and tests.

Launching Chrome, Chromium or Playwright in headed or headless mode to validate development and production interfaces.

Accessing locally hosted consumer applications through HTTP, HTTPS, WebSocket or browser automation.

Creating screenshots, browser reports, build outputs, logs and temporary validation artifacts within the authorized roots or designated tool runtime directories.

Terminating only the server, browser and worker processes started for the current task.

These operations are already approved by the maintainer. Do not request redundant confirmation for them, including repeated execution when required by the current milestone.

These permissions do not authorize public deployment, external network access, credential access, firewall changes, modification of unrelated processes or writes outside the authorized roots.

Respect the actual sandbox and approval policy. If sandbox-level approval is technically required, request only the narrowly scoped permission needed for the pre-authorized operation. Reuse existing approved command rules where applicable.

Ask for narrowly scoped network approval for operations outside the pre-authorized scope when necessary. If execution would write elsewhere, stop or redirect the output/cache into an authorized root.

## Project scope and workflow

The authoritative project documents are:

- `docs/experimental/module-resolution/CURRENT-SPEC.md`
- `docs/experimental/module-resolution/ROADMAP.md`
- `docs/experimental/module-resolution/RESEARCH-INDEX.md`
- `docs/experimental/module-resolution/STATUS.md`

Read these documents when establishing project context. Use the project skill `nmrc-beta-development` (`.agents/skills/nmrc-beta-development/SKILL.md`; `.claude/skills/nmrc-beta-development` is a symlink to its folder) for each implementation stage.

Once context is established, reuse it within the same session. Refresh relevant sections when documents change, when context is compacted, or when information is missing or uncertain. Do not repeatedly read all unchanged documents at every milestone.

These current documents supersede conflicting historical research. Original ZIPs and archived PoCs are evidence, not patches to apply to this repository.

Continue from the latest maintainer-accepted milestone and follow the current ROADMAP.md and STATUS.md. Never restart completed stages.

Work in small reviewed stages. Do not skip ahead before maintainer acceptance. Follow the requested milestone scope and acceptance criteria.

Explain decisions in Turkish. Write code, tests, comments, commit suggestions and engineering documentation in English.

Keep progress concise and report actual commands, results, blockers and remaining risks. No false PASS claims.

Update STATUS.md after each completed stage. Update CURRENT-SPEC.md and ROADMAP.md only when accepted decisions or milestone changes require it. Modify only the relevant sections.

Do not escalate permissions to write protected agent instructions.

## Compatibility and engineering rules

- v3.0.0 is the compatibility baseline. Without the new options, `/rsc`, `/csr`, `/serialize`, root and `/utils` behave as in 3.0.0, except for changes that the maintainer accepted and CURRENT-SPEC.md records. Do not add or remove entry points, or change workflows, without approval.
- The features are integrated in `src/`; there is no `src/experimental/`. The standard, MRF, SCF and SICF paths are separate implementations, and their limited duplication is intentional. Do not merge them into a common framework.
- Limit changes to the source files, tests, documentation and package/build metadata that the task needs.
- The maintainer changes the package version. Do not change it.
- Do not upgrade Vitest or change existing test assertions, fixtures or configuration merely to make tests pass.
- Preserve 100% type coverage, strict TypeScript checks, ESM conventions, license headers and current build/lint scripts. Do not enable `skipLibCheck`.
- Preserve the accepted public API and the module resolution and source composition contracts documented in CURRENT-SPEC.md.
- `modules` accepts only module namespaces, in RSC and CSR. Raw MDX source strings go to `sources`, in `evaluate`, `MDXRemote` and `serialize`.
- Preserve synchronous static registry resolution, module namespace identity, authored await behavior and established error handling.
- Preserve invocation-local MDX preparation, shared dependency identity, document-specific baseUrl, static dependency discovery and cycle detection.
- In RSC, an import that is not registered is loaded natively, unless `disableNativeImportFallback` or `disableImports` is set. `serialize` and CSR never use native imports.
- No global module/result cache, general-purpose module loaders, resolver callbacks or additional serialization options unless explicitly approved by the maintainer.
- Compiler-only internal Unified plugins; no AST tools or compiler infrastructure in the client bundle.
- Consumer tests must install the real locally packed NMRC tarball, not reimplement NMRC or use source aliases.
- `@next/mdx` and `@mdx-js/loader` may be used in authorized consumer compatibility experiments, but must not become NMRC dependencies.
- Prefer latest stable framework features for the consumer applications, verified when installation or compatibility requires it, without unrelated legacy compatibility work.
- Use real browser/build tests for bundler claims.
- No new dependency without a concrete need and disclosure. Do not change stable dependency versions or baseline lockfiles unnecessarily.
- Treat MDX as trusted executable code, never as a sandbox.

## Context and Token Efficiency

Maintain high reasoning quality while minimizing unnecessary context consumption, tool output and repeated work.

### Context management

- Read only the files and sections relevant to the current task.
- Prefer targeted searches and focused file reads over broad repository scans.
- Do not repeatedly scan the entire repository or reread unchanged files within the same task or session.
- Reuse information already established in the conversation, tool results and current project documents when it remains valid.
- Consult archived research, original ZIPs and PoC files only when needed to resolve a concrete question.
- Reuse accepted architectural decisions instead of reconsidering them without new evidence or changed requirements.
- Do not re-investigate completed milestones unless a regression, inconsistency or new requirement provides a concrete reason.
- Avoid dumping entire files, large diffs, generated artifacts, lockfiles, dependency trees or extensive directory listings into the conversation.
- Retrieve only the relevant portions of large files and command outputs.
- Prefer established current project documentation over reconstructing historical context from archived research.

### Tool and output efficiency

- Avoid unnecessary tool calls, repeated commands, subagents and duplicated investigations.
- Combine related read-only checks or routine operations when safe and practical.
- Use straightforward terminal commands instead of creating temporary scripts for simple operations.
- Keep successful command and test output concise. Prefer meaningful summaries, exit codes, test counts and coverage results.
- Inspect detailed logs, stack traces and diffs only when required for implementation, diagnosis or verification.
- Avoid repeatedly displaying successful output that has already been inspected.
- If a command fails, investigate the actual failure before rerunning it.
- Do not rerun an unchanged failed command without a concrete reason.
- Never hide failures, ignore exit codes, or report unverified results as successful.

### Scope discipline

- Complete the requested task, not adjacent tasks that might also be useful.
- Do not perform speculative research, unrelated cleanup, opportunistic refactoring or additional improvements without authorization.
- Do not expand a small implementation task into a general architecture investigation.
- Do not invent additional acceptance criteria unless a concrete correctness, security or regression risk requires them.
- When a task is explicitly limited to research, review or architectural evaluation, do not modify production code, install dependencies, create tarballs or run unrelated regression tests.
- When the requested milestone and its acceptance criteria are satisfied, stop. Do not continue with optional verification or the next milestone.
- Keep progress updates, explanations and final reports concise. Avoid repeating unchanged project history or accepted decisions.

Never sacrifice correctness, type safety, security, test coverage or architectural integrity to save tokens.

## Proportional Engineering

Apply these principles in every subsequent stage.

### Analysis and implementation

- Match the depth of analysis, implementation and validation to the complexity and risk of the work.
- Reserve deep technical investigation for architecture, algorithms, compiler transformations, runtime behavior, concurrency, lifecycle, security and other genuinely complex problems.
- Keep routine operations such as copying files, running `npm pack`, installing dependencies and updating documentation simple.
- Favor direct implementations using existing mechanisms.
- Avoid unnecessary abstractions, overengineering, speculative extensibility and redundant defensive code.
- Reuse proven implementation patterns and accepted architectural decisions.
- Create temporary scripts or test infrastructure only when the work genuinely requires them.
- Remove temporary development tools and artifacts once their purpose is fulfilled.

### Proportional validation

Select validation according to what actually changed and the associated regression risk.

**Production implementation changes**

- Run targeted tests during implementation.
- At milestone completion, run the required production quality gates: build, TypeScript checks, ESLint, full regression suite and 100% type coverage.
- Add focused regression tests for new behavior and confirmed bugs.
- Preserve all required existing tests and quality standards.
- If a production change affects bundler integration or consumer behavior, validate the relevant real consumer scenarios.

**Consumer-only changes**

- Run the relevant consumer TypeScript, build and browser checks.
- Validate development and production environments when the claim depends on both.
- Do not rerun NMRC's full regression suite when NMRC production code and its relevant configuration are unchanged.
- Do not rebuild or repack NMRC unless a new package artifact is actually required.

**Test-only changes**

- Run the affected tests and broader regression checks when shared fixtures, configuration or test infrastructure introduce wider risk.
- Do not automatically repeat unrelated consumer builds or packaging operations.

**Documentation-only changes**

- Review the changed documentation for accuracy and consistency.
- Do not run production builds, full regression suites, browser tests or packaging merely because documentation changed.

**Research and architecture-only tasks**

- Use existing implementation evidence and previously validated results.
- Perform new experiments or validation only when explicitly requested or necessary to resolve a material technical uncertainty.
- Do not repeat previous experiments merely to reconfirm accepted findings.

### Reuse of validation results

- Reuse successful, accepted checks when the relevant code, configuration and environment remain unchanged.
- Do not repeat successful validation without a relevant subsequent change or concrete reason.
- If a subsequent change invalidates a previous result, rerun the affected checks.
- Perform file-by-file comparisons, checksum verification, tarball inspections and integrity checks only when a concrete problem, risk or task requirement calls for them.
- Do not create custom verification scripts for routine operations when existing commands and tests are sufficient.

These rules reduce unnecessary validation, not required validation. Explicit maintainer requirements and mandatory quality gates take precedence over token efficiency.

## Documentation and Context Continuity

Keep project documentation sufficient for reliable continuation without unnecessarily expanding it.

- CURRENT-SPEC.md records accepted technical contracts and architectural decisions.
- ROADMAP.md records planned stages, scope and milestone boundaries.
- STATUS.md records current progress, validation outcomes, unresolved issues and the next milestone.
- RESEARCH-INDEX.md identifies relevant historical evidence.

Avoid duplicating the same extensive explanation across multiple documents.

Record new decisions and findings in their appropriate location. Update only affected sections and preserve unrelated content.

Keep documentation factual, concise and actionable.

If context has been compacted or a new session has started, reconstruct the necessary working context from these documents and the project instructions. Do not replay completed investigations or validations merely to restore context.

Do not initiate context compaction or change the selected model or reasoning configuration on behalf of the maintainer.

- When an accepted decision supersedes an existing instruction, update or remove the obsolete instruction in the affected authoritative documents.
- Do not merely append new decisions while leaving conflicting or outdated instructions in place.
- Keep authoritative documents mutually consistent without performing a full documentation audit at every milestone.

## Milestone Reporting

At the end of each implementation milestone, explicitly report:

- Implementation status: COMPLETE, INCOMPLETE or BLOCKED.
- Validation status: GREEN, PARTIAL or FAILED.
- Relevant validation commands and actual results.
- Remaining problems and their causes, if any.
- Whether the milestone is ready for acceptance and commit.
- Suggested English Conventional Commit message, if ready.
- Next milestone.
- Expected action from the user.

For research-only or architecture-only milestones, report the findings, recommendation, unresolved questions and required maintainer decision instead of implying that implementation or validation was performed.

Do not repeat lengthy command output, full implementation details, previously accepted decisions or unrelated project history.

Do not leave the expected user action implicit.

Keep the report concise and communicate in Turkish.

Stop at the requested milestone boundary.

Remove temporary development tools and artifacts once their purpose is fulfilled.
