# next-mdx-remote-client

**A robust Next.js newsletter `Next.js Weekly` is sponsoring me** 💖
[![NextjsWeekly banner](./assets/next-js-weekly.png)](https://nextjsweekly.com/)

A warm thanks 🙌 to [@ErfanEbrahimnia](https://github.com/ErfanEbrahimnia), [@avitorio](https://github.com/avitorio), [@recepkyk](https://github.com/recepkyk), and [@LSeaburg](https://github.com/LSeaburg) for the [support](https://github.com/sponsors/ipikuka) 💖

---

[![npm version][badge-npm-version]][url-npm-package]
[![npm downloads][badge-npm-download]][url-npm-package]
[![publish to npm][badge-publish-to-npm]][url-publish-github-actions]
[![code-coverage][badge-codecov]][url-codecov]
[![type-coverage][badge-type-coverage]][url-github-package]
[![typescript][badge-typescript]][url-typescript]
[![license][badge-license]][url-license]

**`next-mdx-remote-client`** is recommended in the [`Next.js` official documentation](https://nextjs.org/docs/15/app/guides/mdx#remote-mdx).

> [!IMPORTANT]
> **Version 3 supports both React 18 (18.3+) and React 19** and includes optimizations for both runtime execution and rendering.
>
> See [Installation](#installation).

**`next-mdx-remote-client`** is a wrapper of **`@mdx-js/mdx`** for **`nextjs`** applications in order to load MDX content. It is a fork of **`next-mdx-remote`**.

See some blog applications in which **`next-mdx-remote-client`** is used:
+ for a **`app` router demo application** visit [source code](https://github.com/talatkuyuk/next-mdx-remote-client-in-app-router) or [living web site](https://nmrc-in-app-router.vercel.app/),
+ for a **`pages` router demo application** visit [source code](https://github.com/talatkuyuk/next-mdx-remote-client-in-pages-router) or [living web site](https://nmrc-in-pages-router.vercel.app/),

## Why `next-mdx-remote-client`?

I started to create **`next-mdx-remote-client`** in line with the mindset of **`@mdx-js/mdx`** in early 2024 considering **`next-mdx-remote`** had not been updated for a long time, and finally, a brand new package emerged.

**`next-mdx-remote-client`** serves as a **viable alternative** to **`next-mdx-remote`** and offers **more features**. Keep in mind that the **`next-mdx-remote`** project is now archived and no longer maintained.

## Comparison with next-mdx-remote

Let's compare the features of **`next-mdx-remote`** and **`next-mdx-remote-client`** (v3).

| Features | `next-mdx-remote` | `next-mdx-remote-client` |
| :--- | :---: | :---: |
| **MDX ver.3** | ✅ | ✅ |
| **import npm packages, local modules and assets** | ❌ | ✅ |
| **import other MDX documents**, supplied as raw strings | ❌ | ✅ |
| **get exports** from MDX via **`mod`** object | ❌ | ✅ |
| **disable imports and exports** | ✅ | ✅ |
| **internal error handling**, with an `onError` component | ❌ | ✅ |
| **get frontmatter** and the **resulting scope** in `app` router | ❌ | ✅ |
| **support passing `vfile.data`** into **`scope`** | ❌ | ✅ |
| **get frontmatter without compiling** (utility) | ❌ | ✅ |
| **disable parent `MDXProvider` contexts** | ❌ | ✅ |
| provide exports from `@mdx-js/react` and `mdx/types` | ❌ | ✅ |
| **runtime cache** for running the same compiled MDX, can be turned off | ❌ | ✅ |
| **no polyfills on `window`**, such as `requestIdleCallback` | ❌ | ✅ |
| **share the app's `React` instance** with components imported, through [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react) or [`recma-mdx-import-react`](https://www.npmjs.com/package/recma-mdx-import-react) | ❌ | ✅ |
| **lazy execution**, so the compiled MDX doesn't run till lazy rendering starts | ❌ | ✅ |
| **lazy rendering** in the browser | ✅ | ✅ |
| **avoid re-executing compiled MDX** on unrelated re-renders | ✅ | ✅ |

## General considerations about development environment

- It is ESM only package
- Supports `react` and `react-dom` versions `^18.3.0 || ^19.0.0` from the same package
- Requires Node.js `^22.18.0 || >=24.11.0`
- Works with `Next.js` 14, 15 and 16 in the tested app and pages router combinations; see [Compatibility](#compatibility)
- Vitest is used instead of jest for testing
- Rollup is removed for bundling
- Test coverage is 100%
- Type coverage is 100%
- The parts client side (csr) and server side (rsc) are completely isolated from each other
- Exported a small utility to get frontmatter without compiling the source
- **All functions take named parameters**

## Installation

This package is ESM only. Version 3 requires Node.js `^22.18.0 || >=24.11.0` and supports both React and React DOM `^18.3.0 || ^19.0.0`.

The installation is the same for React 18 and React 19:

```bash
npm install next-mdx-remote-client
```

- [Migrate from `next-mdx-remote`](docs/migration-guide-nmr-to-nmrc.md)
- [Upgrade `next-mdx-remote-client` from v1/v2 to v3](docs/migration-guide-v1-v2-to-v3.md) for changes, compatibility notes, and benchmarks.

## Quick start

In the `app` router:

```tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";

export default function Page() {
  return <MDXRemote source="# Hello, MDX!" />;
}
```

In the `pages` router, `serialize` compiles the MDX on the server, and `MDXClient` renders it:

```tsx
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize } from "next-mdx-remote-client/serialize";

export async function getStaticProps() {
  const mdxSource = await serialize({ source: "# Hello, MDX!" });

  return { props: { mdxSource } };
}

export default function Page({ mdxSource }) {
  if ("error" in mdxSource) return <p>{mdxSource.error.message}</p>;

  return <MDXClient {...mdxSource} />;
}
```

Where to go next:

- For the `app` router, see [the part associated with Next.js `app` router](#the-part-associated-with-nextjs-app-router).
- For the `pages` router, see [the part associated with Next.js `pages` router](#the-part-associated-with-nextjs-pages-router).

## What's new in v3

**`next-mdx-remote-client` ver.3 supports both React 18 and React 19**, so you no longer need to choose a major version of this package according to your React version.

### Optimizations

- **Stable MDX execution in React compositions:** `MDXClient` and `MDXClientLazy` reuse their execution result across unrelated parent re-renders, avoiding unnecessary remounts and preserving local component state. This memoization is a React optimization, not a guarantee of exactly-once execution.
- **True lazy MDX execution:** `hydrateLazy` and `MDXClientLazy` defer both execution and rendering on the browser until the scheduled callback runs, while preserving immediate server rendering.
- **Internal idle scheduler:** lazy rendering uses native idle callbacks when available and a cancellable timer fallback otherwise, without modifying browser globals.
- **Bounded runtime cache:** constructed MDX functions are reused across matching executions in both server and client runtimes. Each execution still uses its own runtime values. The cache is enabled by default and can be bypassed with [`disableRuntimeCache`](#disableruntimecache).
- **Conditional ESM removal:** the built-in ESM removal plugin is only registered when `disableImports` or `disableExports` is enabled, leaving user-provided plugin configuration alone when neither option is enabled.

### New features (v3.1.0)

- **Module resolution (MRF):** remote MDX can import npm packages, local modules, and assets (such as `import { format } from "date-fns"` or `import Chart from "@/components/Chart"`) from your application. See [module resolution (MRF)](#module-resolution-feature-mrf).
- **Source composition (SCF):** MDX documents can import other MDX documents supplied as raw strings, and plugins can analyze them together with Composed AST (CAST). See [source composition (SCF)](#source-composition-feature-scf).
- **Source instance composition (SICF):** an alternative to SCF for when an article uses the same imported MDX more than once. Each use is compiled separately, so your plugins can produce different output for each one, such as different heading IDs. See [source instance composition (SICF)](#source-instance-composition-feature-sicf).
- **Utilities for plugins:** when an article imports other MDX documents, a remark or rehype plugin can find out whether a heading (or any other node) was written in the article or in an imported document, and read the `frontmatter` and `scope` of that document. See [Utilities for remark and rehype plugins](#utilities-for-remark-and-rehype-plugins).
- **Compiled component in `mod`:** `evaluate` and `hydrate` return the exports of the MDX document in the `mod` object. It now also contains the compiled MDX component as `mod.default`, so you can render it yourself with your own props: `<mod.default author="ipikuka" />`.
- **The original error in `error.cause`:** when a plugin throws while the MDX is compiled, you can see where the error comes from. See how to read it in the [`app` router](#see-the-original-error) or the [`pages` router](#keep-the-error-details-on-the-server).

### Which of the new features do I need?

**Maybe none.** If you only pass components and values to MDX, **`components`** and **`scope`** are enough.

**The new features are opt-in:** if you do not use them, your existing project works without code changes and performs almost the same as before.

You need the new features only if your MDX has `import` statements:

- **It imports packages, components or images**, such as `import { format } from "date-fns"`\
  → supply them in `modules`. This is [module resolution (MRF)](#module-resolution-feature-mrf).

- **It imports other MDX documents**, such as `import Note from "./note.mdx"`\
  → supply them in `sources`. This is [source composition (SCF)](#source-composition-feature-scf).

- **It uses the same imported document more than once**, and each use needs its own heading IDs\
  → supply `sources` and add `sourcesCompilation: "compile-per-occurrence"`. This is [source instance composition (SICF)](#source-instance-composition-feature-sicf).

You can use `modules` and `sources` together.

> [!IMPORTANT]
> In the `app` router, `import` statements in MDX can work even without `modules` if you set `mdxOptions.baseUrl`, but only for files that Node.js can load by itself, such as an installed npm package. Node.js cannot load your `.tsx` components, images or `@/` paths this way, and a component loaded this way cannot use hooks without [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react). Supply those in [`modules`](#module-resolution-feature-mrf), and other MDX documents in [`sources`](#source-composition-feature-scf).

## Security First

**Only render MDX you trust.** MDX is not just text: it compiles to JavaScript and runs in your application. MDX written by an attacker can steal data in the browser through **cross-site scripting (XSS)**, or run code on your server through **remote code execution (RCE)**.

If your system runs MDX written by other people, take security measures before rendering it. This package has options to **disable** `import` and `export` statements, and plugins can **remove** dangerous expressions, but none of them makes untrusted MDX safe.

For details and recommendations, see the [Security](#security) section.

## The package's exported subpaths

> [!IMPORTANT]
> Throughout this documentation, you will see the abbreviations **CSR** and **RSC**.
>
> - **CSR** stands for **Client-Side Rendering**. The **`/csr`** entry point can be used in both the Pages Router and Client Components within the App Router.
> - **RSC** stands for **React Server Components**. The **`/rsc`** entry point is intended for server-side MDX evaluation and rendering, particularly in the App Router.

The main entry point and the `/csr` subpath expose the same API.

```typescript
// main entry point, equivalent to /csr
import /* */ from "next-mdx-remote-client";

// isolated subpath for MDX compilation
import /* */ from "next-mdx-remote-client/serialize";

// MDX execution and rendering in CSR and SSR
import /* */ from "next-mdx-remote-client/csr";

// MDX evaluation and rendering in React Server Components
import /* */ from "next-mdx-remote-client/rsc";

// isolated subpath for utility functions
import /* */ from "next-mdx-remote-client/utils";
```

## The part associated with Next.js `app` router

_Go to [the part associated with Next.js pages router](#the-part-associated-with-nextjs-pages-router)_

**`next-mdx-remote-client`** exposes **`evaluate`** function and **`MDXRemote`** component for **"app" router**.

```typescript
import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
```

> [!TIP]
> If you need to get the **exports** from MDX --> use **`evaluate`**\
> If you don't need --> use **`MDXRemote`**\
> \
> If you need to get the **frontmatter** and the **resulting scope** --> use **`evaluate`**\
> If you don't need --> use **`MDXRemote`**

> [!IMPORTANT]
> `evaluate` and `MDXRemote` need the Node.js runtime, which is the default in Next.js. They do not work in a route with `export const runtime = "edge"`, because the Edge runtime does not allow running code from a string, and that is how the compiled MDX runs.

Let's give some examples how to use **`next-mdx-remote-client`** in "app" router first, then explain the exposed function and component.

### Examples for `app` router

See a **demo application** with **`app` router**, visit [source code](https://github.com/talatkuyuk/next-mdx-remote-client-in-app-router) or [living web site](https://nmrc-in-app-router.vercel.app/).

#### An example with `javascript`

```jsx
import { Suspense } from "react";
import { MDXRemote } from "next-mdx-remote-client/rsc";

import { ErrorComponent, LoadingComponent } from "../components";
import { Test } from '../mdxComponents';

const components = {
  Test,
  wrapper: ({ children }) => <div className="mdx-wrapper">{children}</div>,
}

export default async function Page() {
  const source = "Some **bold text** in MDX, with a component <Test />";

  return (
    <Suspense fallback={<LoadingComponent />}>
      <MDXRemote
        source={source}
        components={components}
        onError={ErrorComponent}
      />
    </Suspense>
  );
};
```

#### An example with `typescript`, parsing frontmatter and providing custom data with scope

```tsx
import { Suspense } from "react";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import type { MDXRemoteOptions, MDXComponents } from "next-mdx-remote-client/rsc";

import { calculateSomeHow, getSourceSomeHow } from "../utils";
import { ErrorComponent, LoadingComponent } from "../components";
import { Test } from '../mdxComponents';

const components: MDXComponents = { 
  Test,
  wrapper: function ({ children }: React.ComponentPropsWithoutRef<"div">) {
    return <div className="mdx-wrapper">{children}</div>;
  },
}

export default async function Page() {
  const source = await getSourceSomeHow();

  if (!source) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  const options: MDXRemoteOptions = {
    mdxOptions: {
      // ...
    },
    parseFrontmatter: true,
    scope: {
      readingTime: calculateSomeHow(source),
    },
  };

  return (
    <Suspense fallback={<LoadingComponent />}>
      <MDXRemote
        source={source}
        options={options}
        components={components}
        onError={ErrorComponent}
      />
    </Suspense>
  );
}
```

#### An example with creating a table of contents (TOC)

I assume you have a MDX content having `<TableOfContentComponent />` inside; and you've provided it in MDX components.

```markdown
---
title: My Article
---
# {frontmatter.title}

<TableOfContentComponent toc={toc} />

rest of the article...
```

You can have a look at an example [TableOfContentComponent](https://github.com/talatkuyuk/next-mdx-remote-client-in-app-router/blob/main/mdxComponents/Toc.tsx) in the demo application.

In order to create a table of contents (TOC) I use **`remark-flexible-toc`** in the remark plugins and pass the table of contents objects `vFile.data.toc` into the `scope` via the option `vfileDataIntoScope`.

That's it! So easy!

> [!NOTE]
> A heading that contains a value, such as `# {frontmatter.title}`, has no text for the table of contents yet, because plugins run before the MDX does. See [a heading that contains a value](docs/source-composition.md#a-heading-that-contains-a-value) for the solution.

```tsx
import { Suspense } from "react";
import { MDXRemote, type MDXRemoteOptions } from "next-mdx-remote-client/rsc";
import remarkFlexibleToc from "remark-flexible-toc"; // <---------

import { calculateSomeHow, getSourceSomeHow } from "../utils";
import { ErrorComponent, LoadingComponent } from "../components";
import { components } from '../mdxComponents';

export default async function Page() {
  const source = await getSourceSomeHow();

  if (!source) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  const options: MDXRemoteOptions = {
    mdxOptions: {
      remarkPlugins: [
        // ...
        remarkFlexibleToc, // <---------
      ], 
    },
    parseFrontmatter: true,
    scope: {
      readingTime: calculateSomeHow(source),
    },
    vfileDataIntoScope: "toc", // <---------
  };

  return (
    <Suspense fallback={<LoadingComponent />}>
      <MDXRemote
        source={source}
        options={options}
        components={components}
        onError={ErrorComponent}
      />
    </Suspense>
  );
}
```

#### An example with using "frontmatter" and "scope" in JSX in "app" router

```tsx
import { Suspense } from "react";
import { evaluate, type EvaluateOptions } from "next-mdx-remote-client/rsc";
import remarkFlexibleToc, { type TocItem } from "remark-flexible-toc";

import { calculateSomeHow, getSourceSomeHow } from "../utils";
import { ErrorComponent, LoadingComponent, TableOfContentComponent } from "../components";
import { components } from "../mdxComponents";

type Scope = {
  readingTime: string;
  toc?: TocItem[];
};

type Frontmatter = {
  title: string;
  author: string;
};

export default async function Page() {
  const source = await getSourceSomeHow();

  if (!source) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  const options: EvaluateOptions<Scope> = {
    mdxOptions: {
      remarkPlugins: [
        // ...
        remarkFlexibleToc,
      ], 
    },
    parseFrontmatter: true,
    scope: {
      readingTime: calculateSomeHow(source),
    },
    vfileDataIntoScope: "toc",
  };

  const { content, frontmatter, scope, error } = await evaluate<Frontmatter, Scope>({
    source,
    options,
    components,
  });

  if (error) {
    return <ErrorComponent error={error} />;
  }

  return (
    <>
      <h1>{frontmatter.title}</h1>
      <p>Written by {frontmatter.author}; read in {scope.readingTime}</p>
      <TableOfContentComponent toc={scope.toc} />
      <Suspense fallback={<LoadingComponent />}>
        {content}
      </Suspense>
    </>
  );
}
```

Actually, you may not need to access the "frontmatter" and "scope" in JSX, you can use them within MDX directly, and return just `content` only.

```tsx
// ...
export default async function Page({ source }: Props) {
  // ...
  return (
    <Suspense fallback={<LoadingComponent />}>
      {content}
    </Suspense>
  );
}
```

_article.mdx_
```markdown
# {frontmatter.title}

Written by {frontmatter.author}; read in {readingTime}

<TableOfContentComponent toc={toc} />

rest of the article...
```

After the examples given, let's dive into the exposed function and component by **`next-mdx-remote-client`** for "app" router.

### The `evaluate` function

_Go to the [MDXRemote](#the-mdxremote-component) component_

The `evaluate` function is used for **compiling the MDX source**, **constructing a function from the compiled MDX source and executing it**, retrieving the MDX module exports, and returning the React element representing the MDX content to be rendered on the server side within a React Server Component.

```typescript
async function evaluate(props: EvaluateProps): Promise<EvaluateResult> {}
```

The `evaluate` function takes `EvaluateProps` and returns `EvaluateResult` as a promise.

**Props of the `evaluate` function**

```typescript
type EvaluateProps<TScope> = {
  source: Compatible;
  options?: EvaluateOptions<TScope>;
  components?: MDXComponents;
};
```

`source` is usually a string, but it accepts any `Compatible` value of [`vfile`](https://github.com/vfile/vfile):

- a string, or the `Buffer` that `readFile` returns
- an object with the content and the path of the file, `{ value, path }`, to [show the file name in the error](#show-the-file-name-in-the-error)
- a `VFile`

**Result of the `evaluate` function**

```typescript
type EvaluateResult<TFrontmatter, TScope> = {
  content: React.JSX.Element;
  mod: Record<string, unknown> & { default?: MDXContent };
  frontmatter: TFrontmatter;
  scope: TScope;
  error?: Error;
};
```

On success, `mod.default` is the compiled MDX component. Use `content` as a ready-to-render element, or render the component from `mod.default` to pass your own props. The result includes `mod.default` with or without a module registry. It is not enumerable, so `{ ...mod }` copies only the named exports.

The `evaluate` has **internal error handling mechanism** as much as it can, in order to do so, it returns an **`error`** object if it is catched.

> [!CAUTION]
> The eval of the compiled source returns a module `MDXModule` and may throw errors during execution, such as *syntax errors*, *module resolution errors*, or *module initialization errors*. These errors are handled internally. Errors that occur later during the React rendering process may require an **ErrorBoundary**.

```tsx
import { Suspense } from "react";
import { evaluate, type EvaluateOptions } from "next-mdx-remote-client/rsc";

import { ErrorComponent, LoadingComponent, TableOfContentComponent } from "../components";
import { components } from "../mdxComponents";
import type { Frontmatter, Scope } from "../types"

export default async function MDXComponent({ source }: {source?: string}) {
  if (!source) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  const options: EvaluateOptions = {
    /* */
  };

  const { content, mod, frontmatter, scope, error } = await evaluate<Frontmatter, Scope>({
    source,
    options,
    components,
  });

  if (error) {
    return <ErrorComponent error={error} />;
  }

  /**
   * Use "mod", "frontmatter" and "scope" as you wish
   *
   * "mod" object is for exported information from MDX
   * "frontmatter" is available even if a MDX syntax error occurs
   * "scope" is a copy of the given scope, with the values of the `vfileDataIntoScope` option
   */

  return (
    <>
      <h1>{frontmatter.title}</h1>
      <div><em>{mod.something}</em></div>
      <TableOfContentComponent toc={scope.toc} />
      <Suspense fallback={<LoadingComponent />}>
        {content}
      </Suspense>
    </>
  );
};
```

If you provide the generic **type parameters**, as in `await evaluate<Frontmatter, Scope>({ source, options })`, the returned `frontmatter` and `scope` will have the specified types. Otherwise, both default to `Record<string, unknown>`.

> [!WARNING]
> Pay attention to the order of the generic type parameters.\
> \
> The type parameters `Frontmatter` and `Scope` should extend `Record<string, unknown>`. You should use **`type`** instead of **`interface`** for type parameters otherwise, you will receive an error saying `Type 'Xxxx' does not satisfy the constraint 'Record<string, unknown>'.` See this [issue](https://github.com/ipikuka/next-mdx-remote-client/issues/2) for more explanation.

In the above example, I assume you use **`remark-flexible-toc`** remark plugin in order to collect the headings from MDX content, and you pass that information into the `scope` via `vfileDataIntoScope` option.

### Which errors are caught?

The `error` in the result of `evaluate`, and the `onError` component of `MDXRemote`, catch these errors:

- a syntax error in the MDX, such as `<Toc>` without a closing tag
- invalid frontmatter, such as `title: Release: 2.0` without quotes
- a remark, rehype or recma plugin that throws
- an import that cannot be found, or documents that import each other in a circle
- code in an `export` that throws, such as `export const a = b.c` without `b`
- options that do not work together, such as `sourcesCompilation` without `sources`

They do not catch the errors that happen later, while React renders the content. In Next.js, you see these in [`error.tsx`](https://nextjs.org/docs/app/api-reference/file-conventions/error):

- a component that you did not pass, such as `<Foo />`
- a variable that does not exist, such as `{foo}`
- a component that throws while it renders

### See the original error

`error.message` tells what went wrong. If the MDX cannot be compiled, `error.cause` is the original error. When a plugin throws, `error.cause.stack` shows the file and the line in that plugin:

```tsx
const { content, error } = await evaluate({ source, options });

if (error) {
  console.error(error.message);
  // [next-mdx-remote-client] error compiling MDX:
  // Cannot read properties of undefined (reading 'value')

  if (error.cause instanceof Error) console.error(error.cause.stack);
  // TypeError: Cannot read properties of undefined (reading 'value')
  //     at .../node_modules/remark-foo/index.js:42:15
}
```

For a mistake in the MDX itself, `stack` is empty; `error.message` shows the place in the source.

If the `onError` component of `MDXRemote` is a Client Component, React replaces the error with a general message in production, and `error.cause` is missing; use a Server Component to read it.

### Show the file name in the error

If you have many MDX files, give the `path` of the file together with its content. The error message then tells which file has the mistake:

```tsx
const { content, error } = await evaluate({
  source: { value: source, path: "data/my-article.mdx" },
  options,
});

// [next-mdx-remote-client] error compiling MDX in data/my-article.mdx:
// Expected a closing tag for `<B>` (1:3-1:6) before the end of `paragraph`
```

It works the same in `serialize` and `MDXRemote`:

```tsx
<MDXRemote
  source={{ value: source, path: "data/my-article.mdx" }}
  options={options}
/>
```

A plain string still works; the message then has no file name. The visitors of your page may see this message, so prefer a relative path.

The `path` can also change how the content is compiled. See [MDX or Markdown?](#mdx-or-markdown)

### MDX or Markdown?

`mdxOptions.format` decides how the content is compiled. If you do not set it, its default value `"detect"` looks at the file extension: `.md` and `.markdown` are Markdown, everything else is MDX.

| Content | no `format` | `"detect"` | `"mdx"` | `"md"` |
| --- | --- | --- | --- | --- |
| `source`, string | MDX | MDX | MDX | Markdown |
| `source`, `.mdx` path | MDX | MDX | MDX | Markdown |
| `source`, `.md` path | **Markdown** | **Markdown** | MDX | Markdown |
| `sources`, `.mdx` file | MDX | MDX | MDX | not imported |
| `sources`, `.md` file | **Markdown** | **Markdown** | MDX | not imported |

In Markdown, `{1 + 1}` stays as text, and components such as `<Hello />` disappear without an error. If your `.md` files contain MDX, set `format: "mdx"`.

With `format: "md"`, the article is Markdown too, so it cannot import the documents in `sources`.

### The evaluate options (`EvaluateOptions`)

All options are optional.

```typescript
type EvaluateOptions<TScope> = {
  mdxOptions?: EvaluateMdxOptions;
  modules?: Modules;
  sources?: Sources;
  sourcesCompilation?: "compile-once" | "compile-per-occurrence";
  disableExports?: boolean;
  disableImports?: boolean;
  disableRuntimeCache?: boolean;
  parseFrontmatter?: boolean;
  scope?: TScope;
  vfileDataIntoScope?: VfileDataIntoScope;
  disableNativeImports?: boolean;
  debugNativeImports?: boolean;
};
```

#### `mdxOptions`

It is an **`EvaluateMdxOptions`** option to be passed to **`@mdx-js/mdx`** compiler.

```typescript
import { type EvaluateOptions as OriginalEvaluateOptions } from "@mdx-js/mdx";

type EvaluateMdxOptions = Omit<
  OriginalEvaluateOptions,
  | "Fragment"
  | "jsx"
  | "jsxs"
  | "jsxDEV"
  | "useMDXComponents"
  | "providerImportSource"
  | "outputFormat"
>;
```

As you see, some of the options are omitted and opinionated within the package. For example the `outputFormat` is always `function-body` by default. Visit https://mdxjs.com/packages/mdx/#evaluateoptions for available mdxOptions.

```typescript
const options: EvaluateOptions = {
  // ...
  mdxOptions: {
    format: "mdx",
    baseUrl: import.meta.url,
    development: true,
    remarkPlugins: [/* */],
    rehypePlugins: [/* */],
    recmaPlugins: [/* */],
    remarkRehypeOptions: {handlers: {/* */}},
    // ...
  },
};
```

When using relative imports in MDX, **`baseUrl`** should represent the location of the MDX document. Keep in mind that `import.meta.url` refers to the URL of the JavaScript or TypeScript module in which `evaluate`, `MDXRemote`, or `serialize` is called, not the URL of the MDX document itself. If the MDX document is located elsewhere, construct an appropriate URL that represents its location. See [import with a relative path](docs/module-resolution.md#3-import-with-a-relative-path) for examples.

For more information see [the MDX documentation](https://github.com/mdx-js/mdx/blob/master/packages/mdx/index.js).

#### `modules`

It is an optional **module registry** containing preloaded module namespaces. Supplying it enables the [Module Resolution Feature](#module-resolution-feature-mrf), so that MDX can import the registered modules.

```typescript
const options: EvaluateOptions = {
  modules: {
    "date-fns": DateFns,
  },
};
```

An empty registry, `modules: {}`, also enables the feature; `undefined` does not. See [an empty registry](docs/module-resolution.md#an-empty-registry) and the [module resolution feature guide](docs/module-resolution.md).

#### `sources`

It is an optional registry of raw MDX source strings. Supplying it enables the [Source Composition Feature](#source-composition-feature-scf), so that MDX can import the registered documents.

```typescript
const options: EvaluateOptions = {
  sources: {
    "https://example.com/content/Intro.mdx": introSource,
  },
  mdxOptions: { baseUrl: "https://example.com/content/Article.mdx" },
};
```

An empty registry, `sources: {}`, also enables the feature; `undefined` does not. See [an empty registry](docs/source-composition.md#an-empty-registry).

The same specifier cannot appear in both `modules` and `sources`.

With `sources`, remark and rehype plugins can also analyze the article together with its imported documents, for example to build a single table of contents. Wrap the plugins with `operateInComposedAst` or `operateOnlyInComposedAst`; without `sources`, the wrapped plugins work on the article alone. See [Composed AST (CAST)](docs/source-composition.md#composed-ast-cast).

#### `sourcesCompilation`

It determines how often a document in `sources` is compiled. It requires `sources`.

- **`"compile-once"`** (default): each document is compiled once, and all its uses share the result. This is the [Source Composition Feature](#source-composition-feature-scf).
- **`"compile-per-occurrence"`**: each use of a document is compiled separately, so a plugin can give every use its own heading IDs. This is the [Source Instance Composition Feature](#source-instance-composition-feature-sicf).

```typescript
const options: EvaluateOptions = {
  sources,
  sourcesCompilation: "compile-per-occurrence",
};
```

#### `disableExports`

It is a **boolean** option whether or not stripping the `export statements` out from the MDX source.

By default it is **false**, meaningly the `export statements` work as expected.

```typescript
const options: EvaluateOptions = {
  disableExports: true,
};
```

This strips authored export declarations. A successful evaluation still returns the compiled component as `mod.default`.

It applies only to the article. The documents in [`sources`](#sources) keep their `export` statements, because the documents that import them may need them.

#### `disableImports`

It is a **boolean** option whether or not stripping the `import statements` out from the MDX source.

By default it is **false**, meaningly the `import statements` work as expected.

```typescript
const options: EvaluateOptions = {
  disableImports: true,
};
```

This strips static import declarations. Authored `import()` expressions like `import("date-fns")` and re-export declarations like `export { format } from "date-fns";` are not removed by this option.

It applies only to the article. The documents in [`sources`](#sources) keep their `import` statements, because they cannot find their components without them.

When `modules` or `sources` is supplied, setting `disableImports: true` also disables native module import fallback for both static and dynamic module lookups. Any remaining module lookups use only the supplied registry.

#### `disableRuntimeCache`

It is a **boolean** option that determines whether or not to disable the internal runtime cache.

By default it is **false**, meaning that constructed MDX functions are reused for matching compiled sources, execution modes and ordered runtime parameter names. The runtime cache avoids repeated function construction; it does not cache execution results, rendered content, scope values or frontmatter.

```typescript
const options: EvaluateOptions = {
  disableRuntimeCache: true,
};
```

Now, the compiled MDX source will be executed without reading or populating the runtime cache. Previously cached functions are not cleared or promoted by this execution.

Disabling the runtime cache may be beneficial for:

- Static site generation or static export where each compiled MDX source is executed only once.
- Batch processing of many distinct MDX documents.
- Applications that generate a different compiled MDX source for each request.
- Applications with a low cache hit rate or limited runtime memory.

For dynamically rendered blogs, documentation websites, or applications that repeatedly execute the same compiled MDX source with different scope values, keeping the runtime cache enabled may improve execution performance. This can also be useful for plain Markdown without custom React components.

> [!TIP]
> In most cases, you do not need to set this option. The runtime cache is enabled by default and has bounded retention. The benefit depends on how often the same compiled source is executed in the same runtime, not on whether the content contains interactive components.

> [!NOTE]
> This option affects function construction only. It does not change MDX compilation, React memoization or lazy rendering. It is not an option of `serialize`, which does not execute compiled MDX.

#### `parseFrontmatter`

It is a **boolean** option whether or not the frontmatter should be parsed out of the MDX.

By default it is **false**, meaningly the `frontmatter` will not be parsed and extracted.

```typescript
const options: EvaluateOptions = {
  parseFrontmatter: true,
};
```

Now, the `frontmatter` part of the MDX file is parsed and extracted from the MDX source; and will be supplied into the MDX file so as you to use it within the javascript statements.

> [!NOTE]
> Frontmatter is a way to identify metadata in Markdown files. Metadata can literally be anything you want it to be, but often it's used for data elements your page needs and you don't want to show directly.

```mdx
---
title: "My Article"
author: "ipikuka"
---
# {frontmatter.title}

It is written by {frontmatter.author}
```

The package uses the `vfile-matter` internally to parse the frontmatter.

#### `scope`

It is an **`Record<string, unknown>`** option which is an arbitrary object of data which will be supplied to the MDX. For example, in cases where you want to provide template variables to the MDX, like `my name is {name}`, you could provide scope as `{ name: "ipikuka" }`. 

Here is another example:

```typescript
const options: EvaluateOptions = {
  scope: {
    readingTime: calculateSomeHow(source),
  },
};
```

Now, the `scope` will be supplied into the MDX file so as you to use it within the statements.

```markdown
# My article

read in {readingTime} min.
```

**Each top-level key of the `scope` object must be a valid JavaScript identifier, since these keys are used as variable names during MDX execution.**

For example, `myName` is a valid identifier, whereas `my-name` is not. The expression `{my-name}` would be interpreted as a subtraction operation rather than a reference to a scope variable.

```typescript
const options: EvaluateOptions = {
  scope: {
    name: "ipikuka", // valid
    myName: "ipikuka", // valid
    "my-name": "ipikuka", // invalid as a scope variable name
  },
};
```

Documents imported from `sources` get the `scope` too. If an imported document declares the same name itself, for example with `export const title`, it uses its own value, and the other documents still get the one in `scope`. If the article itself declares a name that is in `scope`, you get an error:

```
Identifier 'title' has already been declared
"title" is also in "scope". Rename one of them.
```

This restriction applies only to top-level scope keys. Nested object properties can have arbitrary names and can be accessed using bracket notation.

> [!TIP]
> The scope variables can be consumed not only as a property of a component, but also within the texts.

```mdx
my name is {name}

<BarComponent name={name} />
```

#### `vfileDataIntoScope`

It is an **union** type option. It is for passing some fields of `vfile.data` into the `scope`. The `scope` object that you pass is not changed, so several calls can share it. Read the values from the `scope` in the result.

> [!IMPORTANT]
> Objects and arrays are passed by reference, not cloned in `vfileDataIntoScope`. If a target key already exists in `scope`, the corresponding value from `vfile.data` overrides it.

The reason behind of this option is that `vfile.data` may hold some extra information added by some remark plugins. Some fields of the `vfile.data` may be needed to pass into the `scope` so as you to use in the MDX.

```typescript
type VfileDataIntoScope =
  | true // all fields from vfile.data
  | string // one specific field
  | { name: string; as: string } // one specific field but change the key as
  | Array<string | { name: string; as: string }>; // more than one field
```

```typescript
const options: EvaluateOptions = {
  // Let's assume you use "remark-flexible-toc" plugin which composes
  // the table of content (TOC) within the 'vfile.data.toc'
  vfileDataIntoScope: "toc", // or vfileDataIntoScope: ["toc"],
};
```

Now, `vfile.data.toc` is copied into the scope as `scope["toc"]`, and will be supplied to the MDX via `scope`.

```mdx
# My article

<TableOfContentComponent toc={toc} />
```

If you need to change the name of the field, specify it for example `{ name: "toc", as: "headings" }`.

```typescript
const options: EvaluateOptions = {
  vfileDataIntoScope: { name: "toc", as: "headings" },
};
```

```mdx
# My article

<TableOfContentComponent headings={headings} />
```

If you need to pass all the fields from `vfile.data`, specify it as `true`

```typescript
const options: EvaluateOptions = {
  vfileDataIntoScope: true,
};
```

If no plugin writes the field, its value in the `scope` is `undefined`, so `{toc}` in the MDX shows nothing instead of failing. In the `pages` router, Next.js cannot send `undefined` from `getStaticProps` or `getServerSideProps`, and stops with "`undefined` cannot be serialized as JSON". Ask only for fields that a plugin writes for this document.

**With `sources`, the values come only from the article.** The imported documents see the values of the article too, not their own. So a header in its own document can show the reading time of the article:

```tsx
import { evaluate } from "next-mdx-remote-client/rsc";
import type { Root } from "mdast";
import type { VFile } from "vfile";

// stores the reading time of each document in "vfile.data"
function remarkReadingTime() {
  return (_tree: Root, file: VFile) => {
    const words = String(file).split(/\s+/).length;
    file.data.readingTime = Math.ceil(words / 200);
  };
}

const header = `
Reading time: {readingTime} min
`;

const article = `
import Header from "./header.mdx"

<Header />

A long article...
`;

export default async function Page() {
  const { content, error } = await evaluate({
    source: article,
    options: {
      sources: { "https://example.com/header.mdx": header },
      vfileDataIntoScope: "readingTime",
      mdxOptions: {
        baseUrl: "https://example.com/article.mdx",
        remarkPlugins: [remarkReadingTime],
      },
    },
  });

  if (error) return <p>{error.message}</p>;

  return content;
}
```

If the article has 1,400 words, the page shows "Reading time: 7 min", although `header.mdx` itself has only a few words. To give an imported document another value, pass it as a prop: `<Bio words={30} />` in the article, and `{props.words}` in `bio.mdx`.

#### `disableNativeImports`

It is a **boolean** option that determines what happens to an import that is not in `modules` or `sources`. By default it is **false**, and the import is loaded with a native `import()`. Set it to `true` to get an error instead.

```typescript
const options: EvaluateOptions = {
  modules,
  disableNativeImports: true,
};
```

It requires `modules` or `sources`. Without them, standard MDX handles the imports.

It is not the same as [`disableImports`](#disableimports), which removes the `import` statements from the MDX.

A bundler does not see natively loaded packages, so such an import can work in development and fail in production. For native imports in production, especially Next.js standalone output, the application must deploy the required files and dependencies and use a valid runtime document URL. See [native imports in production](docs/module-resolution.md#native-imports-in-production) for registry-based alternatives, file tracing and `baseUrl` examples.

#### `debugNativeImports`

It is a **boolean** option that prints each import that is not in `modules` or `sources` to the console of the server, when Node.js loads it. By default it is **false**. Use it to find a module that you forgot to register.

```typescript
const options: EvaluateOptions = {
  modules: { "date-fns": DateFns },
  mdxOptions: { baseUrl },
  debugNativeImports: true,
};
```

If the MDX imports `date-fns` and `fancy-badge`, the console shows only the one that is not registered:

```
[next-mdx-remote-client] native import: "fancy-badge" is not in "modules" or "sources", so Node.js loads it
```

Each module is printed once for every `evaluate` call. `debugNativeImports` also works [without `modules` and `sources`](docs/module-resolution.md#without-modules-and-sources). To get an error instead, use [`disableNativeImports`](#disablenativeimports).

### The `MDXRemote` component

_Go to the [evaluate](#the-evaluate-function) function_

The `MDXRemote` component is used for rendering the MDX content on the server side. It is a react server component.

```typescript
async function MDXRemote(props: MDXRemoteProps): Promise<React.JSX.Element> {}
```

The `MDXRemote` component takes `MDXRemoteProps` and returns `React.JSX.Element` as a promise.

**Props of the `MDXRemote` component**

```typescript
type MDXRemoteProps = {
  source: Compatible;
  options?: MDXRemoteOptions;
  components?: MDXComponents;
  onError?: React.ComponentType<{ error: Error }>
};
```

`source` accepts the same values as in [`evaluate`](#the-evaluate-function).

The `MDXRemote` has **internal error handling mechanism** as much as it can, in order to do so, it takes **`onError`** prop in addition to `evaluate` function.

> [!CAUTION]
> The eval of the compiled source returns a module `MDXModule` and may throw errors during execution, such as *syntax errors*, *module resolution errors*, or *module initialization errors*. These errors are handled internally. Errors that occur later during the React rendering process may require an **ErrorBoundary**.

```tsx
import { Suspense } from "react";
import { MDXRemote, type MDXRemoteOptions } from "next-mdx-remote-client/rsc";

import { ErrorComponent, LoadingComponent } from "../components";
import { components } from "../mdxComponents";

export default async function MDXComponent({ source }: {source?: string}) {
  if (!source) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  const options: MDXRemoteOptions = {
    /* */
  };

  return (
    <Suspense fallback={<LoadingComponent />}>
      <MDXRemote
        source={source}
        options={options}
        components={components}
        onError={ErrorComponent}
      />
    </Suspense>
  );
};
```

### The MDXRemote options (`MDXRemoteOptions`)

All options are optional.

```typescript
type MDXRemoteOptions = {
  mdxOptions?: EvaluateMdxOptions;
  modules?: Modules;
  sources?: Sources;
  sourcesCompilation?: "compile-once" | "compile-per-occurrence";
  disableExports?: boolean;
  disableImports?: boolean;
  disableRuntimeCache?: boolean;
  parseFrontmatter?: boolean;
  scope?: Record<string, unknown>;
  vfileDataIntoScope?: VfileDataIntoScope;
  disableNativeImports?: boolean;
  debugNativeImports?: boolean;
};
```

The details are the same with the [EvaluateOptions](#the-evaluate-options-evaluateoptions).

## The part associated with Next.js `pages` router

_Go to [the part associated with Next.js app router](#the-part-associated-with-nextjs-app-router)_

**`next-mdx-remote-client`** exposes **`serialize`**, **`hydrate`** functions and **`MDXClient`** component for **"pages" router**.

The `serialize` function is used on the server side in "pages" router, while as the `hydrate` and the `MDXClient` are used on the client side in "pages" router. That is why the "serialize" function is purposefully isolated considering it is intended to run on the server side.

Let's give some examples how to use **`next-mdx-remote-client`** in "pages" router first, then explain the exposed functions and component.

### Examples for `pages` router

See a **demo application** with **`pages` router**,  visit [source code](https://github.com/talatkuyuk/next-mdx-remote-client-in-pages-router) or [living web site](https://nmrc-in-pages-router.vercel.app/).

#### An example with `javascript`

```jsx
import { serialize } from 'next-mdx-remote-client/serialize';
import { MDXClient } from 'next-mdx-remote-client';

import ErrorComponent from '../components/ErrorComponent';
import Test from '../mdxComponents/Test';

const components = { 
  Test,
  wrapper: ({children}) => <div className="mdx-wrapper">{children}</div>,
}

export default function Page({ mdxSource }) {
  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  return <MDXClient {...mdxSource} components={components} />;
}

export async function getStaticProps() {
  const source = "Some **bold text** in MDX, with a component <Test />";

  const mdxSource = await serialize({source});

  return { props: { mdxSource } };
}
```

#### An example with `typescript`, parsing frontmatter and providing custom data with scope

```tsx
import { MDXClient, type MDXComponents } from 'next-mdx-remote-client';
import { serialize } from "next-mdx-remote-client/serialize";
import type { SerializeOptions, SerializeResult } from "next-mdx-remote-client/serialize";

import { calculateSomeHow, getSourceSomeHow } from "../utils";
import ErrorComponent from '../components/ErrorComponent';
import Test from '../mdxComponents/Test';

type Scope = {
  readingTime: string;
};

type Frontmatter = {
  title: string;
  author: string;
};

const components: MDXComponents = { 
  Test,
  wrapper: function ({ children }: React.ComponentPropsWithoutRef<"div">) {
    return <div className="mdx-wrapper">{children}</div>;
  },
}

type Props = {
  mdxSource?: SerializeResult<Frontmatter, Scope>;
}

export default function Page({ mdxSource }: Props) {
  if (!mdxSource) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  return (
    <>
      <h1>{mdxSource.frontmatter.title}</h1>
      <p>Written by {mdxSource.frontmatter.author}; read in {mdxSource.scope.readingTime}</p>
      <MDXClient {...mdxSource} components={components} />
    </>
  );
}

export async function getStaticProps() {
  const source = await getSourceSomeHow();

  if (!source) return { props: {} };

  const options: SerializeOptions<Scope> = {
    disableImports: true,
    mdxOptions: {
      // ...
    },
    parseFrontmatter: true,
    scope: {
      readingTime: calculateSomeHow(source),
    },
  };

  const mdxSource = await serialize<Frontmatter, Scope>({source, options});

  return { props: { mdxSource } };
}
```

#### An example with creating a table of contents (TOC)

I assume you have a MDX content having `<TableOfContentComponent />` inside; and you've provided it in MDX components.

```markdown
---
title: My Article
---
# {frontmatter.title}

<TableOfContentComponent toc={toc} />

rest of the article...
```

You can have a look at an example [TableOfContentComponent](https://github.com/talatkuyuk/next-mdx-remote-client-in-pages-router/blob/main/mdxComponents/Toc.tsx) in the demo application.

In order to create a table of contents (TOC) I use **`remark-flexible-toc`** in the remark plugins and pass the table of contents objects `vFile.data.toc` into the `scope` via the option `vfileDataIntoScope`.

That's it! So easy!

> [!NOTE]
> A heading that contains a value, such as `# {frontmatter.title}`, has no text for the table of contents yet, because plugins run before the MDX does. See [a heading that contains a value](docs/source-composition.md#a-heading-that-contains-a-value) for the solution.

```tsx
import { MDXClient, type MDXComponents } from 'next-mdx-remote-client';
import { serialize } from "next-mdx-remote-client/serialize";
import type { SerializeOptions, SerializeResult } from "next-mdx-remote-client/serialize";
import remarkFlexibleToc, {type TocItem} from "remark-flexible-toc"; // <---------

import { calculateSomeHow, getSourceSomeHow } from "../utils";
import { ErrorComponent, TableOfContentComponent } from '../components';
import { Test } from '../mdxComponents';

type Scope = {
  readingTime: string;
};

type Frontmatter = {
  title: string;
  author: string;
};

const components: MDXComponents = { 
  Test,
  wrapper: function ({ children }: React.ComponentPropsWithoutRef<"div">) {
    return <div className="mdx-wrapper">{children}</div>;
  },
}

type Props = {
  mdxSource?: SerializeResult<Frontmatter, Scope & {toc: TocItem[]}>;
}

export default function Page({ mdxSource }: Props) {
  if (!mdxSource) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  return (
    <>
      <h1>{mdxSource.frontmatter.title}</h1>
      <p>Written by {mdxSource.frontmatter.author}; read in {mdxSource.scope.readingTime}</p>
      <TableOfContentComponent toc={mdxSource.scope.toc /* <----- here added TOC */} />
      <MDXClient {...mdxSource} components={components} />
    </>
  );
}

export async function getStaticProps() {
  const source = await getSourceSomeHow();

  if (!source) return { props: {} };

  const options: SerializeOptions<Scope> = {
    disableImports: true,
    mdxOptions: {
      remarkPlugins: [
        // ...
        remarkFlexibleToc, // <---------
      ], 
    },
    parseFrontmatter: true,
    scope: {
      readingTime: calculateSomeHow(source),
    },
    vfileDataIntoScope: "toc", // <---------
  };

  const mdxSource = await serialize<Frontmatter, Scope>({source, options});

  return { props: { mdxSource } };
}
```

Actually, you may not need to access the "frontmatter" and "scope" in JSX, you can use them within MDX directly, and return just `<MDXClient />` only.

```tsx
// ...
const components: MDXComponents = { 
  TableOfContentComponent, // <---------
  wrapper: function ({ children }: React.ComponentPropsWithoutRef<"div">) {
    return <div className="mdx-wrapper">{children}</div>;
  },
}
// ...
export default function Page({ mdxSource }: Props) {
  // ...
  return (
    <MDXClient {...mdxSource} components={components} />
  );
}
```

_article.mdx_
```markdown
# {frontmatter.title}

Written by {frontmatter.author}; read in {readingTime}

<TableOfContentComponent toc={toc} />

rest of the article...
```

After the examples given, let's dive into the exposed functions and component by **`next-mdx-remote-client`** for "pages" router.

### The `serialize` function

_Go to the [hydrate](#the-hydrate-function) function_
_or the [MDXClient](#the-mdxclient-component) component_

```typescript
import { serialize } from "next-mdx-remote-client/serialize";
```

The `serialize` function is used for **compiling** MDX source. **It compiles MDX source into JavaScript without executing it**. It is intended to run on the server side, either at build time or at request time. The compiled source can then be executed and rendered using `hydrate`, `hydrateLazy`, `MDXClient`, or `MDXClientLazy`.

> [!WARNING]
> The `serialize` function is **async** function and intended to run on the server side, for example, within `getStaticProps` or `getServerSideProps` in the Pages Router, or within a Server Component in the App Router.
>
> Although it is technically possible to run it in the browser (for example in a `useEffect`), this is not recommended, as it would include the MDX compiler and its dependencies in the client bundle.

```typescript
async function serialize(props: SerializeProps): Promise<SerializeResult> {}
```

The `serialize` function takes `SerializeProps` and returns `SerializeResult` as a promise.

**Props of the `serialize` function**

```typescript
type SerializeProps<TScope> = {
  source: Compatible;
  options?: SerializeOptions<TScope>;
};
```

`source` accepts the same values as in [`evaluate`](#the-evaluate-function).

**Result of the `serialize` function**

Either the `compiledSource` or the `error` exists, in addition to `frontmatter` and `scope`. With an `error`, `scope` has only the values you gave, without the values of the `vfileDataIntoScope` option.

```typescript
type SerializeResult<TFrontmatter, TScope> = 
({ compiledSource: string } | { error: Error })
& {
  frontmatter: TFrontmatter;
  scope: TScope;
};
```

The `serialize` function has **internal error handling mechanism** for the MDX syntax errors. The catched error is serialized via **`serialize-error`** and attached into the serialize results, further you can deserialize the error on the client, if necessary. **You don't need to implement error handling by yourself.**

> [!IMPORTANT]
> This `error` is a plain object, although its type is `Error`, because Next.js sends it to the browser as JSON. `error instanceof Error` is `false`, and `String(error)` is `"[object Object]"`. Show `error.message` instead.

```tsx
import { serialize, type SerializeOptions } from "next-mdx-remote-client/serialize";
import type { Frontmatter, Scope } from "./types"

export async function getStaticProps() {
  const source = await getSourceSomeHow();

  if (!source) {
    return { props: {} };
  }

  const options: SerializeOptions = {
    /* */
  };

  const mdxSource = await serialize<Frontmatter, Scope>({
    source,
    options,
  });

  return {
    props: {
      mdxSource,
    },
  };
}
```

If you provide the generic **type parameters**, as in `await serialize<Frontmatter, Scope>({ source, options })`, the returned `frontmatter` and `scope` will have the specified types. Otherwise, both default to `Record<string, unknown>`.

> [!WARNING]
> Pay attention to the order of the generic type parameters.\
> \
> The type parameters `Frontmatter` and `Scope` should extend `Record<string, unknown>`. You should use **`type`** instead of **`interface`** for type parameters otherwise, you will receive an error saying `Type 'Xxxx' does not satisfy the constraint 'Record<string, unknown>'.` See this [issue](https://github.com/ipikuka/next-mdx-remote-client/issues/2) for more explanation.

The `nextjs` will send the `mdxSource` ((**`compiledSource`** or **`error`**) + **`frontmatter`** + **`scope`**) to client side.

**On client side, you need first to narrow the `mdxSource` by checking `if ("error" in mdxSource) {}`.**

```tsx
type Props = {
  mdxSource?: SerializeResult<Frontmatter, Scope>;
}

export default function Page({ mdxSource }: Props) {
  // ...

  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  // ...
};
```

### Keep the error details on the server

The original error is in `error.cause`, but as a plain object, because Next.js sends the result to the browser as JSON. So read `cause.stack` without `instanceof Error`. When a plugin throws, `cause.stack` shows the file and the line in that plugin. For a mistake in the MDX itself, `cause.stack` is empty, and `error.message` shows the place in the source.

This also means that the visitors of your page can read the `error`. Its `stack` and `cause` can contain file paths of your server. To keep them private, log the details on the server, and send only the name and the message to the page:

```tsx
import { serialize, type SerializeResult } from "next-mdx-remote-client/serialize";

function omitErrorDetails<
  TFrontmatter extends Record<string, unknown>,
  TScope extends Record<string, unknown>,
>(
  mdxSource: SerializeResult<TFrontmatter, TScope>,
): SerializeResult<TFrontmatter, TScope> {
  if (!("error" in mdxSource)) return mdxSource;

  const { name, message, cause } = mdxSource.error;

  // These stay on the server
  console.error(message);
  if (cause instanceof Object && "stack" in cause && cause.stack) console.error(cause.stack);

  return { ...mdxSource, error: { name, message } };
}

export async function getStaticProps() {
  const mdxSource = await serialize({ source, options });

  return { props: { mdxSource: omitErrorDetails(mdxSource) } };
}
```

The page works as before: `mdxSource.error.message` is still there.

### The serialize options (`SerializeOptions`)

All options are optional.

```typescript
type SerializeOptions<TScope> = {
  mdxOptions?: SerializeMdxOptions;
  enableModuleResolution?: boolean;
  sources?: Sources;
  sourcesCompilation?: "compile-once" | "compile-per-occurrence";
  disableExports?: boolean;
  disableImports?: boolean;
  parseFrontmatter?: boolean;
  scope?: TScope;
  vfileDataIntoScope?: VfileDataIntoScope;
};
```

Serialization shares the `disableExports`, `disableImports`, `parseFrontmatter`, `scope`, and `vfileDataIntoScope` options with [evaluate](#the-evaluate-options-evaluateoptions).

#### `mdxOptions`

It is a **`SerializeMdxOptions`** option to be passed to **`@mdx-js/mdx`** compiler.

```typescript
import { type CompileOptions as OriginalCompileOptions } from "@mdx-js/mdx";

type SerializeMdxOptions = Omit<
  OriginalCompileOptions,
  "outputFormat" | "providerImportSource"
>;
```

As you see, some of the options are omitted and opinionated within the package. For example the `outputFormat` is always `function-body` by default. Visit https://mdxjs.com/packages/mdx/#compileoptions for available mdxOptions.

```typescript
const options: SerializeOptions = {
  // ...
  mdxOptions: {
    format: "mdx",
    baseUrl: import.meta.url,
    development: true,
    remarkPlugins: [/* */],
    rehypePlugins: [/* */],
    recmaPlugins: [/* */],
    remarkRehypeOptions: {handlers: {/* */}},
    // ...
  },
};
```

When using relative imports in MDX, **`baseUrl`** should represent the location of the MDX document. Keep in mind that `import.meta.url` refers to the URL of the JavaScript or TypeScript module in which `evaluate`, `MDXRemote`, or `serialize` is called, not the URL of the MDX document itself. If the MDX document is located elsewhere, construct an appropriate URL that represents its location. See [import with a relative path](docs/module-resolution.md#3-import-with-a-relative-path) for examples.

If the MDX itself uses `import.meta.url` or a relative `import()`, `serialize` writes `baseUrl` into `compiledSource`, which goes to the browser. Use a public URL, such as `https://example.com/posts/hello.mdx`, if you do not want to show a file path of your server there.

#### `enableModuleResolution`

It is a **boolean** option that enables the [Module Resolution Feature](#module-resolution-feature-mrf). By default it is **false**.

```typescript
const options: SerializeOptions = {
  enableModuleResolution: true,
};
```

`evaluate` does not need this option, because it receives `modules`. `serialize` does not: you pass the registry later to `hydrate`, `hydrateLazy`, `MDXClient`, or `MDXClientLazy`, so this option tells `serialize` to expect it. An import that is not registered is an error; there is no native import in the browser.

#### `sources` and `sourcesCompilation`

They enable [SCF](#source-composition-feature-scf) or [SICF](#source-instance-composition-feature-sicf) and work as in the evaluate options, see [`sources`](#sources) and [`sourcesCompilation`](#sourcescompilation). The imported documents are compiled on the server and included in the result, so the client side needs nothing extra.

```typescript
const options: SerializeOptions = {
  sources: {
    "https://example.com/content/Intro.mdx": introSource,
  },
  mdxOptions: { baseUrl: "https://example.com/content/Article.mdx" },
};
```

An import that is not in `sources` is an error, unless `enableModuleResolution` is `true` and the module is in the client `modules`.

Import `operateInComposedAst` and `operateOnlyInComposedAst` from `next-mdx-remote-client/serialize` to analyze the article together with its imported documents. See [Composed AST (CAST)](docs/source-composition.md#composed-ast-cast).

> [!WARNING]
> Here I need to mention about the `scope` option again for the `serialize`.\
> \
> **scope**\
> \
> Actually, the `serialize` doesn't do so much with the `scope` except you provide the option `vfileDataIntoScope` for passing data from `vfile.data` into the `scope`. Since the `scope` is passed from the server to the client by `nextjs`, the `scope` must be serializable. The `scope` can not hold **function**, **component** , **Date**, **undefined**, **Error object** etc.\
> \
> If the scope has to have **unserializable** information or if you don't need or don't want to pass the `scope` into the `serialize`, you can pass it into `hydrate` or `MDXClient` directly on the client side.

### The `hydrate` function

_Go to the [serialize](#the-serialize-function) function_
_or the [MDXClient](#the-mdxclient-component) component_

```typescript
import { hydrate } from "next-mdx-remote-client/csr";
```

The `hydrate` function is used for **constructing a function from the compiled MDX source and executing it**, retrieving the MDX module exports, and returning the React element representing the MDX content. It supports both server-side rendering (SSR) and client-side rendering (CSR).

```typescript
function hydrate(props: HydrateProps): HydrateResult {}
```

The `hydrate` function takes `HydrateProps` and returns `HydrateResult`. The `hydrate` has no "options" parameter.

**Props of the `hydrate` function**

```typescript
type HydrateProps = {
  compiledSource: string;
  modules?: Modules;
  frontmatter?: Record<string, unknown>;
  scope?: Record<string, unknown>;
  components?: MDXComponents;
  disableParentContext?: boolean;
  disableRuntimeCache?: boolean;
};
```

The `modules` prop is an optional module registry containing preloaded module namespaces. It is used with MDX compiled using `enableModuleResolution: true` during serialize; otherwise leave it out. Documents composed with SCF or SICF are already part of `compiledSource`. For `MDXClient` and `MDXClientLazy`, keep the `modules` reference stable across renders to avoid unnecessary MDX re-execution. See the [module resolution tutorial](docs/module-resolution.md) for more details.

The prop `disableParentContext` is a feature of **`@mdx-js/mdx`**. If it is `true`, the mdx components provided by parent `MDXProvider`s are going to be disregarded.

The prop `disableRuntimeCache` defaults to `false` and has the same behavior as the [evaluate option](#disableruntimecache). It applies to `hydrate`, `hydrateLazy`, `MDXClient`, `MDXClientLazy` and their experimental async counterparts.

**Result of the `hydrate` function**

```typescript
type HydrateResult = {
  content: React.JSX.Element;
  mod: Record<string, unknown> & { default?: MDXContent };
  error?: Error;
};
```

After execution succeeds, `mod` contains the compiled MDX component under `default` and the named exports. Pending hydration and error results have an empty `mod`.

> [!TIP]
> If you need to get the **exports** from MDX --> use **`hydrate`**\
> If you don't need --> use **`MDXClient`**

The `hydrate` has **internal error handling mechanism** as much as it can, in order to do so, it returns an **`error`** object if it is catched.

> [!CAUTION]
> The eval of the compiled source returns a module `MDXModule` and may throw errors during execution, such as *syntax errors*, *module resolution errors*, or *module initialization errors*. These errors are handled internally. Errors that occur later during the React rendering process may require an **ErrorBoundary**.

```tsx
import { hydrate, type SerializeResult } from "next-mdx-remote-client/csr";

import { ErrorComponent, TableOfContentComponent } from "../components";
import { components } from "../mdxComponents";
import type { Frontmatter, Scope } from "../types"

type Props = {
  mdxSource?: SerializeResult<Frontmatter, Scope>;
}

export default function Page({ mdxSource }: Props) {
  if (!mdxSource) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  // Now, mdxSource has {compiledSource, frontmatter, scope}

  const { content, mod, error } = hydrate({ ...mdxSource, components });

  if (error) {
    return <ErrorComponent error={error} />;
  }

  // You can use the "mod" object for exported information from the MDX as you wish

  return (
    <>
      <h1>{mdxSource.frontmatter.title}</h1>
      <div><em>{mod.something}</em></div>
      <TableOfContentComponent toc={mdxSource.scope.toc} />
      {content}
    </>
  );
};
```

In the above example, I assume you use **`remark-flexible-toc`** remark plugin in order to collect the headings from MDX content, and you pass that information into the `scope` via `vfileDataIntoScope` option within the serialize on the server side.

#### Keep the state of the components in MDX

`hydrate` runs the MDX again every time your component renders. The components in the MDX are then mounted again and lose their state: a counter goes back to `0`, and an opened accordion closes.

If you don't need `mod`, use [`MDXClient`](#the-mdxclient-component), which keeps the state.

If you need `mod`, call `hydrate` in `useMemo`:

```tsx
import { useMemo } from "react";
import { hydrate, type SerializeResult } from "next-mdx-remote-client/csr";

import { ErrorComponent } from "../components";
import { components } from "../mdxComponents";

type CompiledSource = Extract<SerializeResult, { compiledSource: string }>;

function Article({ mdxSource }: { mdxSource: CompiledSource }) {
  const { content, mod, error } = useMemo(
    () => hydrate({ ...mdxSource, components }),
    [mdxSource],
  );

  if (error) return <ErrorComponent error={error} />;

  return (
    <>
      <em>{String(mod.something)}</em>
      {content}
    </>
  );
}

export default function Page({ mdxSource }: { mdxSource: SerializeResult }) {
  if ("error" in mdxSource) return <ErrorComponent error={mdxSource.error} />;

  return <Article mdxSource={mdxSource} />;
}
```

`Article` is a separate component because React does not allow a hook such as `useMemo` after an early `return`. If you create `components` inside your component, add it to the dependencies and keep its reference stable.

### The `MDXClient` component

_Go to the [serialize](#the-serialize-function) function_
_or the [hydrate](#the-hydrate-function) function_

```typescript
import { MDXClient } from "next-mdx-remote-client/csr";
```

The `MDXClient` component is used for executing compiled MDX source and rendering the MDX content. It is a React Client Component that supports both server-side rendering (SSR) and client-side rendering (CSR).

```typescript
function MDXClient(props: MDXClientProps): React.JSX.Element {}
```

The `MDXClient` component takes `MDXClientProps` and returns `React.JSX.Element`. The `MDXClient` has no "options" parameter like `hydrate`.

**Props of the `MDXClient` component**

```typescript
type MDXClientProps = {
  compiledSource: string;
  modules?: Modules;
  frontmatter?: Record<string, unknown>;
  scope?: Record<string, unknown>;
  components?: MDXComponents;
  disableParentContext?: boolean;
  disableRuntimeCache?: boolean;
  onError?: React.ComponentType<{ error: Error }>
};
```

The `modules` prop is an optional module registry containing preloaded module namespaces. It is used with MDX compiled using `enableModuleResolution: true` during serialize; otherwise leave it out. Documents composed with SCF or SICF are already part of `compiledSource`. For `MDXClient` and `MDXClientLazy`, keep the `modules` reference stable across renders to avoid unnecessary MDX re-execution. See the [module resolution tutorial](docs/module-resolution.md) for more details.

The prop `disableParentContext` is a feature of **`@mdx-js/mdx`**. If it is `true`, the mdx components provided by parent `MDXProvider`s are going to be disregarded.

The prop `disableRuntimeCache` defaults to `false` and has the same behavior as the [evaluate option](#disableruntimecache). It applies to `hydrate`, `hydrateLazy`, `MDXClient`, `MDXClientLazy` and their experimental async counterparts.

For `MDXClient` and `MDXClientLazy`, changing this prop between enabled and disabled triggers a new MDX execution and may remount the rendered content. Leaving it unchanged preserves the usual execution memoization. Omitting it is equivalent to `false`. The experimental async APIs use the value at mount, as with their other execution inputs.

> [!TIP]
> If you need to get the **exports** from MDX --> use **`hydrate`**\
> If you don't need --> use **`MDXClient`**

The `MDXClient` has **internal error handling mechanism** as much as it can, in order to do so, it takes **`onError`** prop in addition to `hydrate` function.

> [!CAUTION]
> The eval of the compiled source returns a module `MDXModule` and may throw errors during execution, such as *syntax errors*, *module resolution errors*, or *module initialization errors*. These errors are handled internally. Errors that occur later during the React rendering process may require an **ErrorBoundary**.

```tsx
import { MDXClient, type SerializeResult } from "next-mdx-remote-client/csr";

import { ErrorComponent, TableOfContentComponent } from "../components";
import { components } from "../mdxComponents";
import type { Frontmatter, Scope } from "../types"

type Props = {
  mdxSource?: SerializeResult<Frontmatter, Scope>;
}

export default function Page({ mdxSource }: Props) {
  if (!mdxSource) {
    return <ErrorComponent error={new Error("The source could not be found!")} />;
  }

  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  // Now, mdxSource has {compiledSource, frontmatter, scope}

  return (
    <>
      <h1>{mdxSource.frontmatter.title}</h1>
      <TableOfContentComponent toc={mdxSource.scope.toc} />
      <MDXClient
        {...mdxSource}
        components={components}
        onError={ErrorComponent}
      />
    </>
  );
};
```

In the above example, I assume you use **`remark-flexible-toc`** remark plugin in order to collect the headings from MDX content, and you pass that information into the `scope` via `vfileDataIntoScope` option within the serialize on the server side.

### The `hydrateLazy` function and the `MDXClientLazy` component

**`next-mdx-remote-client`** exports additional versions, say, the `hydrateLazy` and the `MDXClientLazy`, which both **have the same _functionality_, _props_, _results_** with the `hydrate` and the `MDXClient`, correspondently.

**The difference is when the browser work starts.** You can use `hydrateLazy` or `MDXClientLazy` in order to defer client-side hydration work and let the browser become interactive sooner.

```typescript
import { hydrateLazy, MDXClientLazy } from "next-mdx-remote-client/csr";
```

When using `hydrateLazy`, the `mod` object contains the MDX exports immediately on the server. On the client, it is empty `{}` until the deferred execution runs.

In the browser, both execution and rendering wait for the scheduled callback. See the [lazy hydration timing comparison](docs/migration-guide-v1-v2-to-v3.md#lazy-hydration-timing) when upgrading from v2.

The internal scheduler uses `requestIdleCallback` and `cancelIdleCallback` when both are available. If the page stays busy, it does not wait for an idle moment longer than about 5 seconds. Without these functions, it uses a timer with a 1 ms delay (not a guaranteed idle period). Pending callbacks are canceled on cleanup. No browser globals are added or modified.

> [!IMPORTANT]
> Lazy hydration is most useful when the user already receives HTML from SSR. In that case, the content is visible immediately, while the client-side MDX work is deferred.

> [!NOTE]
> Lazy hydration defers hydration of the components on the client. This is an optimization technique to improve the initial load of the application, but may introduce unexpected delays in interactivity for any dynamic content within the MDX content.
>
> This adds an additional wrapping `div` around the rendered MDX, which is necessary to avoid hydration mismatches during render.
>
> _For further explanation about lazy hydration, see [`next-mdx-remote`](https://github.com/hashicorp/next-mdx-remote) notes._

### The `hydrateAsync` function and the `MDXClientAsync` component

> [!WARNING]
> These experimental APIs are deprecated and retained for backward compatibility.

These APIs were originally introduced to explore asynchronous MDX execution and module imports in the browser.

With the introduction of [module resolution](#module-resolution-feature-mrf), registry-backed imports can now be handled synchronously using `hydrate`, `hydrateLazy`, `MDXClient`, and `MDXClientLazy`.

Asynchronous module loading and user-authored top-level `await` in CSR are separate concerns and may be explored in future versions.

```typescript
import { hydrateAsync, MDXClientAsync } from "next-mdx-remote-client/csr";
```

### The `MDXProvider` component

The package exports the `MDXProvider` from **`@mdx-js/react`**, in order the developers don't need to install **`@mdx-js/react`**.

```typescript
import { MDXProvider } from "next-mdx-remote-client/csr";
```

The `<MDXProvider />` makes the mdx components available to any `<MDXClient />` or `hydrate's { content }`  being rendered in the application, as a child status of that provider. 

For example, you can wrap the whole application so as **you do not need to supply the mdx components into any `<MDXClient />` or `hydrate's { content }`.**

```tsx
import { MDXProvider } from 'next-mdx-remote-client';

import { components } from "../mdxComponents"; 

export default function App({ Component, pageProps }) {
  return (
    <MDXProvider components={components}>
      <Component {...pageProps} />
    </MDXProvider>
  )
}
```

> [!NOTE]
> How this happens, because **`next-mdx-remote-client`** injects the `useMdxComponents` context hook from **`@mdx-js/react`** during the function construction of the compiled source, internally. Pay attention that it is valid for only `MDXClient` and `hydrate` functions.

> [!CAUTION]
> `MDXProvider` does not affect `MDXRemote` or `evaluate`, since React Server Components cannot consume React context. **However, it works with the CSR APIs within Client Components in both the App Router and the Pages Router.**

## Module Resolution Feature (MRF)

Starting in v3.1.0, **remote MDX can import** npm packages, local modules, components and assets from your application. Register the modules under the names that the MDX uses.

```mdx
import { format } from "date-fns";

Today is {format(new Date(), "yyyy-MM-dd")}.
```

**In the `app` router**, pass the registry in the options:

```tsx
import * as DateFns from "date-fns";
import { MDXRemote } from "next-mdx-remote-client/rsc";

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      options={{
        modules: { "date-fns": DateFns },
      }}
    />
  );
}
```

**In the `pages` router**, set `enableModuleResolution: true` in `serialize` and pass the registry to the client component:

```tsx
import * as DateFns from "date-fns";
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize, type SerializeResult } from "next-mdx-remote-client/serialize";

// keep the registry outside the component, so its reference stays stable
const modules = { "date-fns": DateFns };

export default function Page({ mdxSource }: { mdxSource: SerializeResult }) {
  if ("error" in mdxSource) return <p>{mdxSource.error.message}</p>;

  return (
    <MDXClient
      {...mdxSource}
      modules={modules}
    />
  );
}

export async function getStaticProps() {
  const mdxSource = await serialize({
    source,
    options: { enableModuleResolution: true },
  });

  return { props: { mdxSource } };
}
```

An import that is not registered falls back to a native import on the server in the `app` router, and is an error in the `pages` router.

See the **[module resolution guide](docs/module-resolution.md)** for relative imports, automatic file discovery and reusable MDX documents, and the [bundler supplement](docs/module-resolution-webpack.md) for Webpack.

## Source Composition Feature (SCF)

Starting in v3.1.0, **an MDX document can import other MDX documents** that you supply as raw strings. Register each document in `sources` under its URL.

```mdx
import Note from "./note.mdx";

# My Article

<Note />
```

`baseUrl` is the URL of the article. The relative import `./note.mdx` is resolved against it, and the result must match a key in `sources`. The URLs are only identifiers; nothing is fetched.

**In the `app` router**, pass the sources in the options:

```tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      options={{
        sources: {
          "https://example.com/note.mdx": "This is a **reusable note**.",
        },
        mdxOptions: {
          baseUrl: "https://example.com/article.mdx",
        },
      }}
    />
  );
}
```

**In the `pages` router**, pass the same options to `serialize`. The client component needs nothing extra:

```tsx
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize, type SerializeResult } from "next-mdx-remote-client/serialize";

export default function Page({ mdxSource }: { mdxSource: SerializeResult }) {
  if ("error" in mdxSource) return <p>{mdxSource.error.message}</p>;

  return <MDXClient {...mdxSource} />;
}

export async function getStaticProps() {
  const mdxSource = await serialize({
    source,
    options: {
      sources: {
        "https://example.com/note.mdx": "This is a **reusable note**.",
      },
      mdxOptions: {
        baseUrl: "https://example.com/article.mdx",
      },
    },
  });

  return { props: { mdxSource } };
}
```

Source composition (SCF) does not require module resolution (MRF). If your documents also import packages or components, use both: add `modules` in the `app` router, or set `enableModuleResolution: true` and supply `modules` on the client in the `pages` router.

Wrapped with `operateOnlyInComposedAst`, remark and rehype plugins can also analyze the article together with its partials, for example to build a single table of contents.

See the **[source composition guide](docs/source-composition.md)** for nested documents, automatic file discovery, Composed AST (CAST) and the Pages Router.

## Source Instance Composition Feature (SICF)

Source instance composition (SICF) is an alternative to source composition (SCF) for articles that use the same document more than once. Supply `sources` as for SCF, and set `sourcesCompilation` to `"compile-per-occurrence"`.

```mdx
import Note from "./note.mdx";

# My Article

<Note />

<Note />
```

Suppose `note.mdx` contains the heading `## Usage`. SCF compiles the note once and shares it, so both headings get the same ID. **The advantage of SICF over SCF is that it compiles each `<Note />` separately, so a plugin can find out which `<Note />` a heading belongs to.**

`getSourceInstanceId` provides this information. The `prefix` option of [`rehype-flexible-slug`](https://github.com/ipikuka/rehype-flexible-slug) can use it to give each heading a different ID:

```tsx
import { MDXRemote, getSourceInstanceId } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const instanceId = getSourceInstanceId(node);
    return instanceId ? `${instanceId}-` : "";
  },
};

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      options={{
        sources: {
          "https://example.com/note.mdx": "## Usage\n\nThis is a **reusable note**.",
        },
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

| | `getSourceInstanceId(node)` | Heading ID with SICF | Heading ID with SCF |
| --- | --- | --- | --- |
| First `<Note />` | `note` | `note-usage` | `usage` |
| Second `<Note />` | `note-1` | `note-1-usage` | `usage` |

**In the `pages` router**, pass the same options to `serialize`, and import `getSourceInstanceId` from `next-mdx-remote-client/serialize`.

If each use does not need different output, prefer SCF. SICF compiles more and, in the `pages` router, sends a larger payload.

See the **[source instance composition guide](docs/source-instance-composition.md)** for a detailed comparison with source composition (SCF), nested documents, Composed AST (CAST) and limits.

## MDX Components

You can provide a map of custom MDX components, which is a feature of **`@mdx-js/mdx`**, in order to replace HTML tags (see [the list of markdown syntax and equivalent HTML tags](https://mdxjs.com/table-of-components)) with the custom components.

Typescript users can use `MDXComponents` from `mdx/types`, which is exported by this package as well.

`../mdxComponents/index.ts`
```tsx
import { type MDXComponents } from "next-mdx-remote-client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";

import { Typography } from "@material-ui/core";
import { motion } from 'framer-motion'

import Hello from "./Hello";
import CountButton from "./CountButton";
import BlockQuote, { default as blockquote } from "./BlockQuote";
import pre from "./pre";

const DynamicComponent = dynamic(() => import("./dynamic"));

export const mdxComponents: MDXComponents = {
  Hello,
  CountButton,
  // TypeScript does not accept the result of `dynamic()` here, so wrap it in a function
  Dynamic: (props: React.ComponentProps<typeof DynamicComponent>) => (
    <DynamicComponent {...props} />
  ),
  Image,
  Link,
  motion: { div: () => <div>Hello world</div> },
  h2: (props: React.ComponentPropsWithoutRef<"h2">) => (
    <Typography variant="h2" {...props} />
  ),
  strong: (props: React.ComponentPropsWithoutRef<"strong">) => (
    <strong className="custom-strong" {...props} />
  ),
  em: (props: React.ComponentPropsWithoutRef<"em">) => (
    <em className="custom-em" {...props} />
  ),
  pre,
  blockquote,
  BlockQuote,
  wrapper: (props: { children: any }) => {
    return <div id="mdx-layout">{props.children}</div>;
  }
};
```

> [!NOTE]
> The **`wrapper`** is a special key, if you want to wrap the MDX content with a HTML container element.

`./data/my-article.mdx`
```markdown
---
title: "My Article"
author: "ipikuka"
---
_Read in {readingTime}, written by <Link href="#">**{frontmatter.author}**</Link>_

# {frontmatter.title}

## Sub heading for custom components

<Hello name={foo} />

<CountButton />

<Dynamic />

<Image src="/images/cover.png" alt="cover" width={180} height={40} />

<BlockQuote>
  I am blackquote content
</BlockQuote>

<motion.div animate={{ x: 100 }} />

## Sub heading for some markdown elements

![cover](/images/cover.png)

Here is _italic text_ and **strong text**

> I am blackquote content
```

### Passing components to MDX

There is more than one way to give a component to MDX:

| Your case | What to do |
| --- | --- |
| The MDX uses `<Button />` without an `import` | Use the `components` prop, as above |
| The MDX imports your own `.tsx` or `.jsx` component | Register it in [`modules`](#module-resolution-feature-mrf) |
| The MDX imports a component from an npm package | Register the package in [`modules`](#module-resolution-feature-mrf) |
| The MDX imports a `.mjs` component that your application does not bundle (`app` router) | Set `mdxOptions.baseUrl` and leave it to Node.js. Add the plugin [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react), so that the component can use hooks |

Register a component with `import * as`. It covers the default export and the named exports together:

```tsx
import * as BadgeModule from "@/components/badge";

const options = {
  modules: { "@/components/badge": BadgeModule },
};
```

```mdx
import Badge, { Pill } from "@/components/badge"

<Badge>new</Badge> <Pill>v3</Pill>
```

A component that uses state or effects needs `"use client"` at the top of its file, as usual in the `app` router.

> [!WARNING]
> In the `app` router, a component that is not in `modules` is loaded by Node.js and gets a different copy of React. If it calls a hook, the page fails with `Cannot read properties of null (reading 'useId')`, or the name of another hook. Register the component to fix it. If you cannot, use [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react). See [components and hooks](docs/module-resolution.md#components-and-hooks).

## Utility `getFrontmatter`

The package exports one utility **`getFrontmatter`** which is **for getting frontmatter without compiling the source**. You can get the fronmatter and the stripped source by using the `getFrontmatter` which employs the same frontmatter extractor **`vfile-matter`** used within the package.

```typescript
import { getFrontmatter } from "next-mdx-remote-client/utils";

const { frontmatter, strippedSource } = getFrontmatter<TFrontmatter>(source);
```

If you provide the generic **type parameter**, it ensures the `frontmatter` gets the type `TFrontmatter`, otherwise `Record<string, unknown>` by default.

**If there is no frontmatter** in the source, the `frontmatter` will be **empty object `{}`**.

**If the frontmatter is invalid**, such as `title: Release: 2.0` without quotes, `getFrontmatter` throws the error, because its result has no `error` field. Use `try...catch` if you do not control the source.

> [!IMPORTANT]
> \
> If you use **`next-mdx-remote`** and want to get `frontmatter` without compiling the source !
> \
> The subpath **`next-mdx-remote-client/utils`** is isolated from other features of the package and it does cost minimum. **So, anyone can use `next-mdx-remote-client/utils` while using `next-mdx-remote`.**

## Utilities for remark and rehype plugins

Five functions tell a remark or rehype plugin where a node comes from and which values its MDX expressions see at run time. Import them from `next-mdx-remote-client/rsc` in the `app` router, or from `next-mdx-remote-client/serialize` in the `pages` router. Each accepts a node or a VFile. They never throw, and return `undefined` when there is nothing to report.

| Function | Answers the question |
| --- | --- |
| `getSourceId(node)` | Which document in `sources` does this node come from? |
| `getSourceInstanceId(node)` | Which `<Note />` does this node belong to: the first (`note`) or the second (`note-1`)? |
| `getSourceInstance(node)` | The same, together with its document and the document that contains it |
| `getSourceContext(node)` | Which `frontmatter` and `scope` values do the expressions of this node's document see? |
| `getSourceDeclarations(node)` | Which `import` and `export` statements does this node's document contain? |

For example, the article imports `note.mdx` and uses `<Note />` twice. `note.mdx` has `title: Note Title` in its frontmatter, and the options contain `scope: { version: "2.4.0" }`. For a node of `note.mdx`, such as a heading in it, the functions return:

| | With `sources` | With `sources` and `sourcesCompilation: "compile-per-occurrence"` |
| --- | --- | --- |
| `getSourceId` | `"https://example.com/note.mdx"` | `"https://example.com/note.mdx"` |
| `getSourceInstanceId` | `undefined` | First `<Note />`: `"note"`<br>Second `<Note />`: `"note-1"` |
| `getSourceInstance` | `undefined` | First `<Note />`: `{ sourceId: "https://example.com/note.mdx", instanceId: "note" }`<br>Second `<Note />`: the same `sourceId`, with `instanceId: "note-1"` |
| `getSourceContext` | `{ frontmatter: { title: "Note Title" }, version: "2.4.0" }` | The same values |
| `getSourceDeclarations` | The `import` and `export` statements of `note.mdx` | The same statements |

- **With `sources`**, `note.mdx` is compiled once and both `<Note />` share the result. A plugin cannot know which `<Note />` a heading belongs to, so `getSourceInstanceId` and `getSourceInstance` return `undefined`.
- **With `"compile-per-occurrence"`**, `note.mdx` is compiled once for each `<Note />`, so each one has its own name.
- **Without `sources`**, your plugins never see the content of `note.mdx`, only the article.
- **For a node of the article itself**, `getSourceContext` returns the frontmatter of the article and the `scope`, and `getSourceDeclarations` returns the statements of the article. The other three functions return `undefined`.
- Using **a composed AST (CAST) wrapper** in the plugin list does not change any of these results.

### `getSourceId`

It returns the `sources` key of the document that a node comes from. Nodes of the article itself have no key, so `getSourceId(file) === undefined` tells a plugin that it runs on the article. A plugin can use it to treat the article and each imported document differently, for example to give the headings of each document a prefix:

```tsx
import { getSourceId } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug, { type FlexibleSlugOptions } from "rehype-flexible-slug";

const slugOptions: FlexibleSlugOptions = {
  prefix(node) {
    const id = getSourceId(node);
    return id ? `${id.split("/").pop()?.replace(/\.mdx$/, "")}-` : "";
  },
};
```

With SCF, a document that is used twice is compiled once, so both uses have the same source ID. See [Composed AST (CAST)](docs/source-composition.md#composed-ast-cast) for a complete table of contents example.

### `getSourceInstanceId`

It returns the name of the use of a document that a node belongs to, in SICF: a readable name that is different for each use of the same document, for example `note` and `note-1`. It is a shortcut for `getSourceInstance(node)?.instanceId`. In SCF it returns `undefined`, because all uses share the same nodes. Use `getSourceInstanceId(node) ?? getSourceId(node)` if you want a value in both. The [SICF section](#source-instance-composition-feature-sicf) shows how to give each use its own heading IDs.

### `getSourceInstance`

It returns the use of a document that a node belongs to, in SICF: `{ sourceId, instanceId, parent? }`. `instanceId` is the value of `getSourceInstanceId`, and `parent` is the instance of the enclosing use, for example to build a prefix from the whole chain. A document that is imported but not placed as an element, such as `components={{ Avatar }}`, has a source ID and no instance. A VFile tells which use is being compiled.

### `getSourceContext`

It returns the values that the MDX expressions of the node's document see at run time: `frontmatter`, and every name of `scope`. Each imported document gets its own frontmatter, and with SICF each use gets its own result.

Unlike the three functions above, it does not need `sources`: it works in every compilation, also for an article without imports.

Slug and table of contents plugins read the text of a heading, but `# {frontmatter.title}` contains an expression, not text, so they produce an empty ID. With `getSourceContext`, a plugin can find the value that the expression will show:

```tsx
import { getSourceContext } from "next-mdx-remote-client/rsc";
import type { Root } from "hast";
import { visit } from "unist-util-visit";

function rehypeShowHeadingValues() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (!/^h[1-6]$/.test(node.tagName)) return;

      const context = getSourceContext(node);
      console.log(context?.frontmatter, context?.version);
    });
  };
}
```

For `scope: { version: "2.4.0" }` and a document with `title: Getting Started` in its frontmatter, this logs `{ title: "Getting Started" }` and `"2.4.0"`.

For heading IDs, use [`unified-mdx-expression-values`](https://github.com/ipikuka/unified-mdx-expression-values). It wraps a remark or rehype plugin: while the wrapped plugin runs, each expression in a heading is plain text with its value, and when the plugin finishes, the expressions are back. Plugins that are not wrapped see the expressions as before, and MDX still renders them at run time. Pass `getSourceContext` to it directly:

```tsx
import { evaluate, getSourceContext } from "next-mdx-remote-client/rsc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { withExpressionValues } from "unified-mdx-expression-values";

const { content } = await evaluate({
  source,
  options: {
    parseFrontmatter: true,
    scope: { version: "2.4.0" },
    mdxOptions: {
      rehypePlugins: [withExpressionValues(rehypeFlexibleSlug, getSourceContext)],
    },
  },
});
```

With `title: Getting Started` in the frontmatter, `## {frontmatter.title}` gets the ID `getting-started`, and `## What is new in {version}` gets `what-is-new-in-240`. In imported documents, each heading gets the values of its own document, and with SICF, of its own use. Names that a document declares with `export const` work too, from version 1.1.0 of `unified-mdx-expression-values`.

With CAST, wrap a table of contents over the article and its imported documents with `operateOnlyInComposedAst`, and pass [`getSourceDeclarations`](#getsourcedeclarations):

```tsx
operateOnlyInComposedAst(
  withExpressionValues(rehypeFlexibleToc, getSourceContext, {
    getDeclarations: getSourceDeclarations,
  }),
);
```

Without `getDeclarations`, the table of contents misses the value of an `export const`, or shows the value of the same name in `scope`. An ordinary plugin, such as the slug plugin above, does not need it, because it finds the `export const` in the tree.

To write such a plugin yourself, note that `getSourceContext(file)` returns the values of the document being compiled, for nodes that the plugin created and has not added to the tree yet.

Keep in mind:

- The values are not copied. Do not change them, because the page uses the same objects.
- Names declared in the MDX itself, such as `export const`, are not included. Use [`getSourceDeclarations`](#getsourcedeclarations) for them. `props` are not included either.
- In the `pages` router, the values are those passed to `serialize`. If the client passes a different `scope`, IDs built from it are not updated.
- Outside NMRC, for example with `@next/mdx`, the function returns `undefined`.

For a condition around a component, such as `{showFaq && <Faq />}`, the same package has `remarkMdxResolveExpressions`, which takes `getSourceContext` too. See [Show a document only sometimes](docs/source-composition.md#show-a-document-only-sometimes).

### `getSourceDeclarations`

It returns the `import` and `export` statements of the node's document, in document order. Like `getSourceContext`, it does not need `sources`.

For example, `note.mdx` declares a name and uses it in a heading:

```mdx
export const name = "local";

## Hi {name}
```

The page shows "Hi local", but `getSourceContext` returns only the frontmatter and the `scope`, so a plugin cannot find the value there. It has to look at the declarations:

```tsx
import { getSourceDeclarations } from "next-mdx-remote-client/rsc";
import type { Root } from "hast";
import { visit } from "unist-util-visit";

function rehypeShowDeclarations() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (!/^h[1-6]$/.test(node.tagName)) return;

      for (const declaration of getSourceDeclarations(node) ?? []) {
        console.log(declaration.value, declaration.data?.estree?.body);
      }
    });
  };
}
```

This logs `export const name = "local";` and its syntax tree.

Why not read these statements from the tree? In an ordinary plugin you can. But a **composed AST (CAST)** contains the article and its imported documents without their `import` and `export` statements, so a plugin wrapped with `operateOnlyInComposedAst` cannot find them there. This function gives each node the statements of its own document, also when two documents declare the same name.

Keep in mind:

- Look at the declarations before `getSourceContext`. If `scope` has the same name, the name declared in an imported document wins. In the article itself, using the same name in both places is a JavaScript error: `Identifier 'name' has already been declared`.
- It returns the code, not the values. `export const name = getName()` has no value before the MDX runs.
- One item can contain several statements, if there is no blank line between them.
- A document without statements gives an empty list. A node that does not come from a document, for example one that a composed plugin created, gives `undefined`.
- Do not change the returned nodes, because the page may be compiled from them.
- The list does not change while one plugin runs. If a plugin adds or removes a statement, the next plugin sees it.

## Types

**`next-mdx-remote-client`** is fully typed with [TypeScript][url-typescript].

The package exports the types for server side (rsc):

- `EvaluateProps`
- `EvaluateOptions`
- `EvaluateResult`
- `MDXRemoteProps`
- `MDXRemoteOptions`

The package exports the types for client side (csr):

- `HydrateProps`
- `HydrateResult`
- `MDXClientProps`
- `SerializeResult`

The package exports the types for the serialize function:

- `SerializeProps`
- `SerializeOptions`
- `SerializeResult`

In addition, the package exports the types from `mdx/types` so that developers do not need to import `mdx/types`:

- `MDXComponents`
- `MDXContent`
- `MDXProps`
- `MDXModule`

The package also provides the `Modules` type for `modules`, and the `Sources` type for `sources`:

```typescript
// app router
import type { Modules, Sources } from "next-mdx-remote-client/rsc";

// pages router
import type { Modules } from "next-mdx-remote-client/csr";
import type { Sources } from "next-mdx-remote-client/serialize";
```

## Compatibility

**`next-mdx-remote-client`** works with the unified ecosystem and MDX version 3.

The v3 package supports the following React and React DOM peer dependency range: `^18.3.0 || ^19.0.0`. The Node.js engine range is `^22.18.0 || >=24.11.0` (use a version also supported by your framework and its dependencies).

The following Next.js combinations have been exercised during v3 development:

| Next.js | App router | Pages router |
| :--- | :--- | :--- |
| 14 | React 18 | React 18 |
| 15 | React 19 | React 18 and React 19 |
| 16 | React 19 | React 19 |

These are tested combinations, not a guarantee for every possible framework and React version. Next.js App Router uses its own integrated React runtime; the React versions in the table refer to the installed React dependencies. In the React 18 App Router environment, `MDXRemote` is called as an async function (or use `evaluate`), rather than relying on React 19 async JSX component types.

The package is also exercised outside Next.js in Node.js, Vite CSR and Vite RSC consumers. Frameworks may impose additional version requirements. Use a currently supported framework release in production; Next.js 14 is included as a historical compatibility test.

## Security

The security model of **`next-mdx-remote-client`** is fundamentally the same as other MDX integrations built on top of **`@mdx-js/mdx`**, including **`next-mdx-remote`**, **`@next/mdx`**, and similar solutions.

MDX supports **JSX syntax**; **JavaScript expressions** (`{1 + 1}`, `{someVar}`, `{fn()}`); and **ESM blocks (`mdxjsEsm`)** such as `import` and `export`.

Because MDX compiles to executable JavaScript, rendering **untrusted MDX** can inherently introduce **Cross-Site Scripting (XSS)** and **Remote Code Execution (RCE)**.

This is not unique to **`next-mdx-remote-client`**; it is intrinsic to how MDX works and has long been documented across the MDX ecosystem.

For real attacks and how to stop each of them, step by step, see [How MDX gets hacked, and how to stop it](docs/mdx-security.md).

### Trust Model

If MDX content is **not fully trusted**, then **RCE** is inherently possible.

Removing JavaScript expressions reduces the executable surface of MDX, but it does not eliminate all security risks. ESM declarations and JSX components may still introduce executable behavior.

Expression-removal plugins are useful for restricting MDX syntax, but they should not be considered a complete security solution or a sandbox for untrusted content. If you completely block all JavaScript expressions, you effectively reduce MDX to *Markdown with JSX*. That may be acceptable for certain use cases, but it changes the expressive nature of MDX.

A more balanced approach is to **block only dangerous expressions** rather than disabling all expressions. The remark plugin [**`remark-mdx-remove-expressions`**](https://github.com/ipikuka/remark-mdx-remove-expressions) can remove executable or dangerous MDX expressions at the syntax level:

```ts
import remarkMdxRemoveExpressions from "remark-mdx-remove-expressions";

{
  mdxOptions: {
    remarkPlugins: [
      [remarkMdxRemoveExpressions, { onlyDangerousExpressions: true }]
    ]
  }
}
```

### ESM (`import` / `export`) in MDX

Allowing **`import` declarations** and **`export` declarations** inside MDX can introduce serious risks if the content is not strictly controlled. **`next-mdx-remote-client`** provides options to disable ESM blocks (`mdxjsEsm`) for this reason.

Dynamic `import()` expressions remain when static imports are disabled. In other words, `disableImports: true` removes `import x from "y"` statements, but not `import("y")` expressions or `export { x } from "y"` statements. If you supply `modules` or `sources`, these can load only what you supplied; anything else is an error. To remove `import("y")` expressions as well, use a plugin such as [`remark-mdx-remove-expressions`](https://github.com/ipikuka/remark-mdx-remove-expressions).

`disableImports` and `disableExports` apply only to the article, not to the documents in `sources`. Plugins apply to all of them. Put only documents that you trust in `sources`.

In RSC, an import that you did not supply in `modules` or `sources` is loaded natively, so MDX can load any module the server can reach. `disableNativeImports: true` turns such an import into an error. This limits what MDX can import, but it is not a sandbox: expressions in the MDX still run.

### Runtime Evaluation (`eval` / `new Function`)

Like most MDX runtimes, **`next-mdx-remote-client`** evaluates compiled JavaScript using runtime evaluation `Reflect.construct` similar with `eval` or `new Function()`.

The runtime internally reuses constructed functions for matching compiled MDX sources, execution modes and ordered parameter names. This bounded LRU cache holds up to 64 entries and an estimated 2 MiB of cache keys (not a total heap limit). Every invocation still executes the function with its own arguments; scope values, frontmatter, executed modules and `Content` components are not cached by this mechanism. Oversized keys and executions with [`disableRuntimeCache`](#disableruntimecache) enabled bypass the cache. Non-strict custom JavaScript can observe the reused function identity (for example, via `arguments.callee`), so such code should set `disableRuntimeCache` to `true` if it requires a fresh function object per invocation. This optimization is not a security sandbox.

Evaluating JavaScript from a string can enable **XSS** attacks or **RCE** if the input is not trusted. You are responsible for ensuring either the MDX source is trusted, or the source is properly sanitized and restricted before evaluation. Please, take your own measures while passing the user input.

### Content Security Policy (CSP)

When using the CSR APIs, MDX execution in the browser requires a **Content Security Policy (CSP)** that allows dynamic JavaScript evaluation, such as `eval()` or `new Function()`. If your CSP disallows these operations, you will need to include `unsafe-eval` in the `script-src` directive. Otherwise, client-side MDX execution will fail.

This requirement does not apply to `evaluate` and `MDXRemote` from the `/rsc` entry point, since MDX execution takes place on the server.

Carefully assess the security implications before enabling [`unsafe-eval`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/script-src#common_sources), especially in high-security environments.

### Final Security Recommendations

- Treat MDX as executable code.
- Never evaluate/render untrusted MDX without applying proper restrictions or sanitization.
- Prefer removing dangerous expressions at the **remark/recma stage**, not at the rendering layer.
- Disable ESM blocks if the content is not fully controlled.
- Understand your CSP implications before deploying to production.

## My Plugins

I like to contribute the Unified / Remark / MDX ecosystem, so I recommend you to have a look my plugins.

### Support My Work ([become a sponsor](https://github.com/sponsors/ipikuka) 🚀)

If you find **`next-mdx-remote-client`** or any of my projects is useful and helpful, please consider supporting my work. Your sponsorship means a lot to me and keeps these projects alive and updated! 💖

My sponsors are going to be featured at the very top of the page and proudly displayed on my [Sponsor Wall](https://github.com/sponsors/ipikuka).

Thank you for supporting open source! 🙌

### My Remark Plugins

- [`remark-flexible-code-titles`](https://www.npmjs.com/package/remark-flexible-code-titles)
  – Remark plugin to add titles or/and containers for the code blocks with customizable properties
- [`remark-flexible-containers`](https://www.npmjs.com/package/remark-flexible-containers)
  – Remark plugin to add custom containers with customizable properties in markdown
- [`remark-ins`](https://www.npmjs.com/package/remark-ins)
  – Remark plugin to add `ins` element in markdown
- [`remark-flexible-paragraphs`](https://www.npmjs.com/package/remark-flexible-paragraphs)
  – Remark plugin to add custom paragraphs with customizable properties in markdown
- [`remark-flexible-markers`](https://www.npmjs.com/package/remark-flexible-markers)
  – Remark plugin to add custom `mark` element with customizable properties in markdown
- [`remark-flexible-toc`](https://www.npmjs.com/package/remark-flexible-toc)
  – Remark plugin to expose the table of contents via Vfile.data or via an option reference
- [`remark-mdx-remove-esm`](https://www.npmjs.com/package/remark-mdx-remove-esm)
  – Remark plugin to remove import and/or export statements (mdxjsEsm)
- [`remark-mdx-remove-expressions`](https://www.npmjs.com/package/remark-mdx-remove-expressions)
  – Remark plugin to remove MDX expressions within curlybraces {} in MDX content
- [`remark-underline-u`](https://www.npmjs.com/package/remark-underline-u)
  – Remark plugin to add `u` element in markdown

### My Rehype Plugins

- [`rehype-pre-language`](https://www.npmjs.com/package/rehype-pre-language)
  – Rehype plugin to add language information as a property to `pre` element
- [`rehype-highlight-code-lines`](https://www.npmjs.com/package/rehype-highlight-code-lines)
  – Rehype plugin to add line numbers to code blocks and allow highlighting of desired code lines
- [`rehype-code-meta`](https://www.npmjs.com/package/rehype-code-meta)
  – Rehype plugin to copy `code.data.meta` to `code.properties.metastring`
- [`rehype-image-toolkit`](https://www.npmjs.com/package/rehype-image-toolkit)
  – Rehype plugin to enhance Markdown image syntax `![]()` and Markdown/MDX media elements (`<img>`, `<audio>`, `<video>`) by auto-linking bracketed or parenthesized image URLs, wrapping them in `<figure>` with optional captions, unwrapping images/videos/audio from paragraph, parsing directives in title for styling and adding attributes, and dynamically converting images into `<video>` or `<audio>` elements based on file extension.

### My Recma Plugins

- [`recma-mdx-escape-missing-components`](https://www.npmjs.com/package/recma-mdx-escape-missing-components)
  – Recma plugin to set the default value `() => null` for the Components in MDX in case of missing or not provided so as not to throw an error
- [`recma-mdx-change-props`](https://www.npmjs.com/package/recma-mdx-change-props)
  – Recma plugin to change the `props` parameter into the `_props` in the `function _createMdxContent(props) {/* */}` in the compiled source in order to be able to use `{props.foo}` like expressions. It is useful for the `next-mdx-remote` or `next-mdx-remote-client` users in `nextjs` applications.
- [`recma-mdx-change-imports`](https://www.npmjs.com/package/recma-mdx-change-imports)
  – Recma plugin to convert import declarations for assets and media with relative links into variable declarations with string URLs, enabling direct asset URL resolution in compiled MDX.
- [`recma-mdx-import-media`](https://www.npmjs.com/package/recma-mdx-import-media)
  – Recma plugin to turn media relative paths into import declarations for both markdown and html syntax in MDX.
- [`recma-mdx-import-react`](https://www.npmjs.com/package/recma-mdx-import-react)
  – Recma plugin to ensure getting `React` instance from the arguments and to make the runtime props `{React, jsx, jsxs, jsxDev, Fragment}` is available in the dynamically imported components in the compiled source of MDX.
- [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react)
  – Recma plugin to share the React instance of the page with the components that MDX imports, so that they can use hooks and JSX.
- [`recma-mdx-html-override`](https://www.npmjs.com/package/recma-mdx-html-override)
  – Recma plugin to allow selected raw HTML elements to be overridden via MDX components.
- [`recma-mdx-interpolate`](https://www.npmjs.com/package/recma-mdx-interpolate)
  – Recma plugin to enable interpolation of identifiers wrapped in curly braces within the `alt`, `src`, `href`, and `title` attributes of markdown link and image syntax in MDX.

### My Unist Utils and Unified Plugins

I also build low-level utilities and plugins for the Unified ecosystem that can be used across Remark, Rehype, Recma, and other unist-based abstract syntax trees (ASTs).

- [`unist-util-find-between`](https://www.npmjs.com/package/unist-util-find-between)
  – Unist utility to find the nodes between two nodes.
- [`unified-log-tree`](https://www.npmjs.com/package/unified-log-tree)
  – Unified plugin to log abstract syntax trees (ASTs) for debugging without mutating.

## License

[MPL 2.0 License](./LICENSE) © ipikuka

[MDX]: https://mdxjs.com/
[mdx-js-mdx]: https://github.com/mdx-js/mdx
[next-mdx-remote]: https://github.com/hashicorp/next-mdx-remote

[badge-npm-version]: https://img.shields.io/npm/v/next-mdx-remote-client
[badge-npm-download]:https://img.shields.io/npm/dt/next-mdx-remote-client
[url-npm-package]: https://www.npmjs.com/package/next-mdx-remote-client
[url-github-package]: https://github.com/ipikuka/next-mdx-remote-client

[badge-license]: https://img.shields.io/github/license/ipikuka/next-mdx-remote-client
[url-license]: https://github.com/ipikuka/next-mdx-remote-client/blob/main/LICENSE

[badge-publish-to-npm]: https://github.com/ipikuka/next-mdx-remote-client/actions/workflows/publish.yml/badge.svg
[url-publish-github-actions]: https://github.com/ipikuka/next-mdx-remote-client/actions/workflows/publish.yml

[badge-typescript]: https://img.shields.io/npm/types/next-mdx-remote-client
[url-typescript]: https://www.typescriptlang.org/

[badge-codecov]: https://codecov.io/gh/ipikuka/next-mdx-remote-client/graph/badge.svg?token=N0BPBCI5CC
[url-codecov]: https://codecov.io/gh/ipikuka/next-mdx-remote-client

[badge-type-coverage]: https://img.shields.io/badge/dynamic/json.svg?label=type-coverage&prefix=%E2%89%A5&suffix=%&query=$.typeCoverage.atLeast&uri=https%3A%2F%2Fraw.githubusercontent.com%2Fipikuka%2Fnext-mdx-remote-client%2Fmaster%2Fpackage.json
