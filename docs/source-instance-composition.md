# Use the same MDX document more than once

This guide is for one situation: **an article imports a document and uses it more than once, and each use must be different in some way**, for example in its heading IDs.

```mdx
import Note from "./note.mdx";

# My article

<Note />

<Note />
```

It is called the **Source Instance Composition Feature (SICF)**. Read the [source composition guide](source-composition.md) first: everything in it applies here too. You only add one option.

## The problem

Suppose `note.mdx` contains a heading:

```mdx
## Usage
```

Normally, `note.mdx` is compiled **once**, and both `<Note />` show the same result. A slug plugin gives the heading the ID `usage`, so the page has two headings with the ID `usage`. A link to `#usage` can only reach the first one.

## The solution

Add `sourcesCompilation: "compile-per-occurrence"`. `note.mdx` is now compiled **once for each `<Note />`**, so a plugin can treat each one differently:

```ts
const options = {
  sources: { "https://example.com/note.mdx": "## Usage" },
  sourcesCompilation: "compile-per-occurrence",
  mdxOptions: { baseUrl: "https://example.com/article.mdx" },
};
```

This alone does not change the IDs. It gives each use a **name**, and your plugin can put the name in the ID.

## Give each use its own heading IDs

`getSourceInstanceId` returns the name of the use that a heading belongs to. Give it to [`rehype-flexible-slug`](https://github.com/ipikuka/rehype-flexible-slug) as a prefix:

```tsx
import { getSourceInstanceId, MDXRemote } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const name = getSourceInstanceId(node); // "note" or "note-1"
    return name ? `${name}-` : ""; // no prefix for the article itself
  },
};

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      options={{
        sources: { "https://example.com/note.mdx": "## Usage" },
        sourcesCompilation: "compile-per-occurrence",
        mdxOptions: {
          baseUrl: "https://example.com/article.mdx",
          rehypePlugins: [[rehypeFlexibleSlug, slugOptions]],
        },
      }}
    />
  );
}
```

The result:

| | Name | Heading ID | Without the option |
| --- | --- | --- | --- |
| First `<Note />` | `note` | `note-usage` | `usage` |
| Second `<Note />` | `note-1` | `note-1-usage` | `usage` |

If a heading has the same text as the file name, the word appears twice: `## Intro` in `intro.mdx` gets the ID `intro-intro`. This is correct. The first part is the name of the use, and it keeps the ID different from an `## Intro` in the article.

### If the document has its own IDs or links

The prefix above is enough for simple headings. It does not help in two cases:

- **The heading already has an ID**, for example from a plugin that reads `## Usage \{#custom}`. `rehype-flexible-slug` does not change it by default, so both uses have the ID `custom`.
- **The document links to its own heading**, for example `[read this](#usage)`. The heading now has the ID `note-usage`, so the link goes nowhere.

There is no error in either case.

For the first case, add `prefixExistingIds: true` to the options. It needs `rehype-flexible-slug` 1.1.0 or later:

```ts
const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const name = getSourceInstanceId(node); // "note" or "note-1"
    return name ? `${name}-` : ""; // no prefix for the article itself
  },
  prefixExistingIds: true, // also for IDs such as {#custom}
};
```

For the second case, add a small plugin that updates the links:

```ts
import type { Root } from "hast";
import { getSourceInstanceId } from "next-mdx-remote-client/rsc";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

function decodeHash(href: string): string {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1); // not a valid link, such as "#%E0"
  }
}

function rehypeSeparateLinks() {
  return (tree: Root, file: VFile) => {
    const name = getSourceInstanceId(file); // "note" or "note-1"
    if (!name) return; // the article itself

    // 1. Collect the IDs of this document
    const ids = new Set<string>();
    visit(tree, "element", ({ properties }) => {
      if (typeof properties.id === "string") ids.add(properties.id);
    });

    // 2. "#usage" becomes "#note-usage", if this document has the ID "note-usage"
    visit(tree, "element", ({ properties }) => {
      const { href } = properties;
      if (typeof href !== "string" || !href.startsWith("#")) return;

      const id = `${name}-${decodeHash(href)}`;
      if (ids.has(id)) properties.href = `#${id}`;
    });
  };
}
```

Put it after `rehypeFlexibleSlug`, because it needs the final IDs:

```ts
const rehypePlugins = [[rehypeFlexibleSlug, slugOptions], rehypeSeparateLinks];
```

| In `note.mdx` | First `<Note />` | Second `<Note />` |
| --- | --- | --- |
| `## Usage` | `note-usage` | `note-1-usage` |
| `## Usage \{#custom}` | `note-custom` | `note-1-custom` |
| `[read this](#usage)` | `#note-usage` | `#note-1-usage` |
| `[the end](#the-end)`, a heading of the article | `#the-end` | `#the-end` |

