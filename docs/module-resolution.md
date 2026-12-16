# Module Resolution in `next-mdx-remote-client`

Starting in `next-mdx-remote-client` **v3.1.0**, you can opt in to module resolution for remote MDX. Start with [one package import](#your-first-import), then learn [how document URLs work](#module-specifiers-and-baseurl). The [complete Next.js page](#build-a-dynamic-nextjs-article-page) brings those ideas together with reusable MDX and images.

## How imports work in remote MDX

When you import a **local MDX file as a module**, a loader such as `@next/mdx` compiles it during bundling. Next.js sees its imports and handles packages and configured aliases as it would in TypeScript. In this guide, `@/` points to the project root.

```ts
import { format } from "date-fns";
import { Button } from "@/components/Button";
```

**Remote MDX** is source text you pass to `next-mdx-remote-client` (NMRC) for compilation. It can come from disk, a CMS, a database, or an API. The imports in that text are outside the application's bundle graph.

**Resolution** turns an import specifier into a registry key. For example, `baseUrl` gives NMRC the document location it needs to resolve a relative path to a URL. The application can load the module through its bundler and supply the resulting namespace in `modules`. With module resolution enabled, NMRC checks the registry first in RSC and by default tries a native import when the key is absent. In CSR, both static and dynamic imports use the registry.

**Only execute trusted MDX**, including reusable documents from a CMS. MDX executes JavaScript. The registry controls import lookup only, so the normal [MDX security considerations](../README.md#security) still apply.

### Why baseUrl alone cannot load a module

Consider this import in `content/articles/article-1.mdx`.

```mdx
import { Button } from "../../components/Button.tsx";

<Button>Browser article</Button>
```

Set `mdxOptions.baseUrl` to identify the article.

```ts
const baseUrl = "file:///my-project/content/articles/article-1.mdx";
```

The relative specifier resolves to this file URL.

```text
file:///my-project/components/Button.tsx
```

The default Node.js loader cannot execute this TSX file. Import `Button` in application code so Next.js compiles it, then register the namespace under the resolved URL.

```ts
import * as ButtonModule from "@/components/Button";

const modules = {
  "file:///my-project/components/Button.tsx": ButtonModule,
};
```

Pass `options={{ modules, mdxOptions: { baseUrl } }}` to `MDXRemote`. NMRC uses the URL as the key and takes the component from the registered namespace.

## Your first import

Install NMRC 3.1.0 or later and `date-fns` for this example.

```bash
npm install next-mdx-remote-client@^3.1.0 date-fns
```

Put this import and expression in an MDX document.

```mdx
import { format } from "date-fns";

Today is {format(new Date(), "PPP")}.
```

In a Server Component, pass that text as `source`.

```tsx
import * as DateFns from "date-fns";
import { MDXRemote } from "next-mdx-remote-client/rsc";

const modules = { "date-fns": DateFns };

export function Article({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ modules }} />;
}
```

1. The application's import loads its installed copy of `date-fns`. The `* as DateFns` form gives the application the package's exports together.
2. The registry key is `"date-fns"` because that is exactly what the MDX import says after `from`.
3. NMRC finds that key, reads the named export `format` from `DateFns`, and the expression calls it.

### Register only the exports you need

When your MDX uses only a few exports, register an object with those properties.

For example, instead of registering the entire `date-fns` namespace:

```ts
import * as DateFns from "date-fns";

const modules = {
  "date-fns": DateFns,
};
```

You can register only the `format` function:

```ts
import { format } from "date-fns";

const modules = {
  "date-fns": { format },
};
```

The MDX import statement remains unchanged:

```mdx
import { format } from "date-fns";

Today is {format(new Date(), "yyyy-MM-dd")}.
```

You can also register multiple selected exports:

```ts
import { format, addDays, parseISO } from "date-fns";

const modules = {
  "date-fns": { format, addDays, parseISO },
};
```

The bundler can see that your application imports only `format`. That can help it remove unused package code through tree shaking, particularly in a client bundle. Passing the entire namespace gives the bundler less information about which exports remote MDX will use.

For registered modules, NMRC checks every explicit named and default import when the MDX executes, including unused bindings and named re-exports. An alias such as `import { addDays as shift } from "date-fns"` still requires an `addDays` property. An own property with value `undefined` counts as registered. If the entry only contains `format`, importing `addDays` or a default gives the corresponding error.

```text
[module resolution in mdx] "addDays" is not registered for module "date-fns"
[module resolution in mdx] "default" is not registered for module "date-fns"
```

The namespace import `import * as Dates from "date-fns"` receives the supplied object as-is. Reading an absent property such as `Dates.addDays` gives `undefined`. A package subpath such as `date-fns/locale` has its own registry key.

### Let the server load unregistered modules

Use the registry for modules that need application bundling. With RSC, a package such as `date-fns`, a subpath such as `date-fns/locale`, or a Node.js built-in such as `node:path` can load natively if the server runtime supports it. These specifiers use the runtime's own resolution context independently of the document URL.

For example, put this in `content/articles/article-1.mdx`. The `content/utils/calculate.mjs` file exports `calculate` as ordinary JavaScript.

```mdx
import { format } from "date-fns";
import { calculate } from "../utils/calculate.mjs";
import { Button } from "@/components/Button";

Result: {calculate(10)}

Today is {format(new Date(), "yyyy-MM-dd")}.

<Button>Continue</Button>
```

```js
// content/utils/calculate.mjs
export const calculate = (value) => value * 2;
```

Only the application component needs a registry entry. The [filesystem URL](#b-derive-a-url-from-a-filesystem-path) lets the server find the JavaScript utility relative to the article.

```tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import * as ButtonModule from "@/components/Button";

export async function Article() {
  const file = join(process.cwd(), "content/articles/article-1.mdx");
  const source = await readFile(file, "utf8");

  return (
    <MDXRemote
      source={source}
      options={{
        modules: { "@/components/Button": ButtonModule },
        mdxOptions: { baseUrl: pathToFileURL(file) },
      }}
    />
  );
}
```

`evaluate` and `MDXRemote` use the same policy.

| `modules`              | `disableImports`   | `nativeModuleImportFallback` | Resolution                              |
| ---------------------- | ------------------ | ---------------------------- | --------------------------------------- |
| Omitted or `undefined` | Any                | Any                          | Standard MDX pipeline                   |
| Provided               | Omitted or `false` | Omitted or `true`            | Registry first, native import on a miss |
| Provided               | Omitted or `false` | `false`                      | Registry only                           |
| Provided               | `true`             | Any                          | Registry only for surviving lookups     |

Passing `{}` opts in with an empty registry. With `modules` omitted, the standard MDX pipeline can require `baseUrl` even for bare specifiers. `disableImports` keeps its existing import-removal behavior and disables fallback for surviving lookups.

Fallback runs only when the registry has no own entry for the key. With `{ "date-fns": { format } }`, requesting `addDays` reports a missing export even when a native copy is available. On a miss, native loading follows standard MDX and JavaScript `import()` behavior. A missing native binding can evaluate to `undefined`, and a callable `then` export has JavaScript's usual Promise behavior. [JavaScript `import()` and module namespaces](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import#module_namespace_object)

### What a module namespace contains

`import * as DateFns` gives you the **module namespace**. It exposes named exports such as `DateFns.format` and any default export as `namespace.default`. Different articles can read different exports from the same registry entry.

Here are the import forms using real packages. To try the default import, install `github-slugger` in addition to `date-fns`. The application associates its namespace import with `"github-slugger"` and registers the locale subpath separately.

```ts
import * as DateFns from "date-fns";
import * as DateFnsLocale from "date-fns/locale";
import * as GitHubSlugger from "github-slugger";

const modules = {
  "date-fns": DateFns,
  "date-fns/locale": DateFnsLocale,
  "github-slugger": GitHubSlugger,
};
```

| Import in MDX                                     | What it receives                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------ |
| `import { format } from "date-fns"`               | `DateFns.format`                                                               |
| `import { format as formatDate } from "date-fns"` | The same export with the local name `formatDate`                               |
| `import * as dates from "date-fns"`               | The whole namespace, so MDX can call `dates.format(...)`                       |
| `import { enUS } from "date-fns/locale"`          | `DateFnsLocale.enUS`, usable as the `locale` option for `format`               |
| `import GithubSlugger from "github-slugger"`      | `GitHubSlugger.default`, usable as `new GithubSlugger().slug("Release Notes")` |
| `import "date-fns"`                               | A lookup with no local binding                                                 |

Pass the namespace itself or an object of selected exports, such as `{ format }`. For a side-effect-only import backed by the registry, the host module system runs initialization when it loads the package.

### Choose between modules, components, and scope

These options can work together. In the following MDX, `format` comes from an import, `Notice` is supplied by name as a component, and `edition` is a value directly available inside an expression.

```mdx
import { format } from "date-fns";

<Notice>{edition} edition</Notice>

Published {format(new Date(2026, 0, 15), "PPP")}.
```

With `DateFns` and `MDXRemote` imported as above, the host can render it like this.

```tsx
import type { ReactNode } from "react";

function Notice({ children }: { children: ReactNode }) {
  return <aside>{children}</aside>;
}

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      components={{ Notice }}
      options={{ scope: { edition: "Winter" }, modules: { "date-fns": DateFns } }}
    />
  );
}
```

Use `components` to supply JSX tags or override Markdown elements such as `h2`. Use `scope` for values MDX can reference directly and `modules` for imports.

### Entry points and compatibility

Module resolution uses the [existing package entry points](../README.md#the-packages-exported-subpaths).

```ts
import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import { serialize } from "next-mdx-remote-client/serialize";
import { MDXClient, MDXClientLazy, hydrate, hydrateLazy } from "next-mdx-remote-client/csr";
```

- **RSC.** Pass `options.modules` to `evaluate` or `MDXRemote`. Entries can be preloaded namespaces or [raw MDX strings](#second-way-register-raw-mdx-source-in-rsc).
- **CSR.** Pass `options.enableModuleResolution: true` to `serialize`, then supply preloaded namespaces as a top-level `modules` prop or argument when the compiled MDX runs. The serializer flag enables lookups in the compiled output. Execution-time `modules` supplies the lookup values. Passing `modules` at execution time does not enable module resolution for MDX compiled without `enableModuleResolution: true`.

Opted-in CSR output can run without a registry if it never executes a registry lookup. A static lookup that needs a registry reports an error during execution. A dynamic lookup rejects when called.

The ESM package requires Node.js `^22.18.0 || >=24.11.0` and matching React and React DOM versions in `^18.3.0 || ^19.0.0`. Your framework may have additional requirements. Use the same NMRC version to serialize and execute `compiledSource`. Regenerate stored compiled output when upgrading.

## Module specifiers and baseUrl

### Start with exact keys

The string in an import is called a **module specifier**. Bare package names, package subpaths, and application aliases use their exact spelling as registry keys. For example, your application can import `date-fns`, `date-fns/locale`, and `@/components/Button` as namespaces and register them this way.

```ts
const modules = {
  "date-fns": DateFns,
  "date-fns/locale": DateFnsLocale,
  "@/components/Button": ButtonModule,
};
```

```mdx
import { format } from "date-fns";
import { enUS } from "date-fns/locale";
import { Button } from "@/components/Button";

<Button>{format(new Date(), "PPP", { locale: enUS })}</Button>
```

The application resolves the alias when it imports `ButtonModule`. Inside MDX, that alias is an exact registry key, so these imports need no document URL.

### Relative imports need a document URL

Suppose two MDX files in different directories contain the same relative import.

```mdx
import Utils from "./utils.js";
```

The same import statement refers to two different utility files:

- `content/articles/article.mdx` → `content/articles/utils.js`
- `content/partials/Intro.mdx` → `content/partials/utils.js`

Set `mdxOptions.baseUrl` to a URL that identifies the **MDX document being evaluated**. Its directory supplies the starting point for relative imports. Resolving the same spelling from different document URLs produces distinct registry keys.

Now consider `article.mdx` importing `Intro.mdx` as a reusable partial:

```mdx
import Intro from "../partials/Intro.mdx";

<Intro />
```

The following approaches give the same import three ways to get its document base and matching key. In each example, `IntroModule` is a [precompiled namespace](#first-way-register-precompiled-mdx-namespaces-via-nextmdx) loaded by the application.

### A. Assign a logical URL

For content from a CMS or database, you can assign a document URL and use it solely as a registry identity.

```ts
const baseUrl = "https://example.com/content/articles/article.mdx";

const modules = {
  "https://example.com/content/partials/Intro.mdx": IntroModule,
};
```

`../` moves up from `content/articles/` to `content/`. NMRC uses the resulting `https://example.com/content/partials/Intro.mdx` key to find `IntroModule`.

With native fallback enabled, a registry miss passes this HTTPS URL to the native loader. The default Node.js loader does not support HTTPS imports, so supply a registry entry for a local module identified this way.

### Compute a URL key with .href

`baseUrl` accepts a string or a `URL` object. Use `.href` to turn a computed URL into a string registry key.

```ts
const baseUrl = "https://example.com/content/articles/article.mdx";

const introUrl = new URL("../partials/Intro.mdx", baseUrl);
const introKey = introUrl.href; // "https://example.com/content/partials/Intro.mdx"

const modules = { [introKey]: IntroModule };
```

### B. Derive a URL from a filesystem path

When your Node.js code already reads a file, the file's path is a natural source of identity. `/my-project/content/articles/article.mdx` is a filesystem path. `file:///my-project/content/articles/article.mdx` is a URL that can be used as a document base.

```ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const filePath = join(process.cwd(), "content/articles/article.mdx");
const source = await readFile(filePath, "utf8");
const baseUrl = pathToFileURL(filePath);

const introPath = join(process.cwd(), "content/partials/Intro.mdx");
const modules = { [pathToFileURL(introPath).href]: IntroModule };
```

`pathToFileURL()` handles spaces and platform-specific paths. The base and key use the same file URL identity. Native fallback can use a `file:` URL when the deployed file exists and the loader supports its format, such as the `.mjs` utility above.

### C. Derive a URL from import.meta.url

`import.meta.url` in `app/articles/[slug]/page.tsx` identifies the **page module**. Using it directly as `baseUrl` starts relative resolution in `app/articles/[slug]/`, which can work for inline MDX using that directory. For an article under `content/articles/`, derive the article's URL from the page module's URL.

```ts
const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../../../content/articles/article.mdx", moduleUrl);
const modules = { [new URL("../partials/Intro.mdx", baseUrl).href]: IntroModule };
```

The three `../` segments reach the project root from the page directory. In the tested Turbopack setup, passing the intermediate `URL` object as the base lets the document path resolve at runtime as a URL. Bundlers can transform `import.meta.url`, so derive the registry keys and document bases from the same reference.

For native fallback, check that the resolved URL points to an actual deployed file. Bare packages, package subpaths, and Node.js built-ins use the host's resolution context. [Node.js ESM resolution](https://nodejs.org/docs/latest-v24.x/api/esm.html#resolution-and-loading-algorithm)

### Which specifiers use the base URL?

With `https://example.com/content/articles/article.mdx` as the document base, the core rules are as follows.

| Specifier type     | Specifier in MDX                               | Uses the base? | Registry key                                     |
| ------------------ | ---------------------------------------------- | -------------- | ------------------------------------------------ |
| Bare package       | `date-fns`                                     | No             | `date-fns`                                       |
| Package subpath    | `date-fns/locale`                              | No             | `date-fns/locale`                                |
| Application alias  | `@/components/Button`                          | No             | `@/components/Button`                            |
| Current directory  | `./utils.ts`                                   | Yes            | `https://example.com/content/articles/utils.ts`  |
| Parent directory   | `../partials/Intro.mdx`                        | Yes            | `https://example.com/content/partials/Intro.mdx` |
| Root-relative      | `/images/logo.png`                             | Yes            | `https://example.com/images/logo.png`            |
| Protocol-relative  | `//example.com/module.js`                      | Yes            | `https://example.com/module.js`                  |
| Absolute HTTPS URL | `https://example.com/module.js`                | No             | `https://example.com/module.js`                  |
| Absolute file URL  | `file:///my-project/content/articles/utils.ts` | No             | `file:///my-project/content/articles/utils.ts`   |

In opted-in MDX, NMRC uses the resulting URL as the sole key for `/`, `./`, `../`, and `//` imports. Already absolute URLs and other specifiers retain their exact spelling. With a Unix `file:` base, `/images/logo.png` resolves to `file:///images/logo.png`. With an HTTPS base, the path starts at the origin root. The browser handles ordinary Markdown image URLs.

Provide a usable base for path-based imports. Static imports with a missing or unusable base fail compilation with a diagnostic such as `A valid mdxOptions.baseUrl is required for module specifier "./utils.ts"`. A reachable raw MDX import also needs a root base, and its registry key becomes the child's document URL. In RSC, a document that reads `import.meta.url` uses its supplied `baseUrl`.

## Build a registry by hand

The rest of the tutorial uses a TypeScript Next.js App Router project with a root layout. The articles are the documents you render on their own routes. The partials are documents the articles import.

```text
my-project/
├── app/
│   └── articles/
│       └── [slug]/
│           └── page.tsx
├── components/
│   ├── Button.tsx
│   └── mdx.tsx
├── content/
│   ├── articles/
│   │   ├── article-1.mdx
│   │   └── article-2.mdx
│   ├── partials/
│   │   ├── Intro.mdx
│   │   ├── Disclaimer.mdx
│   │   └── Note.mdx
│   └── assets/
│       ├── logo.png
│       ├── banner.png
│       └── cover.png
├── next.config.mjs
├── mdx-components.tsx
└── package.json
```

### Register application components and utilities

Make the named export for the Button example in `components/Button.tsx`.

```tsx
import type { ReactNode } from "react";

export function Button({ children }: { children: ReactNode }) {
  return <button type="button">{children}</button>;
}
```

You can also expose ordinary JavaScript and TypeScript exports. For an article-specific utility, put `export const double = (n: number) => n * 2` in `content/articles/utils.ts`. For a value shared with partials, put `export const label = "Read more"` in `content/partials/labels.js`. Add the following entries to the registry of a page rendering an article with the logical base from earlier.

```ts
// app/articles/[slug]/page.tsx
import * as ButtonModule from "../../../components/Button";
import * as Utils from "../../../content/articles/utils";
import * as Labels from "../../../content/partials/labels.js";

const modules = {
  "@/components/Button": ButtonModule,
  "https://example.com/content/articles/utils.ts": Utils,
  "https://example.com/content/partials/labels.js": Labels,
};
```

```mdx
import { Button } from "@/components/Button";
import { double } from "./utils.ts";
import { label } from "../partials/labels.js";

<Button>
  {label} ({double(3)} minutes)
</Button>
```

The import paths in the TypeScript page are relative to the page. The paths inside MDX are relative to the article. The registry bridges the two. Use the same pattern to make a value from a local JavaScript or TypeScript module available under an exact alias key.

### Create and import reusable MDX documents

An MDX document can import another MDX document just like any other module. This makes it possible to split large documents into smaller, reusable parts and share those parts across multiple documents.

Consider the following content structure:

```text
content/
├── articles/
│   └── article-1.mdx
└── partials/
    ├── Introduction.mdx
    ├── Disclaimer.mdx
    └── Note.mdx
```

The article imports both `Introduction.mdx` and `Disclaimer.mdx`, and both partials import the same `Note.mdx`.

```text
                article-1.mdx
                 /         \
                /           \
      Introduction.mdx   Disclaimer.mdx
                \           /
                 \         /
                   Note.mdx
```

NMRC compiles the article source at runtime. There are **three ways** to supply the reusable MDX modules:

- Register precompiled MDX namespaces via `@next/mdx`.
- Register raw MDX source strings and let NMRC prepare their dependencies.
- Evaluate the reusable MDX documents manually and register their resulting module namespaces.

All three approaches use the same module resolution rules, but they differ in when and how the reusable documents are compiled, evaluated, and configured.

### First way: Register precompiled MDX namespaces via `@next/mdx`

In this approach, Next.js compiles the reusable MDX documents through its bundler (`@next/mdx`), while NMRC compiles and evaluates the article source at runtime.

The two compilation pipelines are independent. The precompiled documents use their own loader configuration and receive runtime values through ordinary React component props.

#### Create the MDX documents

**`content/articles/article-1.mdx`**

```mdx
---
title: Understanding module resolution in MDX
---

import Introduction from "../partials/Introduction.mdx";
import Disclaimer from "../partials/Disclaimer.mdx";

# {frontmatter.title}

<Introduction author={author} />

## Article content

This article is marked as <Badge>Featured</Badge>.

The article is about **module resolution**.

<Disclaimer notice={notice} />
```

**`content/partials/Introduction.mdx`**

```mdx
import Note from "./Note.mdx";

export const note = "Read the entire article for more details.";

Written by **{props.author}** and badged with <Badge>Author</Badge>.

<Note text={note} />
```

**`content/partials/Disclaimer.mdx`**

```mdx
import Note from "./Note.mdx";

## Disclaimer

This article is provided for **informational purposes only**.

<Note text={props.notice} />
```

**`content/partials/Note.mdx`**

```mdx
**Please note:** {props.text}
```

> [!IMPORTANT]
> Unlike NMRC, **`@next/mdx` does not provide a runtime scope-injection mechanism.**
>
> A precompiled MDX component receives values through ordinary React props, its own module declarations, or its imports.
>
> The `author` and `notice` identifiers are provided to the article through NMRC's `scope` option and passed explicitly to the precompiled partials as props.

#### Install and configure the MDX loader

Install the Next.js MDX loader and the plugins in the application.

```bash
npm install @next/mdx @mdx-js/loader @mdx-js/react remark-gfm rehype-slug
npm install -D @types/mdx
```

The partials under `content/` are imported as modules, so there is no need to change the default `pageExtensions`.

For Turbopack, pass plugin package names to `@next/mdx`. If you use Webpack, follow the [Webpack configuration](module-resolution-webpack.md#use-raw-and-precompiled-mdx-together).

See also [Next.js MDX plugins with Turbopack](https://nextjs.org/docs/app/guides/mdx#using-plugins-with-turbopack).

```js
// next.config.mjs
import createMDX from "@next/mdx";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Your existing Next.js options.
};

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: ["rehype-slug"],
  },
});

export default withMDX(nextConfig);
```

#### Define the component mapping

Create a component mapping that can be used by both NMRC and Next.js.

```tsx
// components/mdx.tsx
import type { ReactNode } from "react";
import type { MDXComponents } from "mdx/types";

function Badge({ children }: { children: ReactNode }) {
  return <span style={{ color: "purple" }}>{children}</span>;
}

export const components: MDXComponents = {
  Badge,
  h1: (props) => <h1 {...props} style={{ ...props.style, color: "darkblue" }} />,
  h2: (props) => <h2 {...props} style={{ ...props.style, color: "darkgreen" }} />,
};
```

Forwarding the heading props preserves the IDs generated by `rehype-slug`.

Add the required App Router `mdx-components.tsx` file at the project root.

```tsx
// mdx-components.tsx
import type { MDXComponents } from "mdx/types";
import { components } from "@/components/mdx";

export function useMDXComponents(): MDXComponents {
  return components;
}
```

Next.js uses this mapping for its loader-compiled MDX documents, including `Note.mdx` when it is imported by another precompiled partial.

An empty `useMDXComponents()` mapping is also valid if you do not need any component overrides.

#### Register and render the precompiled modules

Import the partials as module namespaces in the application and register them under their logical URL keys.

```tsx
// In app/articles/[slug]/page.tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "@/components/mdx";
import * as IntroductionModule from "@/content/partials/Introduction.mdx";
import * as DisclaimerModule from "@/content/partials/Disclaimer.mdx";

const modules = {
  "https://example.com/content/partials/Introduction.mdx": IntroductionModule,
  "https://example.com/content/partials/Disclaimer.mdx": DisclaimerModule,
};

function Article({ source }: { source: string }) {
  const baseUrl = "https://example.com/content/articles/article-1.mdx";

  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        modules,
        parseFrontmatter: true,
        scope: {
          author: "ipikuka",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug],
        },
      }}
    />
  );
}
```

There is no need to register `Note.mdx` separately. The bundler resolves the nested imports of the precompiled modules.

The precompiled namespaces expose the default MDX component and any explicit named exports. An imported MDX layout can be registered in the same way.

> [!IMPORTANT]
> Next.js compiles the precompiled partials. NMRC compiles the article and consumes the partials' JavaScript exports as supplied.
>
> The remark, rehype, and recma plugins passed to `MDXRemote` do not recompile or configure the precompiled modules. Similarly, NMRC's runtime scope and component mapping are not automatically injected into those modules.
>
> For consistent rendering, configure equivalent plugins in both compilation pipelines where supported, and reuse the same component mapping in `MDXRemote` and `mdx-components.tsx`.

### Second way: Register raw MDX source in RSC

In this approach, NMRC compiles and evaluates both the article and its reusable MDX dependencies at runtime.

Instead of registering precompiled module namespaces, supply the original MDX source strings in the `modules` registry.

Reachable raw MDX modules inherit the root evaluation's scope, component mapping, and MDX compilation options. Each document still has its own module namespace, frontmatter, and base URL.

#### Create the MDX documents

**`content/articles/article-1.mdx`**

```mdx
---
title: Understanding module resolution in MDX
---

import Introduction from "../partials/Introduction.mdx";
import Disclaimer from "../partials/Disclaimer.mdx";

# {frontmatter.title}

<Introduction />

## Article content

This article is marked as <Badge>Featured</Badge>.

The article is about **module resolution**.

<Disclaimer />
```

**`content/partials/Introduction.mdx`**

```mdx
import Note from "./Note.mdx";

Written by **{author}** and badged with <Badge>Author</Badge>.

<Note />
```

**`content/partials/Disclaimer.mdx`**

```mdx
import Note from "./Note.mdx";

## Disclaimer

This article is provided for **informational purposes only**.

<Note />
```

**`content/partials/Note.mdx`**

```mdx
**Please note:** {notice}
```

Notice that the partials use the `author` and `notice` identifiers directly.

There is no need to forward the scope values or the component mapping through React props at every level of the dependency graph.

Ordinary React props are still supported when you need to pass document-specific or invocation-specific values.

#### Install the plugins

This approach does not require `@next/mdx`, `@mdx-js/loader`, or `mdx-components.tsx`.

Install the plugins used by NMRC:

```bash
npm install remark-gfm rehype-slug
```

`remark-gfm` adds GitHub Flavored Markdown support, and `rehype-slug` generates IDs for headings.

#### Define the component mapping

```tsx
// components/mdx.tsx
import type { ReactNode } from "react";
import type { MDXComponents } from "mdx/types";

function Badge({ children }: { children: ReactNode }) {
  return <span style={{ color: "purple" }}>{children}</span>;
}

export const components: MDXComponents = {
  Badge,
  h1: (props) => <h1 {...props} style={{ ...props.style, color: "darkblue" }} />,
  h2: (props) => <h2 {...props} style={{ ...props.style, color: "darkgreen" }} />,
};
```

#### Register and render the raw MDX modules

Read the article and its reusable partials as raw source strings.

```tsx
// In app/articles/[slug]/page.tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "@/components/mdx";

async function Article() {
  const [source, introductionSource, disclaimerSource, noteSource] =
    await Promise.all(
      [
        "articles/article-1.mdx",
        "partials/Introduction.mdx",
        "partials/Disclaimer.mdx",
        "partials/Note.mdx",
      ].map((path) =>
        readFile(join(process.cwd(), "content", path), "utf8"),
      ),
    );

  const modules = {
    "https://example.com/content/partials/Introduction.mdx": introductionSource,
    "https://example.com/content/partials/Disclaimer.mdx": disclaimerSource,
    "https://example.com/content/partials/Note.mdx": noteSource,
  };

  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        modules,
        parseFrontmatter: true,
        scope: {
          author: "ipikuka",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl: "https://example.com/content/articles/article-1.mdx",
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug],
        },
      }}
    />
  );
}
```

Unlike the first approach, `Note.mdx` must also be registered because NMRC, rather than the application bundler, resolves its imports.

A CMS, database, or another content source can supply the same MDX strings under the same registry keys.

For file URLs, use `pathToFileURL()` for both the article's base URL and each raw partial key. See [the filesystem approach](#b-derive-a-url-from-a-filesystem-path).

#### How raw MDX module preparation works

For each root evaluation, NMRC discovers and prepares the raw MDX modules reachable through static imports.

In this example:

- `Introduction.mdx` and `Disclaimer.mdx` are prepared as dependencies of `article-1.mdx`.
- Both partials resolve `./Note.mdx` to the same canonical registry key.
- `Note.mdx` is prepared once within the evaluation and its module namespace is shared.
- Each `<Note />` renders independently wherever it appears.
- Unreachable raw MDX modules are not compiled or evaluated.
- Circular dependencies are reported with their document URL chain.

Each reachable raw MDX module inherits the root's MDX compilation options, including the remark, rehype, and recma plugin lists.

Its `baseUrl`, however, is set to its own canonical absolute registry key. This allows relative imports to resolve from the importing document rather than from the root article.

Each raw MDX document also receives the root evaluation's scope and component mapping.

The scope is available directly through its identifiers, while the component mapping is available without explicitly forwarding `props.components`.

Explicit component props can still override the inherited component mapping.

> [!NOTE]
> Scope inheritance does not merge the documents into a single JavaScript module.
>
> Each document retains its own frontmatter, module declarations, imports, exports, and execution scope. A locally declared value in one document does not automatically become a scope value in another document.
>
> Share document-specific values through explicit imports, exports, or React props.

### Third way: Register manually evaluated MDX namespaces

In this approach, the application compiles and evaluates the reusable MDX documents explicitly by calling NMRC's `evaluate` function.

The resulting module namespaces are then registered for use by the article.

This approach does not require `@next/mdx`, and it does not rely on automatic raw MDX dependency preparation.

It gives the application direct control over when and how each reusable MDX document is evaluated.

#### Create the MDX documents

**`content/articles/article-1.mdx`**

```mdx
---
title: Understanding module resolution in MDX
---

import Introduction from "../partials/Introduction.mdx";
import Disclaimer from "../partials/Disclaimer.mdx";

# {frontmatter.title}

<Introduction />

## Article content

This article is marked as <Badge>Featured</Badge>.

The article is about **module resolution**.

<Disclaimer />
```

**`content/partials/Introduction.mdx`**

```mdx
import Note from "./Note.mdx";

Written by **{author}** and badged with <Badge>Author</Badge>.

<Note />
```

**`content/partials/Disclaimer.mdx`**

```mdx
import Note from "./Note.mdx";

## Disclaimer

This article is provided for **informational purposes only**.

<Note />
```

**`content/partials/Note.mdx`**

```mdx
**Please note:** {notice}
```

#### Install the plugins

```bash
npm install remark-gfm rehype-slug
```

The same plugins can be supplied to each `evaluate` call and to the root article.

#### Define the component mapping

```tsx
// components/mdx.tsx
import type { ReactNode } from "react";
import type { MDXComponents } from "mdx/types";

function Badge({ children }: { children: ReactNode }) {
  return <span style={{ color: "purple" }}>{children}</span>;
}

export const components: MDXComponents = {
  Badge,
  h1: (props) => <h1 {...props} style={{ ...props.style, color: "darkblue" }} />,
  h2: (props) => <h2 {...props} style={{ ...props.style, color: "darkgreen" }} />,
};
```

#### Evaluate and register the MDX modules

Evaluate the partials in dependency order.

Since both `Introduction.mdx` and `Disclaimer.mdx` import `Note.mdx`, evaluate and register `Note.mdx` first.

```tsx
// In app/articles/[slug]/page.tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "@/components/mdx";

const partialPaths = [
  "Note.mdx",
  "Introduction.mdx",
  "Disclaimer.mdx",
];

async function Article() {
  const modules: Record<string, Record<string, unknown>> = {};

  for (const filename of partialPaths) {
    const source = await readFile(
      join(process.cwd(), "content/partials", filename),
      "utf8",
    );

    const baseUrl = `https://example.com/content/partials/${filename}`;

    const result = await evaluate({
      source,
      components,
      options: {
        modules,
        parseFrontmatter: true,
        scope: {
          author: "ipikuka",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug],
        },
      },
    });

    if (result.error) throw result.error;

    modules[baseUrl] = result.mod;
  }

  const source = await readFile(
    join(process.cwd(), "content/articles/article-1.mdx"),
    "utf8",
  );

  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        modules,
        parseFrontmatter: true,
        scope: {
          author: "ipikuka",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl: "https://example.com/content/articles/article-1.mdx",
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug],
        },
      }}
    />
  );
}
```

The registry is populated incrementally:

```text
1. Evaluate Note.mdx
   └── Register Note.mdx

2. Evaluate Introduction.mdx
   ├── Resolve Note.mdx from the registry
   └── Register Introduction.mdx

3. Evaluate Disclaimer.mdx
   ├── Resolve Note.mdx from the registry
   └── Register Disclaimer.mdx

4. Evaluate and render article-1.mdx
   ├── Resolve Introduction.mdx from the registry
   └── Resolve Disclaimer.mdx from the registry
```

Each `evaluate` call produces a module namespace containing the compiled default MDX component and any explicit named exports.

The supplied scope values are available to that evaluated module. The component mapping is also available to its compiled MDX component without requiring an additional component wrapper.

Registering the result is therefore as simple as:

```ts
modules[baseUrl] = result.mod;
```

There is no need to extract the default export or reconstruct the module namespace.

When the article imports one of these modules, NMRC consumes its already evaluated JavaScript exports rather than compiling the MDX source again.

#### Use the evaluated MDX component directly

The `evaluate` function provides both a ready-to-render React element and the complete module namespace.

```tsx
const result = await evaluate({
  source,
  components,
});

if (result.error) throw result.error;
```

You can render the ready-to-use element:

```tsx
return result.content;
```

Alternatively, you can render the compiled MDX component from the module namespace:

```tsx
const Content = result.mod.default!;

return <Content />;
```

The component uses the mapping supplied during its evaluation.

You can also pass additional or overriding components explicitly:

```tsx
return <Content components={{ Badge: CustomBadge }} />;
```

The explicit component mapping takes precedence over the evaluation's default mapping for matching entries.

The same compiled component supports all these usage patterns.

#### Preserve and consume named exports

An evaluated MDX document is a module, not just a React component.

For example, a reusable MDX document may contain:

```mdx
export const version = "1.0";

export function calculate(n) {
  return n * 2;
}

<Badge>Featured</Badge>
```

The resulting namespace contains the default MDX component as well as the `version` and `calculate` exports.

After registering the namespace, another MDX document can import any of them:

```mdx
import Introduction, { version, calculate } from "../partials/Introduction.mdx";

<Introduction />

Version: {version}

Result: {calculate(5)}
```

Registering only the default component would make the other exports unavailable. Registering `result.mod` preserves the complete module.

#### Control evaluation and reuse

Manually evaluating MDX documents is useful when the application needs to:

- Supply different scope values to individual documents.
- Use different component mappings or compilation plugins for different documents.
- Control the order and timing of module evaluation.
- Prepare module namespaces before evaluating a consuming document.
- Reuse previously evaluated namespaces across compatible evaluations.

Reusing an evaluated namespace is different from reusing NMRC's runtime function cache.

The runtime function cache reuses constructed JavaScript functions while allowing each execution to receive its own runtime values.

An already evaluated namespace, on the other hand, retains the values and component mapping associated with that evaluation.

> [!CAUTION]
> Only reuse evaluated module namespaces when their evaluation inputs and lifetime are compatible.
>
> Do not share namespaces containing request-specific or user-specific scope values across unrelated requests.
>
> The application's responsibility for managing evaluated namespace reuse is independent of NMRC's internal runtime function cache.

### Compare the three approaches

All three approaches allow an MDX document to import another MDX document using the same import syntax and module registry keys.

The main difference is who prepares the reusable modules and when that preparation takes place.

| Feature | First way: Precompiled MDX | Second way: Raw MDX | Third way: Evaluated MDX |
| :--- | :--- | :--- | :--- |
| Registry value | Module namespace | MDX source string | `result.mod` |
| Partial compilation | Next.js MDX loader | NMRC | NMRC |
| Compilation time | Bundler compilation time | Runtime | Application-controlled runtime |
| Partial evaluation | Application module system | Automatic dependency preparation | Explicit `evaluate` calls |
| Root article compilation | NMRC | NMRC | NMRC |
| Nested dependency resolution | Application bundler | NMRC | NMRC using prepared namespaces |
| Dependency preparation order | Bundler-managed | Automatically determined | Application-managed |
| `@next/mdx` required | Yes | No | No |
| `mdx-components.tsx` required | Yes | No | No |
| Scope injection into partials | No | Yes, inherited | Yes, supplied per evaluation |
| Component mapping | Next.js mapping and props | Inherited from root evaluation | Supplied per evaluation |
| Compilation plugins | Configured in the loader | Inherited from root evaluation | Configured per evaluation |
| Default MDX export | Supported | Supported | Supported |
| Named exports | Supported | Supported | Supported |
| React component props | Supported | Supported | Supported |
| Raw content from CMS or database | Not directly through the loader | Supported | Supported |
| Explicit control over each partial's evaluation | Limited | Automatic | Full |
| Automatic preparation of reachable raw dependencies | Not applicable | Yes | No, in the namespace-only approach |
| Reuse of evaluated namespaces | Application module system | Within the root evaluation | Application-managed |

### Compare how values reach the reusable documents

The distinction between scope values, component mappings, module exports, and React props is important when composing MDX documents.

| Value source | First way | Second way | Third way |
| :--- | :--- | :--- | :--- |
| Root `scope` values | Passed explicitly as props | Automatically inherited | Supplied to each `evaluate` call |
| Root component mapping | Not automatically injected | Automatically inherited | Supplied to each `evaluate` call |
| Explicit React props | Available | Available | Available |
| Local module declarations | Available | Available | Available |
| Imported named exports | Available | Available | Available |
| Document frontmatter | Loader-specific configuration | Parsed independently by NMRC | Parsed independently by NMRC |

In all three approaches, an imported document retains its own module-level declarations.

Values exported by one module become available to another module through explicit imports.

#### Scope values and identifier collisions

NMRC's `scope` option makes values available as JavaScript identifiers within an evaluated MDX document.

The normal JavaScript identifier rules still apply.

For example, consider the following scope:

```ts
scope: {
  format: "Article format",
},
```

If the MDX document also imports a binding named `format`, the two identifiers conflict:

```mdx
import { format } from "date-fns";
```

Use a standard JavaScript import alias to avoid the collision:

```mdx
import { format as formatDate } from "date-fns";

Format: {format}

Today is {formatDate(new Date(), "PPP")}.
```

The `format` identifier refers to the scope value, while `formatDate` refers to the imported function.

NMRC does not automatically rename conflicting identifiers or change JavaScript binding precedence.

The same rule applies to inherited scope values in raw MDX modules.

### Document isolation and compilation plugins

In all three approaches, each reusable MDX document is compiled as a separate document and produces its own module namespace.

Importing another MDX document does not merge its syntax tree into the importing document's syntax tree.

This distinction matters for document-level remark, rehype, and recma plugins.

For example:

- A table-of-contents plugin sees headings in the document currently being compiled.
- `rehype-slug` generates IDs from headings in that document.
- Frontmatter parsing applies to the current document.
- Document-level metadata is generated independently.
- Imported MDX components render later as React components.

> [!NOTE]
> Using equivalent plugins or inheriting the root's compilation options does not create a combined document AST.
>
> Headings rendered by imported MDX components are not automatically included in the importing document's AST-derived table of contents.
>
> If you need document-wide metadata covering multiple MDX modules, collect and combine that information explicitly.

### Which approach should you use?

**Use precompiled MDX namespaces** when the reusable documents are part of the application's source code and you want the Next.js bundler to compile and resolve them.

This is a natural choice for application-owned MDX components, shared layouts, and reusable documents that change with application deployments.

**Use raw MDX modules** when reusable content is loaded at runtime from files, a CMS, a database, or another content source, and you want NMRC to manage the reachable dependency graph automatically.

This approach is particularly convenient when the imported documents share the same scope, component mapping, and compilation configuration.

**Use manually evaluated MDX namespaces** when the application needs explicit control over individual module evaluation, including document-specific scope values, components, plugins, preparation order, and namespace reuse.

This approach also makes it possible to prepare reusable MDX modules separately from the evaluation of the consuming document.

### Mix the approaches

The approaches are not mutually exclusive.

The module registry can contain ordinary JavaScript namespaces, precompiled MDX namespaces, manually evaluated MDX namespaces, and raw MDX source strings at the same time.

For example:

```ts
const modules = {
  "https://example.com/content/partials/Introduction.mdx": IntroductionModule,
  "https://example.com/content/partials/Disclaimer.mdx": disclaimerSource,
  "https://example.com/content/partials/Note.mdx": evaluatedNote.mod,
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
};
```

Each registry entry is consumed according to its value.

Already compiled or evaluated namespaces are used as supplied, while reachable raw MDX source strings are prepared by NMRC.

The scope and component mapping supplied to a root evaluation are inherited by its reachable raw MDX modules. They are not retroactively injected into module namespaces that have already been compiled or evaluated.

This allows the application to choose the most appropriate preparation strategy for each reusable module without changing the MDX import syntax.

> [!NOTE]
> All three MDX composition approaches have been verified with
> `next-mdx-remote-client@3.1.0-beta.4` in a Next.js 16.5.1 App
> Router application using both Turbopack and Webpack production
> builds, with JavaScript enabled and disabled.
>
> See the [consumer application](https://github.com/talatkuyuk/next-mdx-remote-client-consumers/tree/main/next16-app-router-module-resolution-and-import).

### Register image namespaces by hand

With `logo.png`, `banner.png`, and `cover.png` under `content/assets/`, add these imports and image elements to `article-1.mdx`.

```mdx
import Logo from "../assets/logo.png";
import Banner from "../assets/banner.png";
import Cover from "../assets/cover.png";

<Image src={Logo} alt="Logo" />

<Image src={Banner} alt="Banner" />

<Image src={Cover} alt="Cover" />
```

When you render the article manually, keep its existing partial entries and add these namespaces to the same registry.

```tsx
// app/articles/[slug]/page.tsx
import Image from "next/image";

import * as LogoModule from "../../../content/assets/logo.png";
import * as BannerModule from "../../../content/assets/banner.png";
import * as CoverModule from "../../../content/assets/cover.png";

const modules = {
  ...partialModules,
  "https://example.com/content/assets/logo.png": LogoModule,
  "https://example.com/content/assets/banner.png": BannerModule,
  "https://example.com/content/assets/cover.png": CoverModule,
};

// Inside the page
return (
  <MDXRemote
    source={source}
    components={{ Image }}
    options={{
      modules,
      mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
    }}
  />
);
```

With `partialModules` from the previous example, the same registry supplies MDX partials and image namespaces. Next.js exposes static image metadata as the default export, so the MDX variable `Logo` passes the original source and dimensions to `Image`.

A separate image your app serves at `/images/public-banner.png` can be referenced as a plain URL. Both of these render with an empty registry.

```mdx
![Public banner](/images/public-banner.png)

<img src="/images/public-banner.png" alt="Public banner" />
```

#### Optional media plugins

Use [recma-mdx-import-media](https://github.com/ipikuka/recma-mdx-import-media) in `mdxOptions.recmaPlugins` to turn supported relative media references such as `![Logo](../assets/logo.png)` into imports. The resulting import uses the same namespace registry. When your bundler's image export is metadata, provide a renderer that accepts it. Public root-relative and absolute URLs remain ordinary URLs.

Use [recma-mdx-change-imports](https://github.com/ipikuka/recma-mdx-change-imports) when certain relative media imports should become public URL strings. It rewrites eligible imports using its `pathname` option. To rewrite existing imports and keep new media-plugin imports registry-backed, list the rewrite plugin before the media plugin.

## Discover reusable files automatically

When your reusable content grows, your bundler can supply entries for files that match a pattern. The MDX imports you wrote above stay the same.

The discovery examples below were verified with Next.js 16.5.1 and Turbopack. With the bundled Webpack 5.98.0, use `import.meta.webpackContext`. The [Webpack guide](module-resolution-webpack.md) shows how to build the same registry from context-relative paths.

### Learn import.meta.glob with ordinary modules

`import.meta.glob` is a bundler feature. In the tested Next.js Turbopack setup, this call in `app/articles/[slug]/page.tsx` discovers TypeScript components in the project-level `components/` directory.

```ts
const components = import.meta.glob("../../../components/*.tsx", { eager: true });
```

The result looks like `{ "../../../components/Button.tsx": ButtonModule }`. The paths are relative to the **page module calling the glob**. With `eager: true`, the values are loaded namespaces. The lazy form returns loader functions, so resolve those before registering their namespaces.

Build registry keys by resolving each glob path against the **glob caller's URL**. During MDX evaluation, NMRC resolves imports against the **MDX document's URL**. Use a consistent URL layout so both operations produce the same key for the same file.

### Configure Turbopack for raw text

The glob API works directly in the tested Next.js 16.5.1 Turbopack consumer. To request original source text with `?raw`, configure a rule that treats matching imports as text.

```js
// next.config.mjs for the raw source approach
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

The query-only rule worked in development and production. The glob limits discovery to the partials directory. The verified mixed setup kept raw discovery and precompiled MDX transforms in separate directories.

Plain image imports go through Next.js's normal image pipeline. Filesystem reads and CMS strings already provide raw source. Next.js supplies the `import.meta.glob` types used below. [Turbopack glob and raw import documentation](https://nextjs.org/docs/app/guides/migrating/from-vite#step-7-migrate-the-environment-variables)

### Discover the same MDX partials

Replace the three manual source entries with a recursive glob in `app/articles/[slug]/page.tsx`.

```ts
const partials = import.meta.glob<string>("../../../content/partials/**/*.mdx", {
  eager: true,
  import: "default",
  query: "?raw",
});
```

The `**/*.mdx` pattern includes subdirectories. `query: "?raw"` activates the text rule, and `import: "default"` takes the source string from each text module. The result looks like this.

```ts
const partials = {
  "../../../content/partials/Intro.mdx": "import Note from './Note.mdx'; …",
  "../../../content/partials/Disclaimer.mdx": "import Note from './Note.mdx'; …",
  "../../../content/partials/Note.mdx": "Updates are posted here.",
};
```

Give the page that calls the glob a logical URL matching its location in the project tree. Resolve each glob path from that page URL.

```ts
const pageUrl = "https://example.com/app/articles/[slug]/page.tsx";

const partialModules = Object.fromEntries(
  Object.entries(partials).map(([path, source]) => [new URL(path, pageUrl).href, source]),
);
```

The result has exactly the keys from the manual partial registry, with the same source strings.

```text
https://example.com/content/partials/Intro.mdx
https://example.com/content/partials/Disclaimer.mdx
https://example.com/content/partials/Note.mdx
```

The article still uses `https://example.com/content/articles/article-1.mdx` as its `baseUrl`, so its existing import of `../partials/Intro.mdx` finds the same key. Directory names stay in the keys, so files with the same name in different subdirectories stay distinct.

In the tested setup, adding a matching file updated discovery in development. Rebuild to include new matches in production. Scope eager discovery to reusable MDX such as `content/partials/` or `content/shared/`. The build includes every match, and each evaluation prepares only the raw documents reachable through static imports.

### Discover the same image namespaces

Replace the manual image entries with a recursive glob. The consumer verified PNG files and a nested JPEG.

```ts
import type { StaticImageData } from "next/image";

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../../content/assets/**/*.{png,jpg,jpeg,webp}",
  { eager: true },
);

const imageModules = Object.fromEntries(
  Object.entries(images).map(([path, namespace]) => [new URL(path, pageUrl).href, namespace]),
);
```

Using the same `pageUrl` produces the manual image keys, including `https://example.com/content/assets/logo.png`. The values are whole namespaces, so `import Logo from "../assets/logo.png"` reads the original default export.

| Option   | Raw MDX                                 | Image modules                                              |
| -------- | --------------------------------------- | ---------------------------------------------------------- |
| `eager`  | `true` to obtain the values directly    | `true` to obtain the namespaces directly                   |
| `import` | `"default"` to select the source string | Omitted to preserve the namespace and its `default` export |
| `query`  | `"?raw"` to select the text rule        | Omitted to use the image pipeline                          |

Each eager match is included in the build. Scope the glob to assets intended for MDX.

### Alternatively, derive the URLs from import.meta.url

You can use the page module's URL as the starting point for both globs. Resolve the article's URL from the same starting point so its relative imports match the resulting keys. The complete page below uses this approach.

```ts
const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../../../content/articles/article-1.mdx", moduleUrl);

const modules = Object.fromEntries(
  Object.entries({ ...partials, ...images }).map(([path, value]) => [
    new URL(path, moduleUrl).href,
    value,
  ]),
);
```

## Build a dynamic Next.js article page

Use the [Turbopack text rule](#configure-turbopack-for-raw-text), both articles, the three partials, and the images already introduced. In `article-1.mdx`, keep the partial imports and the image markup you added. You can also import the date formatter and your Button. Put these imports with the others at the top of the article.

```mdx
import { format } from "date-fns";
import { Button } from "@/components/Button";
```

Then use them in the body.

```mdx
Published {format(new Date(2026, 0, 15), "PPP")}.

<Button>Save article</Button>
```

### Render with MDXRemote (RSC)

Put the page below in `app/articles/[slug]/page.tsx`. The registry lives at module level and is shared across requests. Each request selects one article source and computes that article's base URL.

```tsx
// app/articles/[slug]/page.tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as DateFns from "date-fns";
import Image, { type StaticImageData } from "next/image";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import * as ButtonModule from "../../../components/Button";

const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);

const partials = import.meta.glob<string>("../../../content/partials/**/*.mdx", {
  eager: true,
  import: "default",
  query: "?raw",
});

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../../content/assets/**/*.{png,jpg,jpeg,webp}",
  { eager: true },
);

const modules = {
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
  ...Object.fromEntries(
    Object.entries({ ...partials, ...images }).map(([path, value]) => [
      new URL(path, moduleUrl).href,
      value,
    ]),
  ),
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) notFound();

  const articlePath = `content/articles/${slug}.mdx`;
  const source = await readFile(join(process.cwd(), articlePath), "utf8").catch(
    (error: unknown) => {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
        notFound();
      }
      throw error;
    },
  );
  const baseUrl = new URL(`../../../${articlePath}`, moduleUrl);

  return (
    <MDXRemote
      source={source}
      components={{ Image }}
      options={{ modules, mdxOptions: { baseUrl } }}
    />
  );
}
```

The slug accepts lowercase letters, digits, and hyphens between groups. It is checked before constructing a filesystem path, so a path separator or `..` cannot be used to read another directory. Treat the server content directory as application-controlled. A missing file routes to `notFound()`. Unexpected read failures and MDX errors still surface.

Start the app with `npm run dev` and open the two article routes.

1. Visiting `/articles/article-1` makes Next.js pass `article-1` in `params`. The page reads `content/articles/article-1.mdx` and computes its URL from the same module reference used for glob keys.
2. NMRC compiles the article. The package and alias imports match their exact keys. The partial and image imports resolve from the article's URL and match the discovered keys.
3. NMRC prepares `Intro.mdx` and `Disclaimer.mdx` using their own URLs. Both resolve `Note.mdx` to one shared module. The image imports provide metadata to Next Image through the `Image` component supplied by the page.
4. Visiting `/articles/article-2` reads a different file and sets a different base. The registry stays the same. This article reaches only `Intro.mdx` and `Note.mdx`.

New articles under `content/articles/` get routes independently of the registry. Deploy the article files where the server can read them at request time, relative to its working directory. For traced or standalone deployments, check that the article files are included. [Next.js output file tracing documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

### Use evaluate when you need the result

For the same page, import `evaluate` from `next-mdx-remote-client/rsc` in place of `MDXRemote` and replace the final return with this block.

```tsx
const result = await evaluate({
  source,
  components: { Image },
  options: { modules, mdxOptions: { baseUrl } },
});

if (result.error) throw result.error;
return result.content;
```

Use `evaluate` to inspect the result or handle errors yourself. On success, `content` is a ready-to-render element, and `mod.default` is the compiled MDX component alongside any named exports. Render that component directly to pass props or a different `components` mapping. It is available with or without a registry.

`frontmatter` holds parsed frontmatter when `parseFrontmatter` is enabled, and `scope` contains the values exposed to the root document. On failure, `evaluate` returns an error and an empty module. `MDXRemote` throws the error unless you supply an `onError` component.

## Native imports in production

The Next.js production builds worked with the full project tree. The verified Turbopack and Webpack standalone outputs omitted the runtime-only `date-fns` package and native `.mjs` utility. Both imports failed in those isolated deployments. A route-specific tracing rule restored them in the Webpack fixture. Native `file:` URLs still need to point to the deployed files.

Adapt these tracing includes to the routes, files, and packages your deployment needs. [Next.js output file tracing](https://nextjs.org/docs/pages/api-reference/config/next-config-js/output#caveats)

```js
// next.config.mjs
export default {
  outputFileTracingIncludes: {
    "/articles/*": ["./content/utils/**/*.mjs", "./node_modules/date-fns/**/*"],
  },
};
```

Relative native imports use the resolved URL. Bare specifiers resolve from the server module executing the import. Application aliases and bundler-generated asset namespaces still belong in the registry.

## Dynamic imports

Static lookups run during MDX module execution. A dynamic import returns a Promise when the expression runs, so any RSC native fallback is deferred until that point. This RSC example can use the same `{ "date-fns": DateFns }` entry as the first example.

```mdx
export const loadDates = (specifier = "date-fns") => import(specifier);
export const dates = await loadDates();

Today is {dates.format(new Date(), "PPP")}.
```

Literal and computed specifiers follow the same URL rules. A missing key in registry-only mode, a native loader failure, or a path without a usable base rejects the Promise. The async RSC path supports top-level `await`. On synchronous paths, including RSC with `disableImports: true`, await imports inside an async function, such as a browser event handler in CSR.

Dynamic imports can reuse a raw MDX module prepared through a reachable static import. For a dependency reached only through `import()`, register a precompiled namespace.

## Render serialized MDX in the browser (in App Router)

These CSR APIs execute compiled MDX synchronously and use preloaded namespaces for all lookups. On the initial page load, Next.js can render a Client Component on the server before hydrating it in the browser. The component's imports provide the registry in both environments.

Pass `compiledSource`, `frontmatter`, and `scope` across the Server Component boundary with serializable values. Build the registry in the Client Component module so functions and component namespaces stay out of the serialized props.

For example, suppose this is the MDX for `content/articles/article-1.mdx`.

```mdx
import { Button } from "../../components/Button.tsx";

<Button>Browser article</Button>
```

The server enables module resolution and uses a logical article URL when serializing.

```tsx
// Article.tsx (App Router Server Component)
import { serialize } from "next-mdx-remote-client/serialize";
import { ClientArticle } from "./client-article";

export async function Article({ source }: { source: string }) {
  const result = await serialize({
    source,
    options: {
      enableModuleResolution: true,
      mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
    },
  });

  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;

  return (
    <ClientArticle compiledSource={compiledSource} frontmatter={frontmatter} scope={scope} />
  );
}
```

The registry uses the absolute key produced by resolving the Button import against the article URL. Place `client-article.tsx` beside the dynamic page.

```tsx
// client-article.tsx (Client Component)
"use client";

import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import * as ButtonModule from "../../../components/Button";

const modules = { "https://example.com/components/Button.tsx": ButtonModule };

export function ClientArticle(
  props: Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">,
) {
  return <MDXClient {...props} modules={modules} />;
}
```

The same top-level `modules` prop works with `MDXClientLazy`. For the direct APIs, pass `hydrate({ compiledSource, frontmatter, scope, modules })` or `hydrateLazy({ compiledSource, frontmatter, scope, modules })`. The lazy APIs still render immediately on the server and defer browser execution until the scheduled callback. That execution remains synchronous.

`hydrate` and `hydrateLazy` expose the compiled component in `mod.default` once execution succeeds, with or without a registry. Pending `hydrateLazy` results and error results have an empty `mod`.

## Render serialized MDX in the browser (in Pages Router)

For a Pages Router version of the `/articles/[slug]` route, the page renders `MDXClient` directly. Use this setup in place of the [App Router example](#render-serialized-mdx-in-the-browser-in-app-router) for that route.

```text
my-project/
├── pages/
│   └── articles/
│       └── [slug].tsx
├── components/
│   └── Button.tsx
└── content/
    └── articles/
        ├── article-1.mdx
        └── article-2.mdx
```

Use the same `Button` component and relative import from the App Router example in either article.

```mdx
import { Button } from "../../components/Button.tsx";

<Button>Browser article</Button>
```

```tsx
// pages/articles/[slug].tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { GetServerSideProps, InferGetServerSidePropsType } from "next";
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize } from "next-mdx-remote-client/serialize";

import * as ButtonModule from "../../components/Button";

const modules = {
  "https://example.com/components/Button.tsx": ButtonModule,
};

export const getServerSideProps = (async ({ params }) => {
  const slug = params?.slug;

  if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { notFound: true };
  }

  const articlePath = `content/articles/${slug}.mdx`;
  const baseUrl = `https://example.com/${articlePath}`;

  let source: string;
  try {
    source = await readFile(join(process.cwd(), articlePath), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return { notFound: true };
    }
    throw error;
  }

  const result = await serialize({
    source,
    options: { enableModuleResolution: true, mdxOptions: { baseUrl } },
  });
  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return { props: { compiledSource, frontmatter, scope } };
}) satisfies GetServerSideProps;

export default function Page(props: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return <MDXClient {...props} modules={modules} />;
}
```

`getServerSideProps` validates the slug, reads the article, and serializes it on the server. Invalid slugs and missing files return a 404. Other read or compilation errors surface normally. The page props carry only `compiledSource`, `frontmatter`, and `scope` as JSON-serializable data. [Next.js getServerSideProps reference](https://nextjs.org/docs/pages/api-reference/functions/get-server-side-props)

The page module supplies the registry during both server rendering and browser hydration. Each article has its own `baseUrl`, and both resolve the Button import to the same key.

For static article pages, list the slugs with `getStaticPaths` and use `getStaticProps` to read and serialize each article. `MDXClientLazy`, `hydrate`, and `hydrateLazy` take the same namespace registry described in the [App Router example](#render-serialized-mdx-in-the-browser-in-app-router). [Next.js getStaticPaths reference](https://nextjs.org/docs/pages/api-reference/functions/get-static-paths)

### Compare the two CSR setups

|                               | App Router CSR              | Pages Router CSR                         |
| ----------------------------- | --------------------------- | ---------------------------------------- |
| Compilation                   | Server Component            | `getServerSideProps` or `getStaticProps` |
| Execution                     | Client Component            | Page component                           |
| `"use client"`                | At the client boundary      | Not required                             |
| Separate `ClientArticle`      | Required in this example    | Not required                             |
| Registry location             | Client Component module     | Page module                              |
| NMRC API                      | `serialize` + `MDXClient`   | `serialize` + `MDXClient`                |
| Automatic raw MDX preparation | No                          | No                                       |

## Limitations

- **Reusable MDX in CSR.** Supply precompiled namespaces that the browser can load. Raw source preparation runs only in RSC.
- **Namespace re-exports.** MDX 3.1.1 lowers `export * as Dates from "date-fns"` like a wildcard re-export when compiling to a function body. To export the namespace under `Dates`, use `import * as Dates from "date-fns"` followed by `export { Dates }`.
- **Trust.** Execute only trusted MDX. The registry and `disableImports` control import handling. MDX still executes JavaScript. [Security considerations](../README.md#security)

## Troubleshooting

| Symptom                                                                      | What to check                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Expected a preloaded namespace for "…"`                                     | Supply a module namespace object, such as the result of `import * as Module`, or an object of selected exports.                                                                           |
| `Module "…" is not registered`                                               | Use the key printed in the error. For `./` or `../` imports, supply the resolved URL rather than the relative spelling.                                                                   |
| `"…" is not registered for module "…"`                                       | Include the requested export as an own property of the registry entry. For an aliased import, use the original name. A default import needs a `default` property.                         |
| `A valid mdxOptions.baseUrl is required`                                     | Supply the document's URL. In CSR, pass it to `serialize`. In RSC, raw MDX reached through static imports also needs a root base.                                                         |
| Imports resolve from the wrong directory                                     | Use the MDX document's URL as `baseUrl`. Resolve glob paths from the caller and Webpack context keys from the context directory.                                                         |
| The raw glob fails or returns modules with unexpected shapes                 | Check the Turbopack `?raw` text rule, `eager: true`, and `import: "default"`. For images, keep the full namespace and omit the raw query.                                                 |
| Raw MDX fails during browser execution                                       | Register a browser-compatible precompiled MDX namespace, or prepare the raw documents through RSC.                                                                                        |
| `Circular MDX dependency`                                                    | Follow the URL chain in the error to find and remove the import that closes the cycle.                                                                                                    |
| Serialized MDX fails after upgrading                                         | Serialize and hydrate with matching NMRC builds and regenerate saved compiled output.                                                                                                     |

## Performance and compatibility

With module resolution off, standard RSC evaluation and serialization leave the module-resolution compiler unloaded. The CSR bundle still includes the synchronous resolver code. With a registry supplied, the first import lookup initializes the resolver for that execution.

During 3.1.0 development, production fixtures built with Vite and Next.js using Turbopack and Webpack added **417–458 gzip bytes** to the initial application JavaScript over v3.0.0 with module resolution off. Those figures cover `MDXClient`, `MDXClientLazy`, `hydrate`, and `hydrateLazy`. They describe the JavaScript requested at startup, measured as gzip-compressed bytes.

Opting in added about **20–23%** to compile, serialize, and RSC evaluation times for the measured 10 KiB imports-free fixture compared with the same integrated build with the feature off. Raw MDX preparation compiles reachable dependencies. Eager discovery can still add every matched file to the application build.

These measurements use React 19 and Node.js 24.22.3 with specific fixtures and toolchain versions. See the [cost analysis](experimental/module-resolution/MR10B-COST-ANALYSIS.md) for the comparison, variability, and reproduction commands.
