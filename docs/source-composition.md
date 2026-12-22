# Source Composition Feature in `next-mdx-remote-client`

Starting in v3.1.0, the **Source Composition Feature (SCF)** lets an MDX document import other MDX documents supplied as raw text. It is available in React Server Components through `evaluate` and `MDXRemote`, and in the Pages Router through `serialize` and the client APIs. The guide introduces SCF with React Server Components; see [Use SCF in the Pages Router](#use-scf-in-the-pages-router) for the other path.

The [Module Resolution Feature (MRF)](module-resolution.md) is separate. Use `modules` for namespaces that your application has already loaded, including precompiled or evaluated MDX. Use `sources` for raw MDX strings that NMRC should compile and evaluate as independent documents. Supplying `sources` enables SCF. To compile each use of a document separately, set `sourcesCompilation: "compile-per-occurrence"` as well; see the [SICF alternative](source-instance-composition.md).

> Execute only trusted MDX. Source composition and module resolution are not security sandboxes.

## Create and import reusable MDX documents

Suppose your project has the following files:

```text
content/
├── articles/
│   ├── article-1.mdx
│   └── article-2.mdx
└── partials/
    ├── Intro.mdx
    ├── Disclaimer.mdx
    └── Note.mdx
```

**`article-1.mdx`**

```mdx
import Intro from "../partials/Intro.mdx";
import Disclaimer from "../partials/Disclaimer.mdx";

# My first article

<Intro />

Article content.

<Disclaimer />
```

**`article-2.mdx`**

```mdx
import Intro from "../partials/Intro.mdx";

# My second article

<Intro />

This article shares the introduction.
```

**`Intro.mdx`**

```mdx
import Note from "./Note.mdx";

## Introduction

Welcome to the article.

Written by **{author}**.

<Note />
```

**`Disclaimer.mdx`**

```mdx
import Note from "./Note.mdx";

## Disclaimer

For reference only.

<Note />
```

**`Note.mdx`**

```mdx
**Please note:** {notice}
```

### Register raw MDX sources

Unlike the [two namespace registration approaches in the MRF guide](module-resolution.md#create-and-import-reusable-mdx-documents), SCF accepts the partials as raw source text and prepares the dependency graph automatically. This approach does not require `@next/mdx` or `mdx-components.tsx`. The shared component mapping and ordinary plugins used in that guide can also be used here.

For a local filesystem example:

```tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "../../../components/mdx";

const origin = "https://example.com/content/";

// In app/articles/[slug]/page.tsx
export async function Article() {
  const [source, introSource, disclaimerSource, noteSource] = await Promise.all(
    [
      "articles/article-1.mdx",
      "partials/Intro.mdx",
      "partials/Disclaimer.mdx",
      "partials/Note.mdx",
    ].map((path) => readFile(join(process.cwd(), "content", path), "utf8")),
  );

  const sources = {
    [new URL("partials/Intro.mdx", origin).href]: introSource,
    [new URL("partials/Disclaimer.mdx", origin).href]: disclaimerSource,
    [new URL("partials/Note.mdx", origin).href]: noteSource,
  };

  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        sources,
        scope: {
          author: "Alice",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl: new URL("articles/article-1.mdx", origin),
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug],
        },
      }}
    />
  );
}
```

The second article can use the same registry with its own source and `baseUrl`. Unlike the manually evaluated MRF example, `Disclaimer.mdx` is not prepared when only the introduction is imported.

A CMS or database can supply the same strings. The logical URLs are lookup keys; NMRC does not fetch them. With filesystem URLs, derive the root and child keys using `pathToFileURL()`.

### Document URL and registry keys

Relative and root-relative specifiers resolve against the importing document's `baseUrl`. Each reached URL-keyed child uses its own canonical URL. The root needs a valid base URL when a raw document is statically reached. Supply exact bare or alias keys when appropriate, for example `"shared-note"` or `"@/Intro"`; no `.mdx` suffix is required. Such keys do not encode a document location, so their child evaluation uses the configured root base for relative imports and `import.meta.url`. Prefer canonical URL keys for children in different directories. See [module specifiers and baseUrl](module-resolution.md#module-specifiers-and-baseurl).

### Independent compilation and execution

NMRC compiles and executes only raw documents reached through static dependencies, once per evaluation. Both partials above share one `Note.mdx` namespace. The component renders wherever it is used. A source that is not reached is not prepared. Circular dependencies report their chain of keys.

The ordinary `mdxOptions` plugin lists are inherited by reached raw documents; each is compiled with its own document base. A child keeps its own lexical variables, module namespace, exports, frontmatter, VFile and base URL. It receives an independent shallow copy of the final root scope, including selected ordinary root VFile metadata, before registry getters run. It also receives the root component mapping. Explicit props and component overrides continue to work through the compiled component. Child-local metadata is not injected back into the root scope. The root's returned `mod` contains its original compiled default component and named exports.

In this example, `author` and `notice` are available directly in child MDX expressions because SCF inherits the root scope. They do not need to be forwarded through component props. With the MRF precompiled approach, pass values through props; with the manually evaluated approach, explicitly supply each document's scope. Ordinary plugins still see one document at a time; only plugins with a CAST wrapper see the composed document.

A dynamic `import()` can reuse a source already prepared through a static dependency. A raw source reached only dynamically is not automatically prepared. Register a preloaded namespace through MRF instead when dynamic loading is needed.

## Enable SCF and MRF together

With `sources` alone, other imports use native JavaScript loading. If the server cannot load a module, the error names the import that is missing from `sources` and includes the native import error. To provide a dependency bundled with your application, supply `modules` as well:

```tsx
import * as DateFns from "date-fns";
import { evaluate } from "next-mdx-remote-client/rsc";

const result = await evaluate({
  source,
  options: {
    modules: { "date-fns": DateFns },
    sources,
    mdxOptions: { baseUrl },
  },
});
```

The SCF evaluator handles both registries. The same own specifier cannot appear in both. With `disableNativeImportFallback: true`, an import that is in neither registry is an error instead of a native import, also in the partials and also without `modules`. Existing `disableImports` restrictions still apply to surviving lookups. For production deployments with native imports, including from nested raw sources, see [native imports in production](module-resolution.md#native-imports-in-production).

The options follow these rules in `evaluate` and `MDXRemote`:

- `sources` enables SCF, and `modules` enables MRF. `undefined` is the same as omitting them.
- `sourcesCompilation` defaults to `"compile-once"`, which is SCF. `"compile-per-occurrence"` selects [SICF](source-instance-composition.md).
- `sourcesCompilation` or an active CAST wrapper without `sources` is an error.

The same rules apply to `serialize`, except that `enableModuleResolution: true` takes the place of `modules`, and [other imports have no native fallback there](#supply-packages-and-components-from-the-application).

## An empty registry

`sources: {}` enables SCF too. You do not need to write it yourself, but your code may return it. Suppose every article of a blog is rendered by the same code, which also builds a table of contents:

```tsx
// returns {} for an article that uses no partials
const sources = await getPartials(article);

const { content, scope } = await evaluate({
  source: article.source,
  options: {
    sources,
    vfileDataIntoScope: "toc",
    mdxOptions: {
      baseUrl: article.url,
      rehypePlugins: [rehypeFlexibleSlug, operateOnlyInComposedAst(rehypeFlexibleToc)],
    },
  },
});
```

An article without partials still gets its table of contents, made from its own headings. If an empty registry disabled SCF, `operateOnlyInComposedAst` would report an error for that article.

## Discover reusable sources automatically

Applications can construct `sources` at build time or obtain them from the filesystem, database or CMS. NMRC does not scan the filesystem or implement bundler glob APIs.

### Turbopack raw text

Use a query-scoped text rule and eager glob discovery. Register the returned raw strings in `sources`. This discovery pattern has been verified with the published beta.6 package in a Next.js 16.5.3 production application (see [production validation](#production-validation)).

```js
// next.config.mjs
export default {
  turbopack: {
    rules: {
      "*.mdx": {
        condition: { query: "?raw" },
        type: "text",
      },
    },
  },
};
```

```ts
// app/articles/[slug]/page.tsx
const partials = import.meta.glob<string>("../../../content/partials/**/*.mdx", {
  eager: true,
  import: "default",
  query: "?raw",
});

const moduleUrl = new URL(import.meta.url);
const sources = Object.fromEntries(
  Object.entries(partials).map(([path, raw]) => [new URL(path, moduleUrl).href, raw]),
);
```

Resolve the root document's base URL using the same URL layout. Discover image or other module namespaces separately and register them in `modules`. A raw file import is not a namespace registration. Scope eager discovery to reusable partials because every matched file may be included in the application build, even if a particular evaluation does not prepare it.

Keep raw and precompiled MDX handling separate. For the `import.meta.webpackContext` TypeScript declaration, see the [Webpack supplement](module-resolution-webpack.md#declare-the-typescript-api).

### Webpack raw text

Keep `Intro.mdx`, `Disclaimer.mdx`, and `Note.mdx` under `content/partials/`, as above. Configure Webpack to return the source of each MDX file in that directory. The context makes ordinary file requests, so each lookup already returns a string. The articles stay in `content/articles/` and the page still reads the requested article. [Webpack source assets](https://webpack.js.org/guides/asset-modules/#source-assets)

```js
// next.config.mjs
import { fileURLToPath } from "node:url";

const partialsDirectory = fileURLToPath(new URL("./content/partials/", import.meta.url));

export default {
  webpack(config) {
    config.module.rules.push({
      test: /\.mdx$/,
      include: partialsDirectory,
      type: "asset/source",
    });
    return config;
  },
};
```

At module scope in `app/articles/[slug]/page.tsx`, replace the partial glob with a context. The following code produces the same logical keys as manual registration.

```ts
const partials = import.meta.webpackContext("../../../content/partials", {
  recursive: true,
  regExp: /\.mdx$/,
  mode: "sync",
});

const sources = Object.fromEntries(
  partials.keys().map((path) => {
    const source = partials(path);
    if (typeof source !== "string") throw new TypeError(`Expected MDX text for ${path}`);
    return [new URL(path, "https://example.com/content/partials/").href, source] as const;
  }),
);
```

Pass the resulting `sources` in the options. If you also supply namespace entries, keep them separate in `modules`. This Webpack discovery pattern has also been verified in the same beta.6 production audit.

## Composed AST (CAST)

The composed tree is a **mutable static content-analysis AST**, not the render AST. SCF does not need CAST to render raw source components. Enable CAST only when you need analysis over the composed document: a table of contents, reading time, search indexing or other metadata.

### Register remark and rehype plugins

```ts
import {
  operateInComposedAst,
  operateOnlyInComposedAst,
  getSourceId,
} from "next-mdx-remote-client/rsc";
```

| Registration | Ordinary document AST | Composed AST |
| --- | --- | --- |
| `plugin` | Yes | No |
| `operateInComposedAst(plugin)` | Yes | Yes |
| `operateOnlyInComposedAst(plugin)` | No | Yes |

Use the normal Unified tuple syntax to pass plugin options. Ordinary compilation retains native Unified registration, presets, settings and option merging. CAST follows a separate, intentionally smaller execution contract:

- Wrapped registrations are initialized without a processor, in their original order, with their own tuple arguments. A registration returning no transformer is ignored. Nested presets contribute their wrapped plugins, not their settings.
- Each occurrence is independent: a tuple with `false` as its first option skips that occurrence only, and `true` is normalized to `undefined`. Repeated registrations execute repeatedly; no composed deduplication, option merging or inherited options from previous registrations. Option objects are passed by reference, not cloned; ordinary compilation may mutate shared option objects before CAST initializes them.
- CAST accepts processor-independent plugins returning same-type remark or rehype transformers. The wrappers reject declared AST conversions at the TypeScript level; the developer must still place each plugin in the correct AST stage. No runtime AST-family validation is performed. Plugins requiring `this` (including `this.data("settings")`), parser/compiler setup, or processor-specific state are not supported in the composed phase. Use them as ordinary plugins instead.
- `unified-ast-transform` executes the resulting transformers sequentially, with synchronous, Promise-based and callback-based completion. Each transformer receives the current tree and VFile, including replacements from earlier transformers. No Unified processor is created for CAST.

A plugin running in both phases may intentionally transform already transformed content again. An active wrapper requires `sources`, with SCF or [SICF](source-instance-composition.md#composed-ast-processing); no other option enables CAST. The examples in this guide use SCF. If no enabled wrapped registrations exist, the CAST engine is not loaded.

### Create a table of contents from composed documents

For a TOC that links to the actual heading IDs, use [rehype-flexible-slug](https://github.com/ipikuka/rehype-flexible-slug) in ordinary rehype and [rehype-flexible-toc](https://github.com/ipikuka/rehype-flexible-toc) in composed HAST. Install these optional companion packages separately; neither is an NMRC dependency. The slug plugin assigns IDs during each document's compilation, and the TOC plugin reads the IDs already present in the composed HAST, skipping headings without a usable ID.

```tsx
import type { Node } from "unist";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";
import {
  evaluate,
  getSourceId,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";

function getPrefix(node: Node): string {
  const id = getSourceId(node);
  if (!id) return "";
  const name = id.split("/").pop()?.replace(/\.mdx?$/i, "");
  return name ? `${name}-` : "";
}

const result = await evaluate({
  source,
  options: {
    sources,
    mdxOptions: {
      baseUrl: "https://example.com/content/articles/article-1.mdx",
      rehypePlugins: [
        [rehypeFlexibleSlug, { prefix: getPrefix }],
        operateOnlyInComposedAst(rehypeFlexibleToc),
      ],
    },
    vfileDataIntoScope: ["toc"],
  },
});

if (result.error) throw result.error;
```

`getSourceId()` returns the source identity of ordinary nodes of included raw sources with or without CAST, and of their composed mdast or hast copies with effective CAST. Raw children use their exact resolved registry key. Root-origin nodes have no source identity, even when the root has a base URL or VFile path. The example prefix callback therefore leaves root headings unprefixed (`article`, not `article-article`). The prefix function above is a simple demonstration: use unique source identifiers in applications with repeated basenames. The actual heading ID policy belongs to the plugins, not NMRC. The callback keeps working with SICF, where `getSourceId()` returns the source of each instance, but every use of a document still gets the same prefix. To tell the uses apart, use an [instance-based prefix](source-instance-composition.md#give-generated-heading-ids-an-occurrence-specific-prefix).

Source identity tracks the original node reference, not the AST position or occurrence. With effective CAST, NMRC stores ordinary node identities and uses the composition utilities’ source IDs for composed nodes. Once an effective CAST stage loads its utility, the accessor can also resolve nodes composed independently with the same utility module instance. Before that stage is loaded, such external nodes have no identity through NMRC. Moving an existing node preserves its identity. A new node in an ordinary tree takes the identity of its document; a new node created by a composed transformer has none.

After ordinary compilation and child module execution, NMRC runs the enabled composed transformers on their stage-specific assembled trees and a fresh analysis VFile. Composed remark runs before composed rehype when both are enabled. The final VFile (including any replacement) from composed remark is the input VFile to composed rehype. Composed mdast mutations do not feed composed HAST. Only the final VFile is committed; a replacement may discard earlier metadata or messages. Produced metadata is committed to the original root VFile and selected values are injected into root scope before its module executes. Composed values take precedence on collisions. Already executed child modules retain their earlier scope snapshots. A failure in either composed stage prevents metadata commit; assignment-time setter failures remain nontransactional.

### Why collect the TOC from HAST?

A composed `remark-flexible-toc` can generate slugs from heading text across the entire composed MDAST, while `rehype-flexible-slug` normally assigns IDs with a separate slugger for each independently compiled document. Even with the same prefix callback, those slugger counters can diverge. For example, when two SCF partials import the same `Note.mdx` containing `### Heading For Note`:

| Approach | First Note | Second Note |
| --- | --- | --- |
| Rendered heading IDs with ordinary rehype-flexible-slug | `note-heading-for-note` | `note-heading-for-note` |
| Composed remark-flexible-toc hrefs generated from text | `#note-heading-for-note` | `#note-heading-for-note-1` |
| Composed rehype-flexible-toc hrefs read from HAST | `#note-heading-for-note` | `#note-heading-for-note` |

The second remark-generated href has no matching rendered ID. Using composed HAST avoids this slug-prediction mismatch, but both HAST TOC entries still refer to the same duplicated ID. SCF compiles the Note component once and renders it twice; CAST only analyzes its static occurrences. Neither CAST nor the TOC plugin rewrites the rendered IDs.

The distinction is not specific to repeated sources: slug generation can also diverge across distinct documents whose headings produce colliding slugs. Composed remark TOC analysis is still useful when heading IDs are assigned explicitly in ordinary remark through `node.data.hProperties.id` and those IDs are preserved by subsequent transforms. For a TOC that follows the final ordinary HAST, the rehype-based approach is recommended. Later recma changes or custom React rendering can still affect the output; verify actual rendered anchor targets.

For distinct generated heading IDs across repeated static source occurrences, consider [SICF with source instances](source-instance-composition.md#give-generated-heading-ids-an-occurrence-specific-prefix) instead of SCF. It allows each eligible occurrence to receive a different prefix during ordinary compilation. Neither mode guarantees unique IDs for arbitrary runtime rendering or custom heading IDs.

### Analyze the composed HAST

Composed rehype is also useful for custom metadata collection. For example, collect the IDs assigned by ordinary rehype plugins without regenerating them:

```tsx
import type { Root } from "hast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";
import rehypeFlexibleSlug from "rehype-flexible-slug";

const collectHeadingIds: Plugin<[], Root> = () => (tree, file) => {
  const ids: string[] = [];
  visit(tree, "element", (node) => {
    if (/^h[1-6]$/.test(node.tagName) && typeof node.properties.id === "string") {
      ids.push(node.properties.id);
    }
  });
  file.data.headingIds = ids;
};

const result = await evaluate({
  source,
  options: {
    sources,
    mdxOptions: {
      baseUrl: "https://example.com/content/articles/article-1.mdx",
      rehypePlugins: [
        [rehypeFlexibleSlug, { prefix: getPrefix }],
        operateOnlyInComposedAst(collectHeadingIds),
      ],
    },
    vfileDataIntoScope: "headingIds",
  },
});
```

This example uses the `evaluate`, `getPrefix` and wrapper imports from the preceding example and the optional `unist-util-visit` package. The composed HAST is assembled directly from each prepared document's final ordinary HAST, never by converting composed mdast. Only the stages with effective wrapped registrations capture snapshots and load their composition utility. Ordinary identity registration remains available in both stages whenever CAST is effectively active. Repeated heading IDs are preserved, not deduplicated or rewritten.

### Static analysis limits

- Eligible direct default flow JSX component uses of registered raw sources expand in JSX order, including repeated and nested occurrences and props without authored body children. Props and expressions are not evaluated. Lowercase ASCII initial JSX names are intrinsic tags, not default-import component references, even if an import has the same local name.
- For composed mdast, the final ordinary remark tree (after the configured remark plugins and any enabled internal ESM removal) is authoritative. For composed HAST, the final ordinary rehype tree (after configured rehype plugins) is authoritative, including heading IDs and other ordinary rehype changes. Source mapping uses its default imports and JSX names, not position offsets or later compiler-generated JavaScript. Inserted, reordered and repeated eligible occurrences follow that tree's order.
- Named/namespace usages, precompiled/native components, runtime expressions, inline JSX and JSX with authored body children are not themselves expanded. All AST children are traversed, including children of HTML elements, fragments, custom components and raw components with authored bodies. A root or raw source layout does not prevent composition. No layout or children runtime behavior is simulated. Only raw documents actually prepared during ordinary compilation and dependency execution are available for expansion; CAST does not compile or execute an additional source when a later plugin removes its import. A use whose source has no prepared snapshot stays opaque.
- Rehype and recma transformations do not invalidate or reconcile the captured mdast. The composed analysis is not a prediction of the final rendered output. Plugin order, cross-stage compatibility and the consistency of derived metadata are the application's responsibility. Recma transformations likewise do not invalidate the captured HAST. Composed ESTree is not supported.
- Each expanded occurrence is independently mutable. NMRC uses `mdast-util-compose` and `hast-util-compose` for detached snapshots, cloning safety, tree assembly, occurrence cloning and resource safeguards in their respective stages. Each utility supplies its default expansion limits (depth 100, 10,000 source occurrences, 100,000 output nodes) and internal metadata limits, including its aggregate composition budget. NMRC still determines when to capture snapshots and defers capture errors until the corresponding document contributes to analysis. The utility provides input isolation, not a security sandbox; validation may trigger Proxy traps. Mutations in CAST are not projected into executable ASTs or HTML. Explicitly consumed metadata can change the root output.
- Repeated occurrences of one component can produce repeated DOM IDs. Static heading allocation across documents is not necessarily identical to each independently rendered document. Choose a suitable ID policy and test actual anchor targets. No runtime heading detection, children substitution, or automatic slug reconciliation is performed.

## Use SCF in the Pages Router

The Pages Router has no Server Components, so compilation and rendering are separate steps. `serialize` compiles the article and its partials on the server, for example in `getStaticProps`. `MDXClient` then renders the result on the server and hydrates it in the browser. Everything related to SCF is configured in `serialize`; the client code is the same as for any other serialized MDX.

### Serialize an article with its partials

Use the [same files as above](#create-and-import-reusable-mdx-documents). First, read an article and register the partials under their logical URLs:

```ts
// lib/mdx-sources.ts
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const origin = "https://example.com/content/";

/** Reads an article and registers every partial under its logical URL. */
export async function readArticle(slug: string) {
  const content = join(process.cwd(), "content");
  const names = await readdir(join(content, "partials"));
  const partials = await Promise.all(
    names.map(async (name) => [
      new URL(`partials/${name}`, origin).href,
      await readFile(join(content, "partials", name), "utf8"),
    ]),
  );

  return {
    source: await readFile(join(content, "articles", `${slug}.mdx`), "utf8"),
    baseUrl: new URL(`articles/${slug}.mdx`, origin).href,
    sources: Object.fromEntries(partials) as Record<string, string>,
  };
}

export async function listArticles() {
  const names = await readdir(join(process.cwd(), "content/articles"));
  return names.map((name) => name.replace(/\.mdx$/, ""));
}
```

Then pass the result to `serialize`:

```tsx
// pages/articles/[slug].tsx
import type { GetStaticPaths, GetStaticProps } from "next";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import { serialize } from "next-mdx-remote-client/serialize";

import { listArticles, readArticle } from "../../lib/mdx-sources";

type Props = Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">;

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: (await listArticles()).map((slug) => ({ params: { slug } })),
  fallback: false,
});

export const getStaticProps: GetStaticProps<Props, { slug: string }> = async ({ params }) => {
  const { source, sources, baseUrl } = await readArticle(params!.slug);

  const result = await serialize({
    source,
    options: {
      sources,
      scope: {
        author: "Alice",
        notice: "The information may change over time.",
      },
      mdxOptions: { baseUrl },
    },
  });
  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return { props: { compiledSource, frontmatter, scope } };
};

export default function Article(props: Props) {
  return <MDXClient {...props} />;
}
```

`article-1` and `article-2` both work with this page. NMRC follows the static imports, so `Disclaimer.mdx` is not compiled for the second article, and `Note.mdx` is compiled once for the first article even though two partials import it. The compiled partials travel inside `compiledSource`.

`serialize` returns compilation errors instead of throwing them. Always check its result for `error`, which also reports configuration mistakes, missing sources and circular dependencies.

You can also [discover the partials with the bundler](#discover-reusable-sources-automatically). Build the `sources` registry at module scope in the page, with logical URLs as keys, and use it only in `getStaticProps` or `getServerSideProps`; Next.js then removes it from the browser bundle.

> Every reached partial is sent to the browser in compiled form. Do not put private content or secrets in `sources`.

### Supply packages and components from the application

`serialize` cannot pass functions to the browser, so an import that is not in `sources` must be supplied on the client through `modules`. Set `enableModuleResolution: true` together with `sources` to allow this:

```tsx
import * as DateFns from "date-fns";

// Keep the registry outside the component, so that its reference is stable.
const modules = { "date-fns": DateFns };

// In getStaticProps
const result = await serialize({
  source,
  options: {
    enableModuleResolution: true,
    sources,
    mdxOptions: { baseUrl },
  },
});

// In the page
<MDXClient {...props} modules={modules} />;
```

The article and its partials can now import `date-fns`.

| Options of `serialize` | Import found in `sources` | Any other static import |
| --- | --- | --- |
| `sources` | Compiled into `compiledSource` | `serialize` returns an error that names the import |
| `sources` and `enableModuleResolution: true` | Compiled into `compiledSource` | Resolved from the client `modules` |

There is no native import fallback on this path. The same key must not be in both registries. NMRC sees both only when the MDX runs, so it reports such a conflict then, for the sources that the document reaches.

### Scope in the article and its partials

The article and its partials read the `scope` that reaches `MDXClient`. Values from `serialize` and values you add or replace on the client behave in the same way:

```tsx
export default function Article({ scope, ...props }: Props) {
  const [author, setAuthor] = useState("Alice");
  const clientScope = useMemo(() => ({ ...scope, author }), [scope, author]);

  return <MDXClient {...props} scope={clientScope} />;
}
```

Nothing is merged for you: `MDXClient` uses exactly the `scope` you pass, so spread the serialized scope when you add to it. Each partial keeps its own frontmatter, unless the scope has a `frontmatter` value.

### Keep client references stable

`MDXClient` and `MDXClientLazy` run the MDX again when the reference of `modules`, `scope` or `frontmatter` changes. This remounts the content, and components inside it lose their state.

- Define `modules` outside the component.
- Use `useMemo` for a scope that you create in the component. An inline `scope={{ ...scope, author }}` is a new object on every render.
- Omit `modules` when the MDX was serialized without `enableModuleResolution: true`. It has no effect on the content, but a changing reference still runs the MDX again. The client cannot detect this, because only `compiledSource` reflects the serializer options.

Changing a scope value also runs the MDX again, as intended, and resets the state of its components.

### Build a table of contents

[CAST](#composed-ast-cast) works in `serialize` too. Import the wrappers and `getSourceId` from `next-mdx-remote-client/serialize`; they are the same functions as in `/rsc`, so both can share a plugin configuration. The analysis runs entirely in `serialize` and adds no code to the browser.

The following example uses the `getPrefix` function from the [RSC example](#create-a-table-of-contents-from-composed-documents):

```tsx
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc, { type TocItem } from "rehype-flexible-toc";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import { operateOnlyInComposedAst, serialize } from "next-mdx-remote-client/serialize";

type Scope = { toc: TocItem[] };
type Props = Pick<MDXClientProps, "compiledSource" | "frontmatter"> & { scope: Scope };

// In getStaticProps
const result = await serialize<Record<string, unknown>, Scope>({
  source,
  options: {
    sources,
    vfileDataIntoScope: "toc",
    mdxOptions: {
      baseUrl,
      rehypePlugins: [
        [rehypeFlexibleSlug, { prefix: getPrefix }],
        operateOnlyInComposedAst(rehypeFlexibleToc),
      ],
    },
  },
});

// The page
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

The article itself can also use `toc`. Its partials cannot use the composed value directly. As in RSC, they see the value from before CAST:

| Wrapper | The article sees | Its partials see |
| --- | --- | --- |
| `operateInComposedAst` | Composed `toc` | The article's own `toc`, without its partials |
| `operateOnlyInComposedAst` | Composed `toc` | The initial scope value, otherwise `undefined` |

This applies only to the names that CAST produces and `vfileDataIntoScope` selects. Replacing such a value on the client affects only the article. If a partial needs the composed value, pass it as a prop:

```mdx
{/* article-1.mdx */}

<Intro toc={toc} />
```

```mdx
{/* Intro.mdx */}

This article has {props.toc.length} sections.
```

### Differences from RSC

| Topic | `evaluate` and `MDXRemote` | `serialize` and `MDXClient` |
| --- | --- | --- |
| Import missing from `sources` | Native import, or `modules` | `serialize` error, or client `modules` with `enableModuleResolution: true` |
| `modules` | Option of `evaluate` | Prop of `MDXClient` or option of `hydrate` |
| Key in both registries | Configuration error | Error when the MDX runs, for reached sources |
| Runtime error in a partial | Reported by `evaluate` | Reported on the client, through `onError` or the `hydrate` result |
| Top-level `await` in MDX | Supported | Not supported |

`MDXClientLazy`, `hydrate`, `hydrateLazy` and `MDXProvider` work as usual. The same setup also works in the App Router when you pass the serialized result to a Client Component, as in the [MRF guide](module-resolution.md#render-serialized-mdx-in-the-browser-in-app-router).

## Feature boundaries

The following table describes RSC with the default `sourcesCompilation`. For independent source instances, see the [SICF comparison and guide](source-instance-composition.md).

| `modules` | `sources` | CAST wrapper | Result |
| --- | --- | --- | --- |
| No | No | No | Standard evaluation |
| Yes | No | No | MRF only |
| No | Yes | No | SCF, with native imports on misses |
| Yes | Yes | No | SCF with preloaded namespaces |
| Any | Yes | Yes | SCF with CAST |
| Any | No | Yes | Configuration error |

In `serialize`, the same combinations apply without native imports, with `enableModuleResolution: true` in place of `modules`. The implementation is conditionally loaded; runtime options do not guarantee that a bundler emits no lazy chunk.

## Production validation

The consumer audit against the published `next-mdx-remote-client@3.1.0-beta.6` package used Next.js 16.5.3 App Router, React 19.3.1 and Node 24.22.3. Both Turbopack and Webpack passed production builds and the 112-case Playwright suite (56 cases with JavaScript disabled and 56 with JavaScript enabled), using `next build` and `next start`. Verified scenarios include manual and bundler-discovered raw sources, nested and repeated sources, composed TOC collection, and existing MRF, SCF and CSR behavior. The audit reproduced SCF's repeated heading-ID limitation and verified the SICF alternative. The TOC cases used rehype-flexible-slug 1.0.0, rehype-flexible-toc 1.0.1 and remark-flexible-toc 1.4.1.

This result validates the tested production application behavior, not the emitted bundle graph or every deployment configuration. A subsequent beta.6 [native import audit](module-resolution.md#native-imports-in-production) also covered isolated standalone output with both bundlers, confirming that runtime-only dependencies and deployment-relative file URLs must be provided by the application. For the cost of SICF compared with SCF, see [compilation cost](source-instance-composition.md#compilation-cost).

The Pages Router support was checked separately with a locally packed 3.1.0 build on Next.js 16.5.1, React 19.3.1 and Node 24.22.3. Turbopack and Webpack production builds and the Turbopack development server rendered the examples in this guide, including bundler-discovered sources, client modules, a changing scope and a composed TOC, and hydrated them in Chromium.
