# Source Instance Composition Feature (SICF)

The **Source Instance Composition Feature (SICF)** is an opt-in alternative to the [Source Composition Feature (SCF)](source-composition.md). Use SICF when you want ordinary remark and rehype plugins to process independent static occurrences of reusable raw MDX sources.

Supply `sources` and set `sourcesCompilation: "compile-per-occurrence"` in `evaluate` or `MDXRemote`, or in `serialize` for the [Pages Router](#use-sicf-in-the-pages-router). Both features use the same `sources` registry; the default value, `"compile-once"`, selects SCF. SICF does not require `modules`. Optional Composed AST (CAST) processing is enabled by using a [CAST wrapper](#composed-ast-processing).

The option requires `sources`. An empty registry, `sources: {}`, is enough, so the same code also works for an article without partials; see [an empty registry](source-composition.md#an-empty-registry).

## SCF versus SICF

| Feature | SCF | SICF |
| --- | --- | --- |
| Compilation | Once per canonical source | Once per eligible static source occurrence |
| Module namespace | Shared per canonical source | Separate per eligible source instance |
| Source registry | `sources` | `sources` |
| Module resolution | MRF infrastructure | MRF infrastructure |
| Ordinary plugins | Run per source | Run per instance |
| Source instances | No | Yes |
| CAST required | No | No |

Choose SCF for shared module identity and fewer compilations, especially if the same source is reused many times and occurrence-specific transformations are not needed. Choose SICF for independent static source instances, ordinary instance-aware transformations, and occurrence-aware CAST. Each eligible occurrence has its own compilation, even without CAST or an instance-aware plugin. Both features support optional composed AST analysis. The ordinary module-only imports described below are not static source occurrences. Preloaded and native modules keep their normal module semantics.

## Reuse the same raw source

```tsx
import { evaluate } from "next-mdx-remote-client/rsc";

const baseUrl = "https://content.example/article.mdx";
const sources = {
  "https://content.example/Note.mdx": "## Note\n\nReusable content.",
};

const source = `
import Note from "./Note.mdx";

# Article

<Note />

<Note />
`;

const { content, error } = await evaluate({
  source,
  options: {
    sources,
    sourcesCompilation: "compile-per-occurrence",
    mdxOptions: { baseUrl },
  },
});

if (error) throw error;
```

The root and both Note instances are compiled and executed separately. Each instance receives its own ordinary compilation pipeline. The original source URL and source-relative import resolution remain unchanged. Raw source text can be reused; compiled module namespaces are not shared between eligible occurrences.

## Source instances

Import `getSourceInstance` and, optionally, the `SourceInstance` type from `next-mdx-remote-client/rsc`. `getSourceInstanceId(target)` is a shortcut for `getSourceInstance(target)?.instanceId`.

```ts
interface SourceInstance {
  readonly sourceId: string;
  readonly instanceId: string;
  readonly parent?: SourceInstance;
}
```

The accessor accepts an ordinary or composed AST node or an ordinary VFile and returns the immutable instance it belongs to, or `undefined`. For the example above, the root has no instance, and the Note instances have the same `sourceId` but different `instanceId` values: `"note"` and `"note-1"`.

The instance ID uses a readable basename of the original source key, not the import binding. The first occurrence is unnumbered; additional occurrences use an increasing suffix (`note`, `note-1`, `note-2`). Counters are shared throughout one evaluation, including nested sources, and reset on the next evaluation. The `parent` descriptor preserves the composition hierarchy independently of the name.

For example:

| Source occurrence | `instanceId` | Parent occurrence |
| --- | --- | --- |
| Introduction.mdx | `introduction` | — |
| Note.mdx | `note` | `introduction` |
| Disclaimer.mdx | `disclaimer` | — |
| Note.mdx | `note-1` | `disclaimer` |
| Disclaimer.mdx | `disclaimer-1` | — |
| Note.mdx | `note-2` | `disclaimer-1` |

For URLs, the basename is derived from the pathname (without query or fragment); for bare keys, it is derived from the last nonempty path segment. The name is URI-decoded when possible, stripped of a final `.md` or `.mdx`, lowercased and normalized to letters, marks, numbers, underscores and hyphens. An empty normalized name becomes `source`. Different canonical keys with the same normalized name share the naming sequence; suffixes already used by another source name are skipped. The original `sourceId` is never changed.

Reached eligible instances are compiled depth-first in the order of the final ordinary HAST use-sites, even when the imports are declared in a different order. Their module namespaces are then executed in the original static dependency order. As a result, compile-time plugin and raw getter timing may differ from module execution order; a compilation failure in a reached source instance can prevent earlier namespaces from executing. Module-only dependencies without an instance retain their normal preparation at execution time. Instance IDs are deterministic for an unchanged static composition but may change when the document or its plugins change. They are evaluation-local identifiers, not persistent anchor names, global document identifiers or a prescribed HTML ID format.

Instance information is associated before ordinary remark and rehype transformers execute. It is not inserted into AST metadata, VFile data, scope, or HTML. A node that a plugin adds to an ordinary tree later belongs to the instance of its document; `getSourceInstance(file)` gives the same instance for a node that is not in the tree yet. A node and its VFile refer to the same descriptor. The root and module-only branches have no instance. Composed snapshots preserve the same immutable descriptors; new nodes created by composed transformers have no instance. The initial composed analysis VFile has no instance. `getSourceId()` returns `instance.sourceId` for SICF nodes, so a document-prefix callback written for SCF keeps working after switching to SICF, but it cannot tell the uses apart; use `getSourceInstance()` for that.

### Give generated heading IDs an occurrence-specific prefix

The existing [rehype-flexible-slug](https://github.com/ipikuka/rehype-flexible-slug) supports a function prefix. No adjustment to the plugin itself is required:

```tsx
import { evaluate, getSourceInstance } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const instance = getSourceInstance(node);
    return instance ? `${instance.instanceId}-` : "";
  },
};

const { content, error } = await evaluate({
  source,
  options: {
    sources,
    sourcesCompilation: "compile-per-occurrence",
    mdxOptions: {
      baseUrl,
      rehypePlugins: [[rehypeFlexibleSlug, slugOptions]],
    },
  },
});
```

For the two static Note occurrences, this policy generates `note-note` and `note-1-note` while retaining the root heading ID. NMRC itself neither generates nor rewrites heading IDs. The callback can use the source ID, occurrence ID or parent descriptor to define another policy. Existing explicit IDs, local references, footnotes, arbitrary runtime rendering and collisions introduced by other plugins are application concerns; SICF does not guarantee global DOM-ID uniqueness.

#### Occurrence IDs and persistent links

A generated prefix using `instanceId` distinguishes instances in the current static composition. It is not a stable permalink. Inserting an earlier occurrence, even inside another partial, may renumber later occurrences:

| Existing heading | Before inserting an earlier Note | After insertion |
| --- | --- | --- |
| First Note | `note-note` | `note-1-note` |
| Second Note | `note-1-note` | `note-2-note` |

An external link to the previous ID may then point to another heading or no longer resolve. The `parent` chain can express a hierarchical prefix, but parent and child occurrence IDs still use the same evaluation-local naming scheme. A parent-chain prefix is therefore not a guarantee of anchor stability.

If public bookmarks or externally published anchors must remain stable across edits, design and maintain an explicit application-level ID policy independent of allocation order, ensuring those IDs are unique across rendered occurrences. SICF does not reserve author-specified occurrence names or promise stable automatic suffixes.

For your own plugin, use the VFile context when inspecting both existing and newly created nodes:

```ts
import { getSourceInstance } from "next-mdx-remote-client/rsc";
import type { Root } from "mdast";
import type { Plugin } from "unified";

const remarkInspectInstance: Plugin<[], Root> = () => (tree, file) => {
  const instance = getSourceInstance(file);
  // Apply your ordinary transformation using the current instance.
};
```

## Composed AST processing

Use CAST with SICF through the same `operateInComposedAst` and `operateOnlyInComposedAst` wrappers as SCF. CAST is still optional and analysis-only.

### SCF CAST versus SICF CAST

| Feature | SCF CAST | SICF CAST |
| --- | --- | --- |
| Snapshot identity | Source ID | Occurrence ID |
| Repeated source | Clone of the same compiled document snapshot | Independently compiled document snapshot |
| Provenance | `getSourceId()` | `getSourceInstance()` |
| Composed MDAST | Yes | Yes |
| Composed HAST | Yes | Yes |
| Composed plugin execution | `unified-ast-transform` | `unified-ast-transform` |
| Mutation projection into rendering | No | No |

Both modes capture final ordinary AST snapshots only for the stages with active composed plugins. In SICF, the snapshots are keyed by the actual occurrence IDs allocated during ordinary compilation. Every composed source node retains its original immutable instance descriptor, including its parent. Root nodes have no instance; an ordinary node created by a plugin can acquire the containing document's instance in the composed snapshot, but a node newly created by a composed transformer does not automatically acquire one.

### Collect a TOC from independently instantiated sources

Use [rehype-flexible-slug](https://github.com/ipikuka/rehype-flexible-slug) in ordinary rehype to assign heading IDs, then [rehype-flexible-toc](https://github.com/ipikuka/rehype-flexible-toc) in composed HAST to collect the actual IDs. No changes to either plugin are needed.

```tsx
import {
  evaluate,
  getSourceInstance,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";

const { content, scope, error } = await evaluate({
  source,
  options: {
    sources,
    sourcesCompilation: "compile-per-occurrence",
    vfileDataIntoScope: "toc",
    mdxOptions: {
      baseUrl,
      rehypePlugins: [
        [rehypeFlexibleSlug, {
          prefix(node) {
            const instance = getSourceInstance(node);
            return instance ? `${instance.instanceId}-` : "";
          },
        }],
        operateOnlyInComposedAst(rehypeFlexibleToc),
      ],
    },
  },
});

if (error) throw error;
// scope.toc contains TOC entries for the static composed document.
```

The composed HAST preserves the actual heading IDs produced in each ordinary instance, such as `note-note` and `note-1-note`. The TOC uses those IDs rather than regenerating them. Explicit/custom IDs and dynamic React render multiplicity are still application concerns.

A composed `remark-flexible-toc` with an occurrence-based prefix can also produce matching hrefs if generated slugs happen to agree with ordinary rehype IDs. However, a single composed slugger and independent ordinary sluggers can still disagree when prefixes or slugified heading texts collide, or when later plugins change heading IDs. Prefer composed HAST for TOCs that must reflect actual heading IDs. If collecting a TOC at the remark stage instead, assign explicit IDs in ordinary remark through `node.data.hProperties.id` and preserve them during subsequent transformations. See [why collect the TOC from HAST?](source-composition.md#why-collect-the-toc-from-hast).

### Stage boundaries

- Composed MDAST and HAST are independent analysis trees; mutations affect later composed transformers of the same stage, not executable output or the other AST.
- The final ordinary HAST determines which source instances are compiled. Composed HAST expands the exact reached use-sites; generated private import aliases are not exposed in analysis snapshots.
- Composed MDAST expands an earlier static flow use-site only when it maps unambiguously to a reached final HAST occurrence with the same canonical source binding. Ordinary rehype may delete, reorder, add, clone or rebind JSX. Surviving references retain their real occurrence identities, while removed, replaced or ambiguous earlier sites stay opaque. A new HAST-only site appears only in composed HAST. The original JSX ordering of each snapshot is preserved.
- For composed remark, SICF records the MDAST-to-HAST flow use-site relationship at MDX lowering. It preserves custom remark-rehype handlers; a single corresponding flow node can be linked, but array/removed/non-flow outputs are not guessed. It inserts no zone nodes or metadata markers.
- ESM is removed from detached analysis snapshots. Preloaded/native modules, module-only raw source branches without an instance and ineligible JSX remain opaque. No extra source compilation or dynamic render simulation is performed.
- Plugins run with the same [CAST transformer contract](source-composition.md#composed-ast-cast) as SCF: context-independent same-type transformers, registration order, remark before rehype, and the final analysis VFile's data and messages committed to the root. Selected analysis data enters the root scope after child namespace execution and before root execution; it does not retroactively change child scope.
- The two composition utilities enforce their existing clone and expansion safeguards. No composed ESTree stage is provided.

## Use SICF in the Pages Router

`serialize` accepts `sources` and `sourcesCompilation: "compile-per-occurrence"` as well. Everything in [Use SCF in the Pages Router](source-composition.md#use-scf-in-the-pages-router) also applies to SICF: how to register sources, supply `modules`, change the `scope` and keep client references stable. This section covers what is specific to SICF.

The following page repeats a partial and links to each occurrence from a table of contents. Import `getSourceInstance` from `next-mdx-remote-client/serialize`; it is the same function as in `/rsc`.

```tsx
// pages/article.tsx
import type { GetServerSideProps } from "next";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";
import rehypeFlexibleToc, { type TocItem } from "rehype-flexible-toc";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import {
  getSourceInstance,
  operateOnlyInComposedAst,
  serialize,
} from "next-mdx-remote-client/serialize";

type Scope = { toc: TocItem[] };
type Props = Pick<MDXClientProps, "compiledSource" | "frontmatter"> & { scope: Scope };

const source = `
import Note from "./Note.mdx";

# Article

<Note />

<Note />
`;

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const instance = getSourceInstance(node);
    return instance ? `${instance.instanceId}-` : "";
  },
};

export const getServerSideProps: GetServerSideProps<Props> = async () => {
  const result = await serialize<Record<string, unknown>, Scope>({
    source,
    options: {
      sources: {
        "https://content.example/Note.mdx": "## Note\n\nReusable content.",
      },
      sourcesCompilation: "compile-per-occurrence",
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://content.example/article.mdx",
        rehypePlugins: [
          [rehypeFlexibleSlug, slugOptions],
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return { props: { compiledSource, frontmatter, scope } };
};

export default function Article({ scope, ...props }: Props) {
  return (
    <>
      <nav>
        {scope.toc.map(({ href, value }) => (
          <a key={href} href={href}>
            {value}
          </a>
        ))}
      </nav>
      <MDXClient {...props} scope={scope} />
    </>
  );
}
```

The two notes get the IDs `note-note` and `note-1-note`, and the links point to them. The client code is the same as for SCF. Instances, instance IDs, limits and module semantics are the same as in RSC, with one difference in timing: every reached raw source is compiled in `serialize`, including sources imported only for their exports, so their compilation errors are always reported there.

### Payload size

`compiledSource` contains every occurrence separately, so each repeated use makes the page data larger. In one sample with three partials of about 2 KB, each used twice, `compiledSource` was about 23 KB with SCF and 45 KB with SICF before compression. Compression removes much of the repetition. Use SCF unless the occurrences need their own identity, for example for unique heading IDs.

## Static occurrence and module semantics

An eligible site is a childless MDX JSX flow element in the final ordinary HAST whose simple component name matches a top-level default import (including `import { default as Note }`) from an own key of the raw `sources` registry. Eligibility is determined after ordinary rehype transformations. SICF does not evaluate JSX expressions or predict React's render multiplicity.

| Import or usage | Behavior |
| --- | --- |
| First eligible use of a raw key in a parent | Uses the original canonical import binding and an instance |
| Additional eligible use of that raw key in the same parent | Separate compiled instance with a private binding and its own instance ID |
| Raw key used in another parent instance | Independent local namespace |
| Raw module imported only for exports, layout, side effects or noneligible usages | One conventional namespace per key in that parent, without an instance, including its dependency subtree |
| Authored named/default import or dynamic import of a locally prepared raw key | The canonical namespace in the same parent; the first eligible instance if present |
| Dynamic-only raw dependency not prepared in that parent | An error, even if another parent prepared that source |
| Preloaded or native module | Existing MRF behavior |

Inline JSX, JSX with authored children, namespace/member JSX, JSX inside JavaScript expressions, and layout invocation do not create independent instances. These usages use ordinary module semantics rather than creating instances; an instance-based prefix may consequently be empty or shared. For example, `{items.map(item => <Note key={item.id} />)}` can still render the same compiled component multiple times. If a parent uses both static occurrences and noneligible runtime references, an authored reference can render the first canonical instance again. Layouts and custom wrappers can also affect actual render multiplicity. No runtime render interception or ID rewriting is performed.

SICF preserves the SCF source-key/base-URL rules, raw registry format policy, inherited root scope, per-document frontmatter and ordinary compiler options. `modules` is optional, as in SCF; when you supply it, keep `modules` and `sources` disjoint. In RSC, an import that is in neither registry is loaded natively, unless `disableNativeImportFallback: true` is set; existing `disableImports` restrictions still apply. For native imports from root or nested raw sources, see [native imports in production](module-resolution.md#native-imports-in-production). Generated instance bindings are private and cannot be retrieved through authored dynamic imports. They are not user-addressable registry keys.

## Raw-source discovery and production validation

The [SCF raw-source discovery examples](source-composition.md#discover-reusable-sources-automatically) also apply to SICF: use the same raw `sources` registry and add `sourcesCompilation: "compile-per-occurrence"`.

The [beta.6 production audit](source-composition.md#production-validation) verified SICF with manual and bundler-discovered sources under both Turbopack and Webpack. The nested Note fixture produced distinct IDs (`note-heading-for-note` and `note-1-heading-for-note`) and matching TOC targets without changes to the companion plugins. Ordinary instances without CAST and static occurrence semantics were additionally checked through Node SSR. A subsequent beta.6 [native import audit](module-resolution.md#native-imports-in-production) verified the expected successful and failed standalone imports under both bundlers, with and without explicit file tracing includes. Deployment files and runtime-relative URLs remain application responsibilities.

### Compilation cost

SICF compiles the article plus every source instance. SCF compiles the article plus every distinct document. The difference therefore depends on how often the same document is repeated:

- **Each document used once:** both compile the same number of documents. SICF was 4–16% slower.
- **The same document repeated:** each extra use of a document of about 2 KB added about 4 ms with SICF and almost nothing with SCF. With ten uses, SICF took about 9 times as long as SCF.

These are medians of `evaluate` without CAST, measured with beta.7 on one Intel laptop with Node.js 24. Treat them as relative guidance, because the actual times depend on your documents, plugins and server.

## Limits and compatibility

Every evaluation may compile up to 256 raw source instances (the root does not count), with a maximum source dependency depth of 100 (root depth 0). Module-only raw dependencies also count. Cycles are detected along the active chain of canonical source keys; sibling repetitions and diamond graphs are valid. Exceeding a limit returns an evaluation error, not partially rendered content. These are internal safeguards, not public options or bounds on arbitrary plugin execution, source size or rendering.

SICF is selected in `evaluate`, `MDXRemote` or `serialize`. The client entry points need no option for it. SCF and SICF support the same CAST wrappers. Setting `sourcesCompilation` without `sources`, or to an unknown value, is a configuration error.

MDX is trusted executable code. SICF does not sandbox content, plugins, scope or imported modules.