Two things do not change:

- **Footnotes.** Each use has the same footnote IDs, such as `user-content-fn-1`. So a footnote link in the second use can go to the footnote of the first use.
- **IDs and links written as JSX**, such as `<a href="#usage">`.

## Composed AST (CAST)

The [source composition guide](source-composition.md#composed-ast-cast) explains how a Composed AST (CAST) is made. The steps are the same here, with one difference: **a document is compiled again for each use**. So each use has its own tree, and a plugin can give each one different heading IDs.

Take an article that uses `note.mdx` twice. `note.mdx` has the heading `## Usage`:

```mdx
import Note from "./note.mdx"

# My article

<Note />

<Note />

Headings on this page: {ids.join(", ")}
```

**1. Each use is compiled on its own.** The article is compiled once and `note.mdx` twice, so there are three compilations. With normal source composition there are two, because both uses share one compiled `note.mdx`.

| | Normal source composition | `"compile-per-occurrence"` |
| --- | --- | --- |
| Article | Compiled once | Compiled once |
| First `<Note />` | Compiled once, shared | Compiled as `note` |
| Second `<Note />` | The same result | Compiled again as `note-1` |

A plugin without a wrapper runs in this step, on each tree separately. For example, [`rehype-flexible-slug`](https://github.com/ipikuka/rehype-flexible-slug) is a plugin that gives an ID to every heading. Here, its `prefix` option puts the name of the use in front of the ID:

```ts
import { getSourceInstanceId } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const name = getSourceInstanceId(node); // "note" or "note-1"
    return name ? `${name}-` : ""; // no prefix for the article itself
  },
};
```

Thanks to `rehypeFlexibleSlug`, every heading in the trees now has an ID. The heading "Usage" gets the ID `note-usage` in the first use and `note-1-usage` in the second.

As before, a copy of the mdast is taken after the remark plugins, and a copy of the hast after the rehype plugins. The mdast is copied only if you wrap a remark plugin with `operateInComposedAst` or `operateOnlyInComposedAst`, and the hast only if you wrap a rehype plugin. This example wraps a rehype plugin, so the IDs are in the hast copies.

**2. The copies are composed.** This happens only after all three compilations. The mdast copies become one **composed mdast**, and the hast copies become one **composed hast**. Each `<Note />` is replaced by the tree of its own compilation. The composed hast has these headings:

```
h1  My article  id: my-article
h2  Usage       id: note-usage
h2  Usage       id: note-1-usage
```

**3. The wrapped plugins run on the composed trees.** The headings already have their IDs from step 1. For example, this custom rehype plugin takes these IDs from the composed hast and puts them together in one list:

```ts
// rehype-collect-heading-ids.ts
import type { Root } from "hast";
import type { VFile } from "vfile";
import { visit } from "unist-util-visit";

export const collectHeadingIds = () => (tree: Root, file: VFile) => {
  const ids: string[] = [];

  visit(tree, "element", (node) => {
    if (/^h[1-6]$/.test(node.tagName)) ids.push(String(node.properties.id));
  });

  file.data.ids = ids;
};
```

In `page.tsx`, use both plugins. Only the second one is wrapped:

```tsx
const options: MDXRemoteOptions = {
  sources,
  sourcesCompilation: "compile-per-occurrence",
  mdxOptions: {
    baseUrl,
    rehypePlugins: [
      [rehypeFlexibleSlug, slugOptions], // step 1: gives an ID to each heading
      operateOnlyInComposedAst(collectHeadingIds), // step 3: lists all the IDs
    ],
  },
};
```

**4. The result reaches the page through the scope.** All compiled sources were finished in step 1, so a wrapped plugin cannot change the page. Add `vfileDataIntoScope` to the same options to copy the result into the scope:

```tsx
const options: MDXRemoteOptions = {
  sources,
  sourcesCompilation: "compile-per-occurrence",
  vfileDataIntoScope: "ids", // file.data.ids → scope.ids
  mdxOptions: {
    baseUrl,
    rehypePlugins: [
      [rehypeFlexibleSlug, slugOptions],
      operateOnlyInComposedAst(collectHeadingIds),
    ],
  },
};
```

The page now shows a different ID for each heading:

| | Headings on this page |
| --- | --- |
| Normal source composition | `my-article, usage, usage` |
| `"compile-per-occurrence"` | `my-article, note-usage, note-1-usage` |

This is the reason to choose `"compile-per-occurrence"`: a link to `#usage` can reach only the first note, but `#note-usage` and `#note-1-usage` reach both.

### The composed AST is not an exact copy of the page

The composed AST is built from the code of your documents, before that code runs. So it does not always match the page one to one. These cases can surprise you:

- **Conditional JSX**, such as `{show && <Note />}`
- **`.map()` at runtime**, such as `{items.map((item) => <Note key={item} />)}`
- **MDX used inside a sentence**, such as `text <Note /> text`
- **Conditional `props.children`**, such as `{props.open && props.children}`
- **Plugins that build a new AST**, such as `rehype-raw`

In the first four, the content can be on the page, but a wrapped plugin does not see it. In the last one, the plugin can lose the information about which document a heading comes from. There is no error or warning.

## Add a table of contents

Collect the headings of all documents with `operateOnlyInComposedAst`, as in the [source composition guide](source-composition.md#5-build-one-table-of-contents). The links now reach the right heading, because every ID is different.

> [!IMPORTANT]
> **Collect the table of contents with a rehype plugin, not a remark plugin**, if you also use a plugin that builds a new tree, such as `rehype-raw`. Otherwise the headings of the imported documents are missing, and there is no error. See [an example](#if-you-use-rehype-raw). Do not wrap `rehype-raw` itself with `operateInComposedAst` or `operateOnlyInComposedAst`; see [Composed AST](source-composition.md#composed-ast-cast).

This is a complete page for the `pages` router:

```tsx
// pages/article.tsx
import type { GetStaticProps } from "next";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import {
  getSourceInstanceId,
  operateOnlyInComposedAst,
  serialize,
} from "next-mdx-remote-client/serialize";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";
import rehypeFlexibleToc, { type TocItem } from "rehype-flexible-toc";

type Scope = { toc: TocItem[] };
type Props = Pick<MDXClientProps, "compiledSource" | "frontmatter"> & { scope: Scope };

const source = `
import Note from "./note.mdx";

# My article

<Note />

<Note />
`;

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const name = getSourceInstanceId(node);
    return name ? `${name}-` : "";
  },
};

export const getStaticProps: GetStaticProps<Props> = async () => {
  const result = await serialize<Record<string, unknown>, Scope>({
    source,
    options: {
      sources: { "https://example.com/note.mdx": "## Usage" },
      sourcesCompilation: "compile-per-occurrence",
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/article.mdx",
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

export default function Page({ scope, ...props }: Props) {
  return (
    <>
      <nav>
        {scope.toc.map((item) => (
          <a key={item.href} href={item.href}>
            {item.value}
          </a>
        ))}
      </nav>
      <MDXClient {...props} scope={scope} />
    </>
  );
}
```

In the `app` router, pass the same options to `evaluate`, import everything from `next-mdx-remote-client/rsc`, and read `scope.toc` from the result.

### If a heading contains a value

A heading such as `## {frontmatter.title}` gets an incomplete ID, such as `note-`, and an empty link in the table of contents. The [source composition guide](source-composition.md#a-heading-that-contains-a-value) explains why. The solution is the same here. Keep `slugOptions` for the names:

```ts
import {
  getSourceContext,
  getSourceDeclarations,
  operateOnlyInComposedAst,
} from "next-mdx-remote-client/rsc";
import { withExpressionValues } from "unified-mdx-expression-values";

const rehypePlugins = [
  [withExpressionValues(rehypeFlexibleSlug, getSourceContext), slugOptions],
  operateOnlyInComposedAst(
    withExpressionValues(rehypeFlexibleToc, getSourceContext, {
      getDeclarations: getSourceDeclarations,
    }),
  ),
];
```

If the title in `note.mdx` is "Usage", the two headings get the IDs `note-usage` and `note-1-usage`, and both links have the text "Usage".

Only the table of contents needs `getDeclarations`, for headings that use an `export const`. The [source composition guide](source-composition.md#a-heading-that-contains-a-value) explains this too.

### If you use `rehype-raw`

Say that `note.mdx` has the heading `## Usage`, and the article is:

```mdx
import Note from "./note.mdx"

<Note />

## The end
```

Here a **remark** plugin collects the table of contents:

```ts
import { nodeTypes } from "@mdx-js/mdx";

// Do not do this
const remarkPlugins = [operateOnlyInComposedAst(remarkFlexibleToc)];
const rehypePlugins = [
  [rehypeRaw, { passThrough: nodeTypes }],
  [rehypeFlexibleSlug, slugOptions],
];
```

|  | Headings on the page | Table of contents |
| --- | --- | --- |
| Without `rehype-raw` | Usage, The end | Usage, The end |
| With `rehype-raw` | Usage, The end | **The end** |

The page is correct, but `Usage` is missing from the table of contents.

Why? Remark plugins run first, then rehype plugins. The package remembers which `<Note />` in the remark tree became which `<Note />` in the rehype tree. `rehype-raw` replaces every node with a copy, so this connection is lost, and the package can no longer add the note to the tree that the remark plugin sees.

A **rehype** plugin does not need this connection, so collect the table of contents with one:

```ts
const rehypePlugins = [
  [rehypeRaw, { passThrough: nodeTypes }],
  [rehypeFlexibleSlug, slugOptions],
  operateOnlyInComposedAst(rehypeFlexibleToc),
];
```

Now the table of contents has both headings. The same is true for every plugin that builds a new tree, not only `rehype-raw`.

## How are the names chosen?

The name comes from the file name. The first use gets the plain name, and the next ones get a number: `note`, `note-1`, `note-2`.

The numbers continue through the whole article, also inside other documents. If `intro.mdx` and `disclaimer.mdx` both contain a `<Note />`:

| Use | Name | Used inside |
| --- | --- | --- |
| `<Intro />` in the article | `intro` | – |
| `<Note />` in `intro.mdx` | `note` | `intro` |
| `<Disclaimer />` in the article | `disclaimer` | – |
| `<Note />` in `disclaimer.mdx` | `note-1` | `disclaimer` |

Two documents can have the same file name in different folders, or a file name that looks like a name with a number. Every use still gets its own name:

| Used in this order | Name |
| --- | --- |
| `tips/note.mdx` | `note` |
| `warnings/note.mdx` | `note-1` |
| `note-1.mdx` | `note-1-1` |
| `tips/note.mdx` again | `note-2` |
| `My Note.mdx` | `my-note` |

So the name does not tell which file it is. `sourceId` below does.

`getSourceInstance` returns all of this information:

```ts
getSourceInstance(node);
// {
//   sourceId: "https://example.com/note.mdx", // the key in "sources"
//   instanceId: "note-1",                     // the name of this use
//   parent: { instanceId: "disclaimer", ... } // the use that contains it
// }
```

In a plugin, you can also pass the file instead of a node: `getSourceInstance(file)`.

> [!WARNING]
> **The names can change when you edit the article.** If you add a `<Note />` at the top, it becomes `note`, and the old `note` becomes `note-1`. The table of contents stays correct, but a link that someone saved may now go to another heading. If links from outside must keep working, write the IDs yourself.

## Several articles on one page

The names start again in every article. If a page shows two articles, and both use `summary.mdx`, both have a use with the name `summary`, so the same ID appears twice. The headings of the articles themselves can be the same too, such as `## Introduction`.

Add the name of the article to the prefix. This page shows two posts:

```tsx
import { evaluate, getSourceInstanceId } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const sources = {
  "https://example.com/summary.mdx": "## Summary\n\n{props.children}",
};

const posts = [
  {
    slug: "caching",
    source: `
import Summary from "./summary.mdx"

## Introduction

<Summary>Cache less.</Summary>
`,
  },
  {
    slug: "routing",
    source: `
import Summary from "./summary.mdx"

## Introduction

<Summary>Keep URLs short.</Summary>
`,
  },
];

async function Post({ slug, source }: { slug: string; source: string }) {
  const slugOptions: FlexibleSlugOptions = {
    prefix(node) {
      const name = getSourceInstanceId(node); // "summary", or undefined in the article itself
      return name ? `${slug}-${name}-` : `${slug}-`;
    },
  };

  const { content, error } = await evaluate({
    source,
    options: {
      sources,
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: {
        baseUrl: `https://example.com/${slug}.mdx`,
        rehypePlugins: [[rehypeFlexibleSlug, slugOptions]],
      },
    },
  });

  if (error) return <p>{error.message}</p>;

  return <article>{content}</article>;
}

export default function Page() {
  return posts.map((post) => <Post key={post.slug} {...post} />);
}
```

| Heading | Without the name of the article | With it |
| --- | --- | --- |
| `## Introduction` in the first post | `introduction` | `caching-introduction` |
| `## Summary` in the first post | `summary-summary` | `caching-summary-summary` |
| `## Introduction` in the second post | `introduction` | `routing-introduction` |
| `## Summary` in the second post | `summary-summary` | `routing-summary-summary` |

A page that shows only one article does not need this.

## What counts as a use?

Only a simple tag that stands alone, without text next to it, gets a name. It can also be inside a list, a quote or another tag:

| In the MDX | Gets its own name? |
| --- | --- |
| `<Note />` | Yes |
| `<Note color="red" />` | Yes |
| `<Note>content</Note>` | Yes |
| `- <Note />` | Yes |
| `> <Note />` | Yes |
| `<div><Note /></div>` | Yes |
| `<Note />` in a container (`::: tip`), with `remark-flexible-containers` | Yes |
| `Some text <Note /> more text` | No |
| `- Some text <Note />` | No |
| `{items.map((item) => <Note key={item} />)}` | No |
| `<Card components={{ Note }} />` | `Card`: yes, `Note`: no |

The others still appear on the page. The table is only about the name, not about what the reader sees. If `note.mdx` has only simple text, such as `**bold**`, the difference does not matter.

A use without its own name shares the compiled document of the first `<Note />` that has a name. If there is no such use, they share one document without a name.

So if two cards get the same note with `<Card components={{ Note }} />`, the headings of the two cards have different IDs, but the headings of the two notes have the same ID. Import the note in `card.mdx`, or write `<Card><Note /></Card>` on separate lines, and each note gets its own name. The [source composition guide](source-composition.md#a-document-passed-with-components) shows both in full.

### A use with content

`note.mdx` shows the content of `<Note>…</Note>` where it has `{props.children}`:

```mdx
## Usage

{props.children}
```

```mdx
import Note from "./note.mdx"

<Note>
  ## Example
</Note>

<Note />
```

The first use is `note` and the second is `note-1`. The content belongs to the article, not to `note.mdx`, so the heading `Example` has no name:

| On the page | Heading ID |
| --- | --- |
| `## Usage` in `<Note>…</Note>` | `note-usage` |
| `## Example` | `example` |
| `## Usage` in `<Note />` | `note-1-usage` |

A table of contents that you collect with `operateOnlyInComposedAst` has the same three headings, in the same order.

> [!IMPORTANT]
> For the table of contents, write `{props.children}` alone in the braces. With `{props.open && props.children}`, the content can appear on the page, but its headings are not in the table of contents. The package does not run your code to find out. If `note.mdx` has no `{props.children}`, the content is not on the page and not in the table of contents.

### What changes without its own name?

The three examples below use the same article:

```mdx
import Note from "./note.mdx"

<Note />

<Note />

Some text <Note />

Other text <Note />
```

The first two stand alone, so they get their own names: `note` and `note-1`. The last two are next to text, so they share the first one.

**1. Plugins**

`note.mdx` contains only `Hello`. This plugin adds the name of the use to the start of the document:

```ts
import type { Root } from "hast";
import { getSourceInstanceId } from "next-mdx-remote-client/rsc";
import type { VFile } from "vfile";

function rehypeShowName() {
  return (tree: Root, file: VFile) => {
    const name = getSourceInstanceId(file);
    if (!name) return; // the article itself

    tree.children.unshift({
      type: "element",
      tagName: "small",
      properties: {},
      children: [{ type: "text", value: `Use: ${name}` }],
    });
  };
}
```

| In the article | On the page |
| --- | --- |
| First `<Note />` | Use: note |
| Second `<Note />` | Use: note-1 |
| `Some text <Note />` | Use: note |
| `Other text <Note />` | Use: note |

The plugin does not run separately for the last two, so it cannot give them a different output.

**2. Table of contents**

`note.mdx` contains `## Usage`. The page shows four "Usage" headings, but `operateOnlyInComposedAst(rehypeFlexibleToc)` collects only two of them:

```text
#note-usage
#note-1-usage
```

The headings of the last two uses are not in the list. Their ID is `note-usage`, the same as in the first use.

**3. `export const`**

`note.mdx` has a counter, and adds one each time it is shown:

```mdx
export const counter = { value: 0 }

Number {++counter.value}
```

| In the article | On the page |
| --- | --- |
| First `<Note />` | Number 1 |
| Second `<Note />` | Number 1 |
| `Some text <Note />` | Number 2 |
| `Other text <Note />` | Number 3 |

The second `<Note />` has its own counter, so it starts from 1. The last two share the counter of the first one, so they continue with 2 and 3.

**Also: a paragraph inside a paragraph**

This is not about the name, but it is another reason to write `<Note />` alone. `Some text <Note />` is a paragraph, and the text in `note.mdx` is a paragraph too. If `note.mdx` contains `**bold** and *italic*`, the result is:

```html
<p>Some text <p><strong>bold</strong> and <em>italic</em></p></p>
```

HTML does not allow a `<p>`, a heading or a list inside a `<p>`. The browser changes the structure, and React reports in development that this will cause a hydration error. The same happens with the default, `"compile-once"`.

**In short:** if a use needs its own IDs, plugin output or values, write `<Note />` alone on its own line, with an empty line before and after it.

### If you need it inside a sentence

Sometimes a document is made for a sentence, for example a link that you keep in one place:

```mdx
See <Note /> for more.
```

The link works, and it does not need its own name, because it goes to the same place in every use. Only the extra `<p>` is a problem. There are three ways to solve it.

**1. Use a `<span>` instead.** This is the easiest way. `note.mdx` does not change, so it can also stand alone in another place:

```mdx
See <Note components={{ p: "span" }} /> for more.
```

With `[the docs](https://example.com)` in `note.mdx`, the result is:

```html
<p>See <span><a href="https://example.com">the docs</a></span> for more.</p>
```

**2. Write the link as JSX.** MDX does not put a `<p>` around JSX that stands alone. This is `note.mdx`:

```mdx
<a href="https://example.com">the docs</a>
```

There is no `<span>` and nothing to write in the article. But a plugin that changes only markdown links does not see this link.

**3. Keep the markdown link and use a small plugin.** Mark the document in its frontmatter:

```mdx
---
inline: true
---
[the docs](https://example.com)
```

The plugin removes the `<p>` only from the marked documents. It needs `parseFrontmatter: true` in the options:

```ts
import type { Root } from "hast";
import { getSourceContext } from "next-mdx-remote-client/rsc";
import type { VFile } from "vfile";

function rehypeInlineDocument() {
  return (tree: Root, file: VFile) => {
    const frontmatter = getSourceContext(file)?.frontmatter as { inline?: boolean } | undefined;
    if (!frontmatter?.inline) return;

    tree.children = tree.children.flatMap((node) =>
      node.type === "element" && node.tagName === "p" ? node.children : [node],
    );
  };
}

const rehypePlugins = [rehypeInlineDocument];
```

The second and the third way give the same result, also with the default, `"compile-once"`:

```html
<p>See <a href="https://example.com">the docs</a> for more.</p>
```

In both ways, the document itself has no `<p>`, so the `<p>` is missing everywhere you use that document. If `<Note />` stands alone between two paragraphs, its text is not in a `<p>` either. So use such a document only inside sentences, and write a separate file for text that stands alone.

> [!NOTE]
> Each document is compiled separately. If you write `[the docs][d]` in `note.mdx`, the line `[d]: https://example.com` must be in `note.mdx` too, not in the article.

## Should I use it always?

No. Use it only if each use must be different. Otherwise, keep the default.

|  | Default, `"compile-once"` | `"compile-per-occurrence"` |
| --- | --- | --- |
| `note.mdx` used 10 times | Compiled once | Compiled 10 times |
| Heading IDs | The same in every use | Can be different |
| `export const` in `note.mdx` | One value, shared by all uses | A separate value for each use |

In our tests, each extra use of a document of about 2 KB added 3 to 7 ms on the server. If every document was used only once, the difference was 4–16%. These numbers are only a guide.

In the `pages` router, the page also gets larger. An article with three documents of about 2 KB, each used twice, was 23 KB by default and 45 KB with this option, before compression.

## Limitations

- An article can contain at most **256** imported documents, counting every use, and documents can be nested at most **100** levels deep. Beyond that, you get an error.
- The package only gives you the names. It does not check that all IDs on the page are unique. For example, an ID that you write by hand in `note.mdx` appears once for each use.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `The "sourcesCompilation" option requires the "sources" option.` | Add `sources`. `{}` is enough. |
| `The "sourcesCompilation" option must be "compile-once" or "compile-per-occurrence".` | Check the spelling. |
| All uses still have the same ID | Add the name to the ID, as in [the example](#give-each-use-its-own-heading-ids). The option alone does not change IDs. |
| A link inside the document goes nowhere, or an ID that you wrote yourself is repeated | Use the plugin in [this section](#if-the-document-has-its-own-ids-or-links) instead of `prefix`. |
| A heading ID ends with `-`, and its link is empty | The heading contains a value. See [the solution](#if-a-heading-contains-a-value). |
| `getSourceInstanceId` returns `undefined` | The heading is in the article itself, the option is missing, the use is not [a simple tag that stands alone](#what-counts-as-a-use), or a plugin that builds a new tree is wrapped. See [Composed AST](source-composition.md#composed-ast-cast). |

For other errors, see the [source composition guide](source-composition.md#troubleshooting).
