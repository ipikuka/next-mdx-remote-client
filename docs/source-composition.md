# Import MDX documents in MDX

With **`next-mdx-remote-client` v3.1.0** or later, one MDX document can import another:

```mdx
import Note from "./note.mdx";

# My article

<Note />
```

This is called the **Source Composition Feature (SCF)**. This guide starts with one document and adds one thing at a time:

1. [Import one document](#1-import-one-document)
2. [Documents that import other documents](#2-documents-that-import-other-documents)
3. [Read the documents from files](#3-read-the-documents-from-files)
4. [Import packages and components too](#4-import-packages-and-components-too)
5. [Build one table of contents](#5-build-one-table-of-contents)

If an article uses the same document **more than once** and each use needs its own heading IDs, read this guide first and then the [source instance composition guide](source-instance-composition.md).

> [!IMPORTANT]
> Only render MDX you trust. MDX runs as JavaScript in your application. See [Security](../README.md#security).

## The idea

Your article is a string. It says `import Note from "./note.mdx"`, but a string cannot open a file. So you hand over the text of `note.mdx` too, in `sources`:

```ts
const sources = {
  "https://example.com/note.mdx": "This is a **reusable note**.",
};
```

- **The key** is the address of the document.
- **The value** is its text, exactly as the author wrote it.

`next-mdx-remote-client` finds the text, compiles it and puts it where `<Note />` is. You do not compile anything yourself.

## 1. Import one document

### Where is `./note.mdx`?

`./` means "next to this document". The package cannot know where the article is, so you say it with `baseUrl`. It works like a link on a web page:

| | |
| --- | --- |
| The article is at (`baseUrl`) | `https://example.com/article.mdx` |
| It imports | `./note.mdx` |
| So the key in `sources` is | `https://example.com/note.mdx` |

**The address does not have to be real.** Nothing is downloaded from it. It is only a name.

### In the `app` router

```tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";

const source = `
import Note from "./note.mdx";

# My article

<Note />
`;

export function Article() {
  return (
    <MDXRemote
      source={source}
      options={{
        sources: {
          "https://example.com/note.mdx": "This is a **reusable note**.",
        },
        mdxOptions: { baseUrl: "https://example.com/article.mdx" },
      }}
    />
  );
}
```

`evaluate` takes the same options.

### In the `pages` router

Pass the same options to `serialize`. The note is compiled on the server and becomes part of the result, so `MDXClient` needs nothing extra:

```tsx
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize, type SerializeResult } from "next-mdx-remote-client/serialize";

export async function getStaticProps() {
  const mdxSource = await serialize({
    source,
    options: {
      sources: {
        "https://example.com/note.mdx": "This is a **reusable note**.",
      },
      mdxOptions: { baseUrl: "https://example.com/article.mdx" },
    },
  });

  return { props: { mdxSource } };
}

export default function Page({ mdxSource }: { mdxSource: SerializeResult }) {
  if ("error" in mdxSource) return <p>{mdxSource.error.message}</p>;

  return <MDXClient {...mdxSource} />;
}
```

> [!WARNING]
> In the `pages` router, the compiled documents are sent to the browser. Do not put secrets in them.

## 2. Documents that import other documents

An imported document can have its own imports. Suppose you have these files:

```text
content/
├── articles/
│   ├── article-1.mdx
│   └── article-2.mdx
└── partials/
    ├── intro.mdx
    └── note.mdx
```

`content/articles/article-1.mdx`:

```mdx
import Intro from "../partials/intro.mdx";

# My first article

<Intro />

The rest of the article.
```

`content/partials/intro.mdx`:

```mdx
import Note from "./note.mdx";

## Introduction

Written by {author}.

<Note />
```

`content/partials/note.mdx`:

```mdx
**Please note:** {notice}
```

Put every document that can be imported in `sources`, and keep the folders in the keys:

```ts
const options = {
  sources: {
    "https://example.com/content/partials/intro.mdx": introText,
    "https://example.com/content/partials/note.mdx": noteText,
  },
  scope: {
    author: "Alice",
    notice: "This may change.",
  },
  mdxOptions: {
    baseUrl: "https://example.com/content/articles/article-1.mdx",
  },
};
```

`intro.mdx` imports `./note.mdx`. Its own address is used for that, so you set `baseUrl` only for the article.

You can put **all** your partials in `sources`. Only the ones an article really imports are compiled.

### What do the imported documents see?

Your options apply to them as well:

| | In an imported document |
| --- | --- |
| Plugins in `mdxOptions` | Work on it, separately from the article |
| `components` | Can be used |
| `scope` | Can be used, such as `{author}` above |
| Values from `vfileDataIntoScope` | Can be used, but they are the values of the article: `{readingTime}` in `note.mdx` is the reading time of the article. See [an example](../README.md#vfiledataintoscope). |
| Frontmatter, with `parseFrontmatter: true` | Each document sees **its own**: `{frontmatter.title}` in `note.mdx` is the title of `note.mdx` |
| Props | `<Note color="red" />` in the article is `{props.color}` in `note.mdx` |

Two options are different: `disableImports` and `disableExports` apply **only to the article**. An imported document keeps its `import` and `export` statements, because composition needs them. So put only documents that you trust in `sources`.

### Use a document inside a sentence

`warning.mdx` has one sentence:

```mdx
**back up your data.**
```

The article uses it inside a sentence, and also alone:

```mdx
import Warning from "./warning.mdx"

Before you upgrade, <Warning />

<Warning />
```

MDX puts a `<p>` around the text of each document, so the first use is a paragraph inside a paragraph:

```html
<p>Before you upgrade, <p><strong>back up your data.</strong></p></p>
```

HTML does not allow this. The browser changes the structure, and React reports a hydration error. To fix it, tell the document to use a `<span>` instead of a `<p>`, only for this use:

```mdx
import Warning from "./warning.mdx"

Before you upgrade, <Warning components={{ p: "span" }} />

<Warning />
```

Now both uses are correct:

```html
<p>Before you upgrade, <span><strong>back up your data.</strong></span></p>
<p><strong>back up your data.</strong></p>
```

`components` is a prop of every MDX document. Your other `components` still work. This is for a document with one paragraph: a heading or a list cannot be inside a sentence at all.

### Markdown documents (`.md`)

Every document in `sources` is compiled as MDX, also if its name ends with `.md`. Some Markdown is not valid MDX, such as an HTML comment, and gives an error:

```md
<!-- shown under each article -->

## Newsletter

**Subscribe** to our newsletter.
```

If you have such files, set `format: "detect"`. The end of the key then decides: `.md` and `.markdown` are Markdown, everything else is MDX.

```tsx
import { evaluate } from "next-mdx-remote-client/rsc";

const article = `
import Newsletter from "./newsletter.md"

# My article

<Newsletter />
`;

const newsletter = `
<!-- shown under each article -->

## Newsletter

**Subscribe** to our newsletter.
`;

export default async function Page() {
  const { content, error } = await evaluate({
    source: article,
    options: {
      sources: { "https://example.com/newsletter.md": newsletter },
      mdxOptions: {
        baseUrl: "https://example.com/article.mdx",
        format: "detect",
      },
    },
  });

  if (error) return <p>{error.message}</p>;

  return content;
}
```

Markdown knows less than MDX. In a `.md` document with `format: "detect"`:

- `import`, `export` and `{name}` are normal text, and components such as `<Card />` do not work.
- HTML tags are removed. Inside a line, their text stays: `<u>new</u>` becomes `new`. HTML that starts its own block, such as `<div>block</div>`, is removed with its text. To keep the HTML, add the plugin [`rehype-raw`](https://github.com/rehypejs/rehype-raw) as shown [below](#composed-ast-cast).

So do not use `"detect"` if your `.md` files contain `{props.name}` or components. Name them `.mdx`, or leave `format` out. The article itself is MDX here, because it is given as a string and has no file name.

Do not set `format: "md"` for this. It makes the article Markdown too, and Markdown cannot import anything.

## 3. Read the documents from files

You do not want to write the addresses by hand. This helper reads one article and all partials. It works in both routers:

```ts
// lib/read-article.ts
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const site = "https://example.com/content/";
const content = join(process.cwd(), "content");

export async function readArticle(slug: string) {
  const names = await readdir(join(content, "partials"));

  const partials = await Promise.all(
    names.map(async (name) => [
      `${site}partials/${name}`, // the key
      await readFile(join(content, "partials", name), "utf8"), // the text
    ]),
  );

  return {
    source: await readFile(join(content, "articles", `${slug}.mdx`), "utf8"),
    baseUrl: `${site}articles/${slug}.mdx`,
    sources: Object.fromEntries(partials) as Record<string, string>,
  };
}

export async function listArticles() {
  const names = await readdir(join(content, "articles"));
  return names.map((name) => name.replace(/\.mdx$/, ""));
}
```

If your documents are in a CMS or a database, return the same three values from there.

### The page in the `app` router

```tsx
// app/articles/[slug]/page.tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";

import { listArticles, readArticle } from "@/lib/read-article";

export const dynamicParams = false; // only the articles below exist

export async function generateStaticParams() {
  return (await listArticles()).map((slug) => ({ slug }));
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { source, sources, baseUrl } = await readArticle(slug);

  return (
    <MDXRemote
      source={source}
      options={{
        sources,
        scope: { author: "Alice", notice: "This may change." },
        mdxOptions: { baseUrl },
      }}
    />
  );
}
```

### The page in the `pages` router

```tsx
// pages/articles/[slug].tsx
import type { GetStaticPaths, GetStaticProps } from "next";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import { serialize } from "next-mdx-remote-client/serialize";

import { listArticles, readArticle } from "@/lib/read-article";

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
      scope: { author: "Alice", notice: "This may change." },
      mdxOptions: { baseUrl },
    },
  });

  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return { props: { compiledSource, frontmatter, scope } };
};

export default function Page(props: Props) {
  return <MDXClient {...props} />;
}
```

### Let the bundler find the partials

The helper above reads files while the server runs or the site is built. You can also make the partials part of your build, so there is nothing to read later. With Turbopack:

```js
// next.config.mjs
export default {
  turbopack: {
    rules: {
      // give me the text of the file when I add "?raw"
      "*.mdx": { condition: { query: "?raw" }, type: "text" },
    },
  },
};
```

```ts
// app/articles/[slug]/page.tsx
const partials = import.meta.glob<string>("../../../content/partials/*.mdx", {
  eager: true,
  import: "default",
  query: "?raw",
});

const pageUrl = "https://example.com/app/articles/[slug]/page.tsx";

const sources = Object.fromEntries(
  Object.entries(partials).map(([path, text]) => [new URL(path, pageUrl).href, text]),
);
// { "https://example.com/content/partials/note.mdx": "**Please note:** ...", ... }
```

The paths start from `page.tsx`, and `new URL` turns them into the keys you already know. In the `pages` router, do the same and use `sources` only in `getStaticProps` or `getServerSideProps`.

For Webpack, see the [Webpack guide](module-resolution-webpack.md).

## 4. Import packages and components too

`sources` is for MDX documents. Packages, components and images go in `modules`, as explained in the [module resolution guide](module-resolution.md). Use both when you need both:

```mdx
import { format } from "date-fns";
import Note from "./note.mdx";

Today is {format(new Date(), "yyyy-MM-dd")}.

<Note />
```

In the `app` router:

```ts
import * as DateFns from "date-fns";

const options = {
  modules: { "date-fns": DateFns },
  sources: { "https://example.com/note.mdx": noteText },
  mdxOptions: { baseUrl: "https://example.com/article.mdx" },
};
```

In the `pages` router, `serialize` gets `enableModuleResolution: true`, and `MDXClient` gets `modules`:

```tsx
const modules = { "date-fns": DateFns }; // outside the component

// in getStaticProps
const result = await serialize({
  source,
  options: {
    enableModuleResolution: true,
    sources: { "https://example.com/note.mdx": noteText },
    mdxOptions: { baseUrl: "https://example.com/article.mdx" },
  },
});

// in the page
<MDXClient {...props} modules={modules} />;
```

The imported documents can use `modules` as well. The same key must not be in both `modules` and `sources`.

### What if an import is in neither of them?

- **In the `pages` router**, it is an error.
- **In the `app` router**, the server tries to load it by itself. This can work for an installed package and then fail in production. Set `disableNativeImportFallback: true` to get an error instead. See [imports you did not register](module-resolution.md#imports-you-did-not-register).

## 5. Build one table of contents

A plugin normally works on **one document at a time**. A table of contents plugin therefore finds the headings of the article, but not those of `intro.mdx`.

To see all of them, the plugin must work on the article **with the imported documents already in their places**. `next-mdx-remote-client` can prepare that for you. Wrap the plugin with `operateOnlyInComposedAst`:

```tsx
import {
  evaluate,
  operateOnlyInComposedAst, // ← in the pages router, import it from "/serialize"
} from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc, { type TocItem } from "rehype-flexible-toc";

type Scope = { toc?: TocItem[]; [name: string]: unknown };

export async function ArticleWithToc({ source, sources, baseUrl }: {
  source: string;
  sources: Record<string, string>;
  baseUrl: string;
}) {
  const { content, scope, error } = await evaluate<Record<string, unknown>, Scope>({
    source,
    options: {
      sources,
      scope: { author: "Alice", notice: "This may change." },
      vfileDataIntoScope: "toc", // put the result in "scope.toc"
      mdxOptions: {
        baseUrl,
        rehypePlugins: [
          rehypeFlexibleSlug, // 1. gives each heading an ID, one document at a time
          operateOnlyInComposedAst(rehypeFlexibleToc), // 2. collects them all
        ],
      },
    },
  });

  if (error) return <p>{error.message}</p>;

  return (
    <>
      <nav>
        {scope.toc?.map((item) => (
          <a key={item.href} href={item.href}>
            {item.value}
          </a>
        ))}
      </nav>
      {content}
    </>
  );
}
```

In the `pages` router, pass the same options to `serialize` and read `scope.toc` from its result.

This technique is called **Composed AST (CAST)**. An AST is the tree of headings, paragraphs and other nodes that plugins work on. "Composed" means that the trees of all documents are put together.

### Composed AST (CAST)

A Composed AST (CAST) is a single syntax tree built from the article and the documents it imports. It lets a remark or rehype plugin analyze the whole article at once, for example to build a table of contents or to count the words in the source. It is a tree for analysis, not the React render tree.

Take an article that uses two documents, once each. `intro.mdx` has the heading `## Introduction`, and `note.mdx` has the heading `## Note`:

```mdx
import Intro from "./intro.mdx"
import Note from "./note.mdx"

# My article

<Intro />

<Note />

This page has {count} headings.
```

**1. Each document is compiled on its own.** The article, Intro and Note go through the same steps separately:

```
Markdown or MDX text → mdast → hast → estree → compiled source (string)
```

During the compilation, two copies are taken from each document: its mdast after the remark plugins, and its hast after the rehype plugins. To avoid unnecessary work, the mdast is copied only if you wrap a remark plugin with `operateInComposedAst` or `operateOnlyInComposedAst`, and the hast only if you wrap a rehype plugin. At the end, the compiled sources of all three documents are ready, but their trees are still separate.

**2. The copies are composed.** This happens only after all three documents are compiled:

- The mdast copies of the article, Intro and Note become one **composed mdast**.
- The hast copies of the article, Intro and Note become one **composed hast**.

In both trees, the content of Intro takes the place of `<Intro />`, and the content of Note takes the place of `<Note />`. So the composed AST of this article has this order, in mdast and in hast:

```
heading    My article
heading    Introduction
heading    Note
paragraph  This page has {count} headings.
```

**3. The wrapped plugins run on the composed trees.** These are the plugins that you wrap with `operateInComposedAst` or `operateOnlyInComposedAst`. A wrapped remark plugin receives the composed mdast, and a wrapped rehype plugin receives the composed hast.

For example, this custom rehype plugin counts the headings and stores the result in `file.data`:

```ts
// rehype-count-headings.ts
import type { Root } from "hast";
import type { VFile } from "vfile";
import { visit } from "unist-util-visit";

export const countHeadings = () => (tree: Root, file: VFile) => {
  let count = 0;

  visit(tree, "element", (node) => {
    if (/^h[1-6]$/.test(node.tagName)) count += 1;
  });

  file.data.count = count;
};
```

Suppose that your `page.tsx` renders the article with `MDXRemote`. Wrap the plugin in the options:

```tsx
// page.tsx
import {
  MDXRemote,
  operateOnlyInComposedAst,
  type MDXRemoteOptions,
} from "next-mdx-remote-client/rsc";
import { countHeadings } from "./rehype-count-headings";

const options: MDXRemoteOptions = {
  sources,
  mdxOptions: {
    baseUrl,
    rehypePlugins: [operateOnlyInComposedAst(countHeadings)],
  },
};

export default function Page() {
  return <MDXRemote source={source} options={options} />;
}
```

The plugin now counts 3 headings, but the number is only in `file.data`. The article cannot read it yet, so `{count}` gives the error `count is not defined`.

**4. The result reaches the page through the scope.** The compiled sources were finished in step 1, so a change to a composed tree cannot affect the page. To use the result, copy it from `file.data` into the scope. Add `vfileDataIntoScope` to the same options:

```tsx
const options: MDXRemoteOptions = {
  sources,
  vfileDataIntoScope: "count", // file.data.count → scope.count
  mdxOptions: {
    baseUrl,
    rehypePlugins: [operateOnlyInComposedAst(countHeadings)],
  },
};
```

The value is in the scope before the article runs, so `{count}` works, and the page says "This page has 3 headings."

#### The two wrappers

Choose where a plugin works:

| | On each document | On all documents together |
| --- | --- | --- |
| `plugin` | Yes | No |
| `operateInComposedAst(plugin)` | Yes | Yes |
| `operateOnlyInComposedAst(plugin)` | No | Yes |

`operateInComposedAst` also runs the plugin in step 1. What the plugin changes there is on the page.

For a plugin with options, write `[operateOnlyInComposedAst(plugin), options]`.

Four things to know:

- **Collect the table of contents with a rehype plugin**, as above. It reads the IDs that the headings really have. A remark plugin has to guess them, and can guess wrong.
- **Only simple uses are included:** `<Note />`, `<Note color="red" />` or `<Note>text</Note>` without text next to it, also inside a list, a quote or another tag. A use inside a sentence or inside `{...}` still renders, but the plugin does not see its headings. For a condition, such as `{showFaq && <Faq />}`, see [Show a document only sometimes](#show-a-document-only-sometimes).
- **The content of `<Note>text</Note>` takes the place of `{props.children}`** in `note.mdx`, as on the page. Write `{props.children}` alone in the braces: with `{props.open && props.children}`, the content can appear on the page, but the plugin does not see its headings.
- **The plugin must be a plain function of the tree and the file.** A plugin that uses `this`, such as a parser, does not work with the wrappers.

> [!IMPORTANT]
> **Do not wrap a plugin that builds a new tree**, such as `rehype-raw`. After it, `getSourceId`, `getSourceInstanceId` and `getSourceContext` return `undefined` for the wrapped plugins that follow, because nothing in the new tree tells which document a heading came from. Put it in the list without a wrapper:
>
> ```ts
> import { nodeTypes } from "@mdx-js/mdx";
>
> const rehypePlugins = [
>   [rehypeRaw, { passThrough: nodeTypes }],
>   operateOnlyInComposedAst(rehypeFlexibleToc),
> ];
> ```

#### The composed AST is not an exact copy of the page

The composed AST is built from the code of your documents, before that code runs. So it does not always match the page one to one. These cases can surprise you:

- **Conditional JSX**, such as `{show && <Note />}`
- **`.map()` at runtime**, such as `{items.map((item) => <Note key={item} />)}`
- **MDX used inside a sentence**, such as `text <Note /> text`
- **Conditional `props.children`**, such as `{props.open && props.children}`
- **Plugins that build a new AST**, such as `rehype-raw`

In the first four, the content can be on the page, but a wrapped plugin does not see it. In the last one, the plugin can lose the information about which document a heading comes from. There is no error or warning.

#### Without `sources`

You can use the same plugin list for an article that has no `sources`. The article is then the only document, so the wrapped plugins work on the article itself:

- `operateInComposedAst(plugin)` works like `plugin` without a wrapper.
- `operateOnlyInComposedAst(plugin)` works after all other plugins in the list, so a table of contents has the final IDs.

There is one difference: without `sources`, a wrapped plugin works on the real page, not on a copy. If it changes a heading, the page changes too.

#### Can the article use the table of contents?

Yes. `toc` is in its scope, so the article can say `<Toc items={toc} />`. An imported document cannot see it, because it runs earlier. Pass it as a prop: `<Intro toc={toc} />`, then `{props.toc.length}` in `intro.mdx`.

### A heading that contains a value

A heading can contain a value instead of text:

```mdx
---
title: Getting started
---

## {frontmatter.title}
```

The page shows "Getting started", but **the heading is missing from the table of contents**. If your headings have a prefix, as in the next section, you get a link without text instead. Plugins run before the MDX does, so they see the code `{frontmatter.title}` and not its value. There is no error or warning.

To fix it, install [`unified-mdx-expression-values`](https://github.com/ipikuka/unified-mdx-expression-values):

```bash
npm install unified-mdx-expression-values
```

Then wrap **both** plugins with `withExpressionValues`. `getSourceContext` gives them the frontmatter and the scope of each document:

```ts
import {
  getSourceContext,
  getSourceDeclarations,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";
import { withExpressionValues } from "unified-mdx-expression-values";

const rehypePlugins = [
  withExpressionValues(rehypeFlexibleSlug, getSourceContext),
  operateOnlyInComposedAst(
    withExpressionValues(rehypeFlexibleToc, getSourceContext, {
      getDeclarations: getSourceDeclarations,
    }),
  ),
];
```

| | Heading ID | Link text |
| --- | --- | --- |
| Without `withExpressionValues` | empty | no link |
| With `withExpressionValues` | `getting-started` | Getting started |

This also works for values from `scope`, such as `## Version {version}`, and for values that a document declares itself:

```mdx
export const name = "Ada"

## Hello {name}
```

The last one is the reason for `getDeclarations`. The table of contents plugin works on the article and its imported documents together, and that tree does not contain their `import` and `export` lines. `getSourceDeclarations` gives the plugin the lines of the document that a heading comes from. Without it, the link text is only "Hello". The slug plugin does not need it, because it works on each document separately, with its `export` lines. This needs `unified-mdx-expression-values` 1.1.0 or later.

**Props do not work this way.** If `install.mdx` has `## Install {props.name}` and the article says `<Install name="date-fns" />`, the ID is still `install-`. The value of a prop is known only when the page renders. For such a heading, write the ID yourself: `<h2 id={props.name}>Install {props.name}</h2>`. The ID is then correct, but the heading is not in the table of contents.

In the `pages` router, import from `next-mdx-remote-client/serialize` instead of `/rsc`.

You do not need `sources` for this. The same list works for an article without imported documents.

### Show a document only sometimes

An author can show a document only when a condition is true:

```mdx
{frontmatter.showFaq && <Faq />}
```

The page is correct, but the headings of `faq.mdx` are not in the table of contents: plugins see only code in `{...}`, not a `<Faq />`.

If the value is known before the document is compiled, use [`remarkMdxResolveExpressions`](https://github.com/ipikuka/unified-mdx-expression-values#resolve-conditions-around-jsx). It puts `<Faq />` in the place of the condition, or removes the condition:

```bash
npm install unified-mdx-expression-values
```

```tsx
import {
  evaluate,
  getSourceContext,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import rehypeFlexibleToc, { type TocItem } from "rehype-flexible-toc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { remarkMdxResolveExpressions } from "unified-mdx-expression-values";

const source = `---
showFaq: true
---

import Faq from "./faq.mdx"

## Introduction

{frontmatter.showFaq && <Faq />}
`;

export default async function Page() {
  const { content, scope, error } = await evaluate<{ showFaq: boolean }, { toc?: TocItem[] }>({
    source,
    options: {
      parseFrontmatter: true,
      sources: { "https://example.com/faq.mdx": "## Questions" },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/article.mdx",
        remarkPlugins: [[remarkMdxResolveExpressions, { getContext: getSourceContext }]],
        rehypePlugins: [rehypeFlexibleSlug, operateOnlyInComposedAst(rehypeFlexibleToc)],
      },
    },
  });

  if (error) return <p>{error.message}</p>;

  return (
    <>
      <ul>
        {scope.toc?.map((item) => (
          <li key={item.href}>
            <a href={item.href}>{item.value}</a>
          </li>
        ))}
      </ul>
      {content}
    </>
  );
}
```

| `showFaq` | On the page | In the table of contents |
| --- | --- | --- |
| `true` | Introduction, Questions | Introduction, Questions |
| `false` | Introduction | Introduction |

Write the plugin first in `remarkPlugins`. The value can come from the frontmatter, from `scope`, or from an `export const` in the document. The decision is made when the document is compiled, so do not use the plugin for a value that changes later in the browser. This needs `unified-mdx-expression-values` 1.3.0 or later.

If the condition is false, `faq.mdx` is still compiled, because its `import` stays. It is not on the page. But a plugin that is not wrapped with `operateOnlyInComposedAst` still runs on it, so do not collect headings with such a plugin.

**If only your application knows the value**, always write `<Faq />` in the article, and give an empty text when it should not be shown. This needs no plugin:

```ts
const sources = {
  "https://example.com/faq.mdx": showFaq ? "## Questions" : "",
};
```

**Do not hide the document with a component**, such as `<Show when={false}><Faq /></Show>`. The table of contents is made before `Show` runs, so it has a link to "Questions", but the heading is not on the page.

### The same heading in two documents

If `intro.mdx` and the article both have a heading `## Usage`, both get the ID `usage`, and a link can reach only the first. Add the name of the document to the ID with `getSourceId`, which tells a plugin which document a heading comes from:

```ts
import { getSourceId } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const id = getSourceId(node); // "https://example.com/content/partials/intro.mdx"
    if (!id) return ""; // the article itself

    return `${id.split("/").pop()?.replace(".mdx", "")}-`; // "intro-"
  },
};

const rehypePlugins = [[rehypeFlexibleSlug, slugOptions]];
```

The heading in `intro.mdx` now has the ID `intro-usage`.

If the **same** document is used twice, both uses still get the same ID, because the document is compiled once. That is what [source instance composition](source-instance-composition.md) solves.

### A document passed with `components`

In MDX, you can give a document to another document with the `components` prop. The page shows it, but **its headings are missing from the table of contents**. The examples use these two documents:

`note.mdx`:

```mdx
## Note title

This is a note.
```

`card.mdx`, which changes in each example.

#### Not supported: `components={{ Note }}`

`card.mdx` uses `<Note />` but does not import it:

```mdx
## Card title

<Note />
```

The article passes it:

```mdx
import Card from "./card.mdx"
import Note from "./note.mdx"

# My article

<Card components={{ Note }} />
```

| Heading | On the page | In the table of contents |
| --- | --- | --- |
| My article | Yes | Yes |
| Card title | Yes | Yes |
| Note title | Yes | **No** |

`components={{ Note }}` is JavaScript, and its value is known only when the MDX runs. Plugins run before that. In `card.mdx` they see `<Note />`, but no import that tells which document it is. There is no error or warning.

#### Supported: import it where you use it

If the card always shows the same note, import the note in `card.mdx`:

```mdx
import Note from "./note.mdx"

## Card title

<Note />
```

The article does not pass anything:

```mdx
import Card from "./card.mdx"

# My article

<Card />
```

#### Supported: pass it as content

If the article decides what the card shows, write `{props.children}` in `card.mdx`:

```mdx
## Card title

{props.children}
```

The article puts the note inside the card:

```mdx
import Card from "./card.mdx"
import Note from "./note.mdx"

# My article

<Card>
  <Note />
</Card>
```

Both supported examples give the same result:

| Heading | On the page | In the table of contents |
| --- | --- | --- |
| My article | Yes | Yes |
| Card title | Yes | Yes |
| Note title | Yes | Yes |

## An empty registry

`sources: {}` turns the feature on, but `sources: undefined` does not. You will not write `{}` yourself, but your code may produce it: the helper in step 3 returns `{}` if there are no partials.

This is useful. The table of contents above also works for an article without partials, and you do not need a special case for it. It also works if you leave `sources` out completely; see [without `sources`](#without-sources).

## In the browser

In the `pages` router, `MDXClient` runs the MDX again when `modules`, `scope` or `frontmatter` is a new object. The components in the MDX then lose their state.

- Define `modules` outside the component.
- If you create a scope in the component, use `useMemo`:

```tsx
export default function Page({ scope, ...props }: Props) {
  const [author, setAuthor] = useState("Alice");
  const clientScope = useMemo(() => ({ ...scope, author }), [scope, author]);

  return <MDXClient {...props} scope={clientScope} />;
}
```

`MDXClient` uses exactly the scope you give it, so keep `...scope` to include the values from `serialize`. The imported documents see the new values too.

## Limitations

- **`import("./note.mdx")`** finds a document only if a normal `import` also imports it. Otherwise it is an error.
- **Documents cannot import each other in a circle.** If `a.mdx` imports `b.mdx` and `b.mdx` imports `a.mdx`, you get an error that shows the circle.
- **`await` at the top of a document** works only in the `app` router.
- **The headings of a document passed with `components={{ Note }}`** are not in the table of contents. See [what to write instead](#a-document-passed-with-components).

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `Module "…" is not registered in "sources"` | Add the document to `sources` with exactly the key in the message. If the message ends with `Did you mean "…"?`, the import is probably misspelled or points to another folder. If it is not an MDX document, use [`modules`](#4-import-packages-and-components-too). |
| A `.md` document gives an MDX error, such as ``Unexpected character `!` `` | It is compiled as MDX. Set `format: "detect"`. See [Markdown documents](#markdown-documents-md). |
| `Expected a raw MDX source string for "…"` | The value in `sources` must be text. A compiled document or a component goes in `modules`. |
| `A valid mdxOptions.baseUrl is required` | Set `baseUrl` to the address of the article. |
| `The specifier "…" cannot be defined in both "modules" and "sources"` | Remove it from one of them. |
| `Circular MDX dependency: …` | The documents import each other. Remove one of the imports. |
| React reports a hydration error, such as `<p> cannot be a descendant of <p>` | A document is used inside a sentence. See [Use a document inside a sentence](#use-a-document-inside-a-sentence). |
| The table of contents links to the wrong place | Two headings have the same ID. See [the same heading in two documents](#the-same-heading-in-two-documents). |
| A heading is missing from the table of contents, or its link has no text | The heading may contain a value, such as `{frontmatter.title}`. See [a heading that contains a value](#a-heading-that-contains-a-value). |
| The headings of an imported document are missing from the table of contents | The document is used inside a sentence or inside `{...}` (see [Composed AST](#composed-ast-cast), and for a condition, [Show a document only sometimes](#show-a-document-only-sometimes)), or it is [passed with `components`](#a-document-passed-with-components). |
