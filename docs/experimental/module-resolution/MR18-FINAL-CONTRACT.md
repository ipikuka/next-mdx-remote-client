# MR18 — Composed AST: Final Architecture Contract

**Status:** Approved by the maintainer  
**Reference baseline:** next-mdx-remote-client v3.1.0-beta.4  
**Research:** MR18A, MR18B, MR18C  
**Selected architecture:** Mutable Static Content Analysis AST

This contract supersedes all conflicting architectural and public API proposals from the preceding MR18 research phases.

## 1. Purpose

Composed AST provides a unified, mutable analysis tree representing the statically discoverable content of independently compiled raw MDX documents.

Its primary use cases include:

- Table of contents generation.
- Heading outline extraction.
- Reading time and word count.
- Search indexing.
- Link and image inventories.
- Footnote and reference analysis.
- Glossary and abbreviation extraction.
- General document-wide metadata generation.
- Custom structural analysis.

Composed AST is a **Static Content Analysis AST**, not a Render AST.

It does not attempt to reproduce the complete React rendering tree or evaluate arbitrary JavaScript.

## 2. Architectural principles

- Preserve the existing MDX compilation and module resolution architecture.
- Compile each reached raw MDX document once.
- Execute each reached raw MDX module once.
- Preserve independent module identities and lexical scopes.
- Preserve existing child compilation and execution order.
- Preserve existing scope inheritance.
- Preserve existing module resolution semantics.
- Perform composition only when explicitly requested.
- Keep the architecture generic and independent of individual remark or rehype plugins.
- Prefer existing platform capabilities over custom infrastructure.
- Avoid speculative abstractions for unsupported edge cases.

## 3. Public API

The approved public identifiers are:

```ts
inComposedAst;
enableComposedAst;
getNodeDocumentId;
```

Use camelCase acronym conventions in source code and public identifiers.

The initial public API is RSC-only.

### Composition activation

```ts
enableComposedAst?: boolean;
```

The default is disabled.

### Plugin wrapper

```ts
type ComposedAstOptions = {
  target?: "only-composed-ast";
};
```

Usage:

```ts
inComposedAst(plugin);
```

Or:

```ts
inComposedAst(plugin, {
  target: "only-composed-ast",
});
```

Do not introduce additional target values or a separate composed plugin list.

Preserve Unified plugin parameter types and standard tuple syntax.

## 4. Plugin execution targets

| Registration                                             | Ordinary AST | Composed AST |
| -------------------------------------------------------- | ------------ | ------------ |
| `plugin`                                                 | Yes          | No           |
| `inComposedAst(plugin)`                                  | Yes          | Yes          |
| `inComposedAst(plugin, {})`                              | Yes          | Yes          |
| `inComposedAst(plugin, { target: "only-composed-ast" })` | No           | Yes          |

Default-target wrappers preserve the plugin's original position in the ordinary plugin pipeline.

Each processor receives the original plugin identities and associated options.

Each phase preserves its relative plugin ordering.

For example:

```ts
remarkPlugins: [
  pluginA,
  inComposedAst(pluginB),
  pluginC,
  inComposedAst(pluginD, {
    target: "only-composed-ast",
  }),
];
```

Ordinary processing:

```text
A → B → C
```

Composed processing:

```text
B → D
```

This preserves ordinary plugin dependencies.

## 5. Unified registration semantics

NMRC is responsible for routing plugin registrations to their intended processors.

Unified remains responsible for:

- Plugin attachment.
- Plugin identity handling.
- Duplicate registrations.
- Plugin options merging.
- Transformer execution.
- Processor-local state.

Do not introduce a custom options merge engine.

Do not indiscriminately deep-clone plugin options.

Preserve externally owned references, such as `tocRef`, whenever possible.

Rare duplicate-registration cases must not introduce unnecessary complexity into the normal evaluation path.

Any unavoidable option-sharing behavior must be tested and documented.

Default-target plugins can execute transformations twice: once on an ordinary document AST and again on the composed AST.

Non-idempotent transformations are an intentional consequence of dual-target execution.

NMRC must not attempt to make third-party plugins idempotent.

## 6. Activation contract

| enableComposedAst | Active wrapped plugins | Behavior                                |
| ----------------- | ---------------------- | --------------------------------------- |
| Omitted or false  | None                   | Existing evaluation behavior            |
| Omitted or false  | Present                | Configuration error                     |
| true              | None                   | Existing evaluation without composition |
| true              | Present                | Composed AST processing                 |

Use an actionable diagnostic:

```text
[composed ast in mdx] Using inComposedAst() requires enableComposedAst to be set to true.
```

Preserve the verified Unified activation and disabled-registration semantics.

Do not silently ignore active wrappers in unsupported processing pipelines.

Without active wrapped plugins, do not load the composition engine or perform AST capture, cloning, provenance registration or composed processing.

## 7. Composition lifecycle

The existing evaluation flow remains authoritative.

1. Validate composed AST configuration.
2. Determine ordinary and composed plugin registrations.
3. Compile the root document using its ordinary pipeline.
4. Capture the transformed document mdast.
5. Apply ordinary root VFile metadata.
6. Preserve the existing pre-registry scope snapshot.
7. Prepare reached raw MDX dependencies using the existing resolver.
8. Capture each reached raw document during its existing compilation.
9. Execute child modules in their existing order.
10. Construct the composed AST.
11. Execute one composed Unified processor.
12. Commit produced metadata to the original root VFile.
13. Inject selected composed metadata into the root runtime scope.
14. Execute the root module.

Do not introduce a second compiler, resolver or evaluation pipeline.

Root-only composition must also work without a modules registry.

## 8. Composed tree structure

The composed AST is a genuine mutable mdast with a single root.

Reached raw MDX documents are expanded at their supported JSX usage locations.

Composition follows JSX occurrence order, not import declaration order.

For example:

```mdx
import Intro from "./Intro.mdx";
import Details from "./Details.mdx";

# Article

<Intro />

## Main content

<Details />
```

Conceptual composed tree:

```text
root
├── heading: Article
├── heading: Introduction
├── paragraph: Introduction content
├── heading: Main content
├── heading: Details
└── paragraph: Details content
```

Do not introduce nested root nodes.

Do not introduce package-specific document wrapper nodes.

Preserve ordinary AST structure and child ordering.

## 9. Static composition grammar

Expand statically identifiable raw MDX default component usages, including:

- Direct default imports.
- Aliased default imports.
- Nested raw MDX usages.
- Repeated component occurrences.
- Supported usages inside existing AST containers.
- Direct flow JSX usages containing props but no authored children.

For example:

```mdx
<Intro />

<Intro author="Talat" />

<Intro version={version} />
```

Props must not be evaluated.

Their presence alone must not prevent expansion of otherwise statically identifiable document content.

Validate this behavior against existing compiler provenance and actual prepared module bindings.

An imported document that is never used does not contribute content to the composed AST, even if its module is compiled and executed.

Only actually reached and prepared raw MDX modules are eligible for expansion.

## 10. Opaque content

Preserve unsupported or ambiguous content as existing AST nodes.

Examples include:

- Arbitrary JavaScript expressions.
- Conditional component rendering.
- Runtime loops.
- Dynamic component selection.
- Unsupported named component usages.
- Namespace member expressions.
- Precompiled components.
- Native components.
- Ambiguous bindings after compiler transformations.

An opaque node is retained rather than expanded.

Its existing authored AST children must remain available to analysis plugins.

Do not evaluate JavaScript to determine rendered content.

Do not substitute authored JSX children into `props.children` expressions.

Do not simulate React component behavior.

Unsupported static expansion must not interfere with ordinary executable compilation or rendering.

## 11. Compiler reconciliation

Use the existing compiler stages and module resolution evidence:

```text
MDX source
    ↓
Ordinary remark processing
    ↓
mdast capture
    ↓
Ordinary rehype processing
    ↓
JSX usage reconciliation
    ↓
Ordinary recma processing
    ↓
Final dependency information
    ↓
Compiled JavaScript
```

Reuse existing rehype and recma provenance mechanisms wherever appropriate.

When downstream compiler transformations make an expansion ambiguous, leave the affected usage opaque.

Do not introduce full-program semantic analysis.

Do not prohibit arbitrary user rehype or recma plugins.

Do not introduce two-pass compilation.

## 12. Standard Markdown nodes

NMRC must not implement special composition semantics for ordinary Markdown nodes.

Preserve and copy nodes such as:

- `heading`
- `paragraph`
- `text`
- `link`
- `image`
- `definition`
- `linkReference`
- `imageReference`
- `footnoteDefinition`
- `footnoteReference`
- `list`
- `listItem`
- `blockquote`
- `table`
- `strong`
- `emphasis`
- `delete`
- `code`
- `inlineCode`
- Extension-specific nodes

Their interpretation belongs to the relevant plugins.

NMRC must not:

- Generate heading IDs.
- Generate TOCs.
- Renumber footnotes.
- Rewrite reference identifiers.
- Resolve abbreviation definitions.
- Merge citation namespaces.
- Rewrite relative links.
- Calculate reading time.
- Count words.

Preserve document identity so that specialized plugins can implement their own policies.

## 13. Mutable analysis semantics

The composed AST is fully mutable.

Composed plugins may:

- Modify node properties.
- Modify node data.
- Insert nodes.
- Remove nodes.
- Replace nodes.
- Reorder nodes.
- Return a replacement tree.

Subsequent composed plugins observe previous transformations.

Composed AST mutations must not affect:

- Original executable document ASTs.
- Compiled JavaScript.
- Module namespaces.
- Module execution.
- Rendered HTML.

No executable mutation projection is performed.

## 14. AST cloning

Prefer native `structuredClone`.

NMRC's supported Node.js versions already provide this capability.

Do not add a third-party cloning dependency unless a demonstrated technical requirement makes it necessary.

Do not develop a general-purpose custom deep-cloning library.

Preserve isolation between:

- Executable document ASTs.
- Captured document ASTs.
- Composed AST occurrences.
- Concurrent evaluations.

Use minimal safety validation where necessary to reject data that cannot be safely cloned or would violate isolation.

Unsupported custom node data must produce an actionable error when the affected document is required by composition.

Do not attempt to support arbitrary JavaScript object semantics inside syntax trees.

Clone failures must not change existing child execution error precedence.

## 15. Minimal document provenance

The required public provenance capability is document identity.

```ts
getNodeDocumentId(node): string | undefined
```

Use a private WeakMap-based association.

The same document identity must be available from:

- Ordinary mdast nodes.
- Ordinary hast nodes.
- Composed mdast nodes.

Register composed copies with the identity of their originating document.

Ordinary document identity should be available before relevant user plugins execute.

Do not store provenance in `node.data` or `file.data`.

Provenance must not interfere with serialization, VFile metadata or scope injection.

The following are not required public API features:

- Original node indexes.
- Occurrence indexes.
- Occurrence paths.
- Import chains.
- Parent document identities.
- Custom provenance context objects.

Nodes without known provenance may return `undefined`.

The identity policy must reuse existing canonical module information and available root document identity.

## 16. Repeated occurrences

A raw MDX module can appear at multiple JSX usage locations.

For example:

```mdx
<Note />

<Note />

<Note />
```

The module remains independently compiled and executed once.

Its composed content appears three times through independent mutable copies.

Occurrence expansion must not create additional executable modules.

Repeated occurrences can share the same document identity.

Apply reasonable expansion safeguards to prevent pathological resource consumption.

Do not silently truncate the composed tree when an expansion limit is exceeded.

## 17. Root metadata contract

The composed processor receives a fresh analysis VFile with root-facing source information and a fresh metadata bag.

Ordinary metadata remains associated with the original document VFiles.

After successful composed processing, produced metadata is committed to the original root VFile.

The composed metadata is then available to the root runtime scope through the existing `vfileDataIntoScope` mechanism.

The following rules apply:

- Composed metadata is root-owned.
- Ordinary child scope inheritance remains unchanged.
- Composed metadata is not injected into already executed child modules.
- Composed values take precedence over ordinary values for colliding keys.
- Composed values take precedence when different metadata keys target the same scope alias.
- Unchanged ordinary metadata is not injected again.
- A deleted analysis-produced field does not delete an existing ordinary field.
- A failed composed processing phase does not commit its staged metadata.
- Existing scope setter behavior is preserved, including writes from both phases.

Do not introduce a separate public API for accessing ordinary VFile metadata from composed plugins.

Preserve existing root VFile identity and ordinary frontmatter behavior.

## 18. Independent ecosystem plugins

NMRC must not depend on or contain special handling for particular TOC or slugging packages.

### remark-flexible-toc

The maintainer has developed and published the dynamic prefix feature.

The prefix contract is:

```ts
prefix?: string | ((node: Heading) => string);
```

Existing string prefix behavior:

```ts
prefix + slugger.slug(value);
```

Function prefix behavior:

```ts
slugger.slug(prefix(node) + value);
```

Function-generated prefixes participate in normalization and duplicate slug handling.

Existing custom IDs bypass prefix and slug generation.

### rehype-flexible-slug

The independent package `rehype-flexible-slug@1.0.0` is published with a compatible prefix contract:

```ts
prefix?: string | ((node: Element) => string);
```

It will target ordinary HAST heading elements.

No special literal MDX JSX heading support is required.

Both packages remain independent of NMRC.

Do not introduce `slugGroup`, `sluggerScope` or package-specific composition integration.

## 19. Intended integration

```tsx
import type { Node } from "unist";

import { evaluate, inComposedAst, getNodeDocumentId } from "next-mdx-remote-client/rsc";

function getPrefix(node: Node): string {
  const documentId = getNodeDocumentId(node);

  return documentId ? createPrefixFromId(documentId) : "";
}

const result = await evaluate({
  source,
  options: {
    modules,
    enableComposedAst: true,
    mdxOptions: {
      remarkPlugins: [
        remarkGfm,
        [
          inComposedAst(remarkFlexibleToc, {
            target: "only-composed-ast",
          }),
          { prefix: getPrefix },
        ],
      ],
      rehypePlugins: [[rehypeFlexibleSlug, { prefix: getPrefix }], rehypeAutolinkHeadings],
    },
    vfileDataIntoScope: ["toc"],
  },
});
```

The prefix policy belongs to the application.

Heading IDs are generated during ordinary document compilation.

The composed TOC is generated during composed AST processing.

This is the intended integration contract, not an NMRC-specific requirement imposed on either plugin.

## 20. Explicit limitations

Composed AST does not guarantee an exact representation of runtime-rendered content.

In particular:

- JavaScript expressions remain unevaluated.
- Conditional and dynamic rendering remain outside static analysis.
- Authored children are not substituted into component implementations.
- Custom components may change rendered content.
- Composed transformations may intentionally differ from executable output.
- Independent document reference identifiers may collide.
- Different prefix inputs may normalize to the same slug.
- Repeated raw MDX component usages may render duplicate heading IDs.
- Global slug allocation may differ from independent document slug allocation in collision cases.

These limitations must be documented rather than hidden by increasingly complex runtime or compiler mechanisms.

## 21. Performance and isolation

Without active composed plugins, preserve the existing evaluation path as closely as possible.

Composition state must remain evaluation-local.

Do not retain composed trees or their provenance in the constructed function cache.

Preserve concurrent evaluation isolation.

The composed AST engine must remain outside CSR and unrelated serialization paths.

Validate production performance, memory retention and occurrence expansion costs.

## 22. Out of scope

The following are explicitly excluded from MR18:

- Compiler barriers.
- Suspended compilation.
- Two-pass compilation.
- Executable AST mutation projection.
- AST mutation tracking and diffing.
- Runtime render simulation.
- Arbitrary expression evaluation.
- Children substitution.
- Occurrence-specific executable modules.
- Runtime heading ID generation.
- Global reference rewriting.
- Custom Unified options merging.
- General-purpose cloning infrastructure.
- Comprehensive public provenance frameworks.

Potential future research must remain separate from the current feature.

## 23. Production acceptance criteria

Before release, validate:

- Existing beta.4 behavior without composition.
- Approved wrapper and activation semantics.
- Ordinary plugin ordering and dependencies.
- Mutable composed AST isolation.
- Static raw MDX expansion, including props.
- Existing module compilation and execution order.
- Root metadata and scope semantics.
- Document identity across mdast and hast.
- Native structured cloning and unsupported data handling.
- Concurrent evaluations.
- Function-cache compatibility.
- React 18 and React 19.
- Node.js 22 and 24.
- React Server Components.
- Next.js consumer integration.
- Streaming and hydration behavior.
- CSR dependency graph isolation.
- Existing test, build, lint and coverage requirements.

The exact implementation must remain minimal and consistent with existing NMRC architecture.

MR18C research findings establish feasibility but do not replace production regression tests.

## 24. Final architectural statement

NMRC composes document trees, not application behavior.

It provides a mutable static analysis tree, minimal document identity and root-owned metadata integration while preserving independent document compilation and module execution.

Content-specific interpretation remains the responsibility of ecosystem plugins.

Simplicity, compatibility and predictable execution take precedence over speculative completeness.
