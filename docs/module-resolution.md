# Module Resolution in `next-mdx-remote-client`

Starting in `next-mdx-remote-client` **v3.1.0**, you can opt in to the **Module Resolution Feature (MRF)** with `enableModuleResolution: true`. The `modules` registry contains preloaded namespaces only. For automatic composition of raw MDX sources, see the separate [Source Composition Feature (SCF)](source-composition.md). Start with [one package import](#your-first-import), then learn [how document URLs work](#module-specifiers-and-baseurl). The [complete Next.js page](#build-a-dynamic-nextjs-article-page) brings those ideas together with reusable MDX and images.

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

Pass `options={{ enableModuleResolution: true, modules, mdxOptions: { baseUrl } }}` to `MDXRemote`. NMRC uses the URL as the key and takes the component from the registered namespace.

## Enable module resolution

MRF is disabled by default. Set `enableModuleResolution: true` explicitly; supplying `modules` does not enable it.

In RSC, both `evaluate` and `MDXRemote` accept the following options:

| Options | Behavior |
| --- | --- |
| `{}` or `{ enableModuleResolution: false }` | Standard evaluation when SCF is also disabled |
| `{ enableModuleResolution: true }` | MRF with an empty registry |
| `{ enableModuleResolution: true, modules: {} }` | Same as the previous configuration |
| `{ enableModuleResolution: true, modules }` | MRF with the supplied namespace registry |
| `{ modules }` or `{ enableModuleResolution: false, modules }` | Configuration error, even if the registry is empty |

For CSR, enable MRF in the `serialize` options and supply `modules` at execution time, not to `serialize`. See [Entry points and compatibility](#entry-points-and-compatibility).

MRF and SCF can be enabled independently or together. `modules` accepts only preloaded namespaces. See the SCF guide for combined usage in [RSC](source-composition.md#enable-scf-and-mrf-together) and in the [Pages Router](source-composition.md#supply-packages-and-components-from-the-application).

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
  return <MDXRemote source={source} options={{ enableModuleResolution: true, modules }} />;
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
        enableModuleResolution: true,
        modules: { "@/components/Button": ButtonModule },
        mdxOptions: { baseUrl: pathToFileURL(file) },
      }}
    />
  );
}
```

`evaluate` and `MDXRemote` use the same policy.

| `enableModuleResolution` | `disableImports` | `nativeModuleImportFallback` | Resolution |
| --- | --- | --- | --- |
| Omitted or `false` | Any | Any | Standard MDX pipeline when SCF and SICF are off; no `modules` option |
| `true` | Omitted or `false` | Omitted or `true` | Registry first, native import on a miss |
| `true` | Omitted or `false` | `false` | Registry only |
| `true` | `true` | Any | Registry only for surviving lookups |

When enabled, an omitted registry and `modules: {}` are equivalent. Supplying a registry while MRF is disabled is a configuration error. Without MRF, SCF or SICF, the standard MDX pipeline can require `baseUrl` even for bare specifiers. `disableImports` keeps its existing import-removal behavior and disables fallback for surviving lookups.

The `nativeModuleImportFallback` option belongs to MRF. When SCF or SICF is enabled without MRF, setting it to `false` does not disable ordinary native loading for unregistered external imports. To request registry-only external resolution in either composition feature, also enable MRF and set `nativeModuleImportFallback: false`. Raw sources can still be prepared through the enabled composition feature, and `disableImports` retains its existing restrictions.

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
      options={{ enableModuleResolution: true, scope: { edition: "Winter" }, modules: { "date-fns": DateFns } }}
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

- **RSC.** Set `options.enableModuleResolution: true` and pass preloaded namespaces through `options.modules` to `evaluate` or `MDXRemote`.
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

The following examples show three ways to derive the document base and matching key for the same import. In each example, `IntroModule` is a [precompiled namespace](#first-way-register-precompiled-mdx-namespaces-via-nextmdx) loaded by the application.

### A. Assign a logical URL

For content from a CMS or database, you can assign a document URL and use it solely as a registry identity.

```ts
const baseUrl = "https://example.com/content/articles/article.mdx";

const partialModules = {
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

Provide a usable base for path-based imports. Static imports with a missing or unusable base fail compilation with a diagnostic such as `A valid mdxOptions.baseUrl is required for module specifier "./utils.ts"`. In RSC, a document that reads `import.meta.url` uses its supplied `baseUrl`.

## Build a registry by hand

The rest of the tutorial uses a TypeScript Next.js App Router project with a root layout. The articles are the documents you render on their own routes. The partials are documents the articles import.

```text
my-project/
├── app/
│   └── articles/
│       └── [slug]/
│           └── page.tsx
├── components/
│   └── Button.tsx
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

Add these three files under `content/partials/`. `Intro.mdx` and `Disclaimer.mdx` both use the same `Note.mdx`.

**`Intro.mdx`**

```mdx
import Note from "./Note.mdx";

## Introduction

Welcome to the article.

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
**Please note:** The information may change over time.
```

Start `content/articles/article-1.mdx` with both partials.

```mdx
import Intro from "../partials/Intro.mdx";
import Disclaimer from "../partials/Disclaimer.mdx";

# My first article

<Intro />

Article content.

<Disclaimer />
```

A second article can use only the introduction. Save this as `content/articles/article-2.mdx`.

```mdx
import Intro from "../partials/Intro.mdx";

# My second article

<Intro />

This article shares the introduction.
```

There are **two ways** to supply these partials through MRF: register namespaces precompiled by the application bundler, or register namespaces obtained by evaluating each document with NMRC first.

To supply the partials as raw MDX strings instead, use the [Source Composition Feature](source-composition.md#create-and-import-reusable-mdx-documents).

### First way: Register precompiled MDX namespaces via `@next/mdx`

Install the Next.js MDX loader and the plugins in the application. The partials under `content/` are imported as modules, so keep the default `pageExtensions`.

```bash
npm install @next/mdx @mdx-js/loader @mdx-js/react remark-gfm rehype-slug
npm install -D @types/mdx@2
```

For Turbopack, pass plugin package names to `@next/mdx`. If you use Webpack, follow the [Webpack configuration](module-resolution-webpack.md#use-raw-and-precompiled-mdx-together) and configure equivalent plugins for the loader. [Next.js MDX plugins with Turbopack](https://nextjs.org/docs/app/guides/mdx#using-plugins-with-turbopack)

```js
// next.config.mjs
import createMDX from "@next/mdx";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Your existing Next.js options, no need to set "pageExtensions"
};

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: ["rehype-slug"],
  },
});

export default withMDX(nextConfig);
```

Define the component mapping once. Forward heading props so IDs from `rehype-slug` reach the rendered headings.

```tsx
// components/mdx.tsx
import type { MDXComponents } from "mdx/types";

export const components: MDXComponents = {
  h1: (props) => <h1 {...props} style={{ ...props.style, color: "darkblue" }} />,
  h2: (props) => <h2 {...props} style={{ ...props.style, color: "darkgreen" }} />,
};
```

Add `mdx-components.tsx` at the project root. Next.js uses its mapping for loader-compiled MDX, including `Note.mdx` when another precompiled partial imports it.

```tsx
// mdx-components.tsx
import type { MDXComponents } from "mdx/types";
import { components } from "./components/mdx";

export function useMDXComponents(): MDXComponents {
  return components;
}
```

In `app/articles/[slug]/page.tsx`, register the partials imported directly by the article. The bundler resolves their nested imports, so `Note.mdx` is already available to them. Render the article with the root source and pass the shared mapping and equivalent plugins to `MDXRemote`.

```tsx
// In app/articles/[slug]/page.tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "../../../components/mdx";
import * as IntroModule from "../../../content/partials/Intro.mdx";
import * as DisclaimerModule from "../../../content/partials/Disclaimer.mdx";

const partialModules = {
  "https://example.com/content/partials/Intro.mdx": IntroModule,
  "https://example.com/content/partials/Disclaimer.mdx": DisclaimerModule,
};

export function Article({ source }: { source: string }) {
  const baseUrl = "https://example.com/content/articles/article-1.mdx";
  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        enableModuleResolution: true,
        modules: partialModules,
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

The precompiled namespaces expose a default component and any explicit named exports. Register an imported MDX layout the same way.

> [!IMPORTANT]
> Next.js compiles the precompiled partials. NMRC compiles the article and uses the partials' JavaScript exports as supplied. The plugins, scope and component mapping passed to `MDXRemote` do not automatically propagate into precompiled partials. They use their loader's plugins and the Next.js mapping, with any component props you pass to them explicitly.
>
> For consistent rendering, configure equivalent remark, rehype, and recma plugins in both pipelines where supported, and reuse the mapping in `MDXRemote` and `mdx-components.tsx`. An empty `useMDXComponents()` mapping is valid when you need no provider overrides.

### Second way: Register independently evaluated MDX namespaces

Instead of compiling the partials with `@next/mdx`, evaluate them with NMRC first and register their resulting `mod` namespaces. This approach does not require `@next/mdx` or `mdx-components.tsx`.

The same `Intro.mdx`, `Disclaimer.mdx` and `Note.mdx` work unchanged. Evaluate `Note.mdx` first because both other partials import it. Use the same plugins and component mapping as in the first way. The `components/mdx.tsx` mapping can import `MDXComponents` from `next-mdx-remote-client/rsc` if you do not install `@types/mdx`.

```tsx
// In app/articles/[slug]/page.tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, MDXRemote, type ModuleNamespace } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { components } from "../../../components/mdx";

const partialPaths = ["Note.mdx", "Intro.mdx", "Disclaimer.mdx"];
const contentUrl = "https://example.com/content/";
const mdxOptions = {
  remarkPlugins: [remarkGfm],
  rehypePlugins: [rehypeSlug],
};

export async function Article({ source }: { source: string }) {
  const partialModules: Record<string, ModuleNamespace> = {};

  for (const filename of partialPaths) {
    const partialSource = await readFile(
      join(process.cwd(), "content/partials", filename),
      "utf8",
    );
    const baseUrl = new URL(`partials/${filename}`, contentUrl).href;

    const result = await evaluate({
      source: partialSource,
      components,
      options: {
        enableModuleResolution: true,
        modules: partialModules,
        mdxOptions: { ...mdxOptions, baseUrl },
      },
    });

    if (result.error) throw result.error;
    partialModules[baseUrl] = result.mod;
  }

  return (
    <MDXRemote
      source={source}
      components={components}
      options={{
        enableModuleResolution: true,
        modules: partialModules,
        mdxOptions: {
          ...mdxOptions,
          baseUrl: new URL("articles/article-1.mdx", contentUrl),
        },
      }}
    />
  );
}
```

The first `evaluate` call uses an empty registry. The next two calls reuse the evaluated `Note.mdx` namespace. Finally, `MDXRemote` receives the populated registry and compiles the article. Pass the actual article URL when rendering another article.

Each partial has its own compilation and execution. `mod` contains the default component and any named exports. Register the namespace, not `result.content` or the source string. Unlike automatic source composition, this example evaluates all three partials explicitly, even if the article uses only one. The application controls dependency ordering and when evaluated namespaces are reused.

#### Register an evaluated document

Register `mod` itself, as above. Its `default` is readable but not enumerable, so a copy made with `{ ...mod }` or `Object.assign` does not contain it:

```ts
modules[baseUrl] = mod; // correct
modules[baseUrl] = { ...mod, label: "Note" }; // error: "default" is not registered for module "…"
modules[baseUrl] = { ...mod, default: mod.default, label: "Note" }; // correct
```

Add `default: mod.default` whenever you register a copy that documents import as a component. The same applies to the `mod` returned by `hydrate` and `hydrateLazy`.

### Compare the two ways

Both ways register ready-to-use namespaces in `modules` and require `enableModuleResolution: true` for the importing article. Neither enables SCF.

| | First way: Precompiled via `@next/mdx` | Second way: Independently evaluated via NMRC |
| --- | --- | --- |
| Partial compilation | Next.js loader | Explicit `evaluate` calls |
| Nested imports | Application bundler resolves them | Application prepares namespaces in dependency order |
| Registry entries in the example | Imported `Intro` and `Disclaimer` namespaces | Evaluated `Note`, `Intro` and `Disclaimer` namespaces |
| Remark and rehype plugins | Loader configuration for partials; NMRC options for article | Options supplied to each `evaluate` call and the article |
| Component mapping | Next.js `mdx-components.tsx` for partials; NMRC `components` for article | `components` supplied explicitly to each evaluation |
| Values used inside partials | Explicit component props | Each partial's explicit `scope` or component props |
| Requires `@next/mdx` | Yes, for this loader-based example | No |

For example, a precompiled `Note.mdx` can read `**Please note:** {props.notice}`. Pass the `notice` prop through the importing components. An independently evaluated `Note.mdx` can instead read `**Please note:** {notice}` when its own `evaluate` call supplies `options.scope: { notice: "The information may change over time." }`. Passing that scope only to the root article does not inject it into already evaluated namespaces.

> [!NOTE]
> In both ways, each MDX document is compiled independently. Document-level plugins see that document's AST, not headings rendered later by imported components. For automatic preparation of reachable source documents, inherited root options, and optional composed AST analysis, see the [SCF guide](source-composition.md).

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
      enableModuleResolution: true,
      modules,
      mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
    }}
  />
);
```

With `partialModules` from either of the two ways, the same registry supplies MDX partials and image namespaces. Next.js exposes static image metadata as the default export, so the MDX variable `Logo` passes the original source and dimensions to `Image`.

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

The earlier discovery examples were verified with Next.js 16.5.1 and Turbopack. With the bundled Webpack 5.98.0, use `import.meta.webpackContext`. The [Webpack guide](module-resolution-webpack.md) shows how to build the same registry from context-relative paths.

### Learn import.meta.glob with ordinary modules

`import.meta.glob` is a bundler feature. In the tested Next.js Turbopack setup, this call in `app/articles/[slug]/page.tsx` discovers TypeScript components in the project-level `components/` directory.

```ts
const components = import.meta.glob("../../../components/*.tsx", { eager: true });
```

The result looks like `{ "../../../components/Button.tsx": ButtonModule }`. The paths are relative to the **page module calling the glob**. With `eager: true`, the values are loaded namespaces. The lazy form returns loader functions, so resolve those before registering their namespaces.

Build registry keys by resolving each glob path against the **glob caller's URL**. During MDX evaluation, NMRC resolves imports against the **MDX document's URL**. Use a consistent URL layout so both operations produce the same key for the same file.

### Discover the same image namespaces

Replace the manual image entries with a recursive glob. The consumer verified PNG files and a nested JPEG.

```ts
import type { StaticImageData } from "next/image";

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../../content/assets/**/*.{png,jpg,jpeg,webp}",
  { eager: true },
);

const pageUrl = "https://example.com/app/articles/[slug]/page.tsx";
const imageModules = Object.fromEntries(
  Object.entries(images).map(([path, namespace]) => [new URL(path, pageUrl).href, namespace]),
);
```

Using the same `pageUrl` produces the manual image keys, including `https://example.com/content/assets/logo.png`. The values are whole namespaces, so `import Logo from "../assets/logo.png"` reads the original default export.


Each eager match is included in the build. Scope the glob to assets intended for MDX.

### Alternatively, derive the URLs from import.meta.url

You can use the page module's URL as the starting point for namespace discovery. Resolve the article's URL from the same starting point so its relative imports match the resulting keys. The complete page below uses this approach.

```ts
const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../../../content/articles/article-1.mdx", moduleUrl);

const modules = Object.fromEntries(
  Object.entries(images).map(([path, value]) => [
    new URL(path, moduleUrl).href,
    value,
  ]),
);
```

## Build a dynamic Next.js article page

Use the precompiled partial namespaces, both articles, and the images already introduced. In `article-1.mdx`, keep the partial imports and the image markup you added. You can also import the date formatter and your Button. Put these imports with the others at the top of the article.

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

import * as IntroModule from "../../../content/partials/Intro.mdx";
import * as DisclaimerModule from "../../../content/partials/Disclaimer.mdx";

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../../content/assets/**/*.{png,jpg,jpeg,webp}",
  { eager: true },
);

const modules = {
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
  [new URL("../../../content/partials/Intro.mdx", moduleUrl).href]: IntroModule,
  [new URL("../../../content/partials/Disclaimer.mdx", moduleUrl).href]: DisclaimerModule,
  ...Object.fromEntries(
    Object.entries(images).map(([path, value]) => [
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
      options={{ enableModuleResolution: true, modules, mdxOptions: { baseUrl } }}
    />
  );
}
```

The slug accepts lowercase letters, digits, and hyphens between groups. It is checked before constructing a filesystem path, so a path separator or `..` cannot be used to read another directory. Treat the server content directory as application-controlled. A missing file routes to `notFound()`. Unexpected read failures and MDX errors still surface.

Start the app with `npm run dev` and open the two article routes.

1. Visiting `/articles/article-1` makes Next.js pass `article-1` in `params`. The page reads `content/articles/article-1.mdx` and computes its URL from the same module reference used for glob keys.
2. NMRC compiles the article. The package and alias imports match their exact keys. The partial and image imports resolve from the article's URL and match the discovered keys.
3. NMRC resolves `Intro.mdx` and `Disclaimer.mdx` to the precompiled namespaces. Their nested dependencies were resolved by the application bundler. The image imports provide metadata to Next Image through the `Image` component supplied by the page.
4. Visiting `/articles/article-2` reads a different file and sets a different base. The registry stays the same. This article imports only the introduction namespace.

New articles under `content/articles/` get routes independently of the registry. Deploy the article files where the server can read them at request time, relative to its working directory. For traced or standalone deployments, check that the article files are included. [Next.js output file tracing documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)

### Use evaluate when you need the result

For the same page, import `evaluate` from `next-mdx-remote-client/rsc` in place of `MDXRemote` and replace the final return with this block.

```tsx
const result = await evaluate({
  source,
  components: { Image },
  options: { enableModuleResolution: true, modules, mdxOptions: { baseUrl } },
});

if (result.error) throw result.error;
return result.content;
```

Use `evaluate` to inspect the result or handle errors yourself. On success, `content` is a ready-to-render element, and `mod.default` is the compiled MDX component alongside any named exports. It is not enumerable, so `Object.keys(mod)` and `{ ...mod }` see only the named exports. Render that component directly to pass props or a different `components` mapping. It is available with or without a registry.

`frontmatter` holds parsed frontmatter when `parseFrontmatter` is enabled, and `scope` contains the values exposed to the root document. On failure, `evaluate` returns an error and an empty module. `MDXRemote` throws the error unless you supply an `onError` component.

## Native imports in production

Code imported only by runtime MDX is not necessarily visible to the application's build. A package may load successfully with `next start` and fail when the same app runs from an isolated `output: "standalone"` deployment. This applies to MRF native fallback and to native external imports in SCF or SICF.

There are two separate requirements: the target module (and the dependencies and assets it needs) must be available in the deployment, and the runtime resolver must be able to find it. A successful development or ordinary production import does not establish either requirement for standalone output.

### Prefer a registry for application dependencies

If possible, import packages and application modules in the host application and supply their namespaces through MRF. This gives the bundler an explicit dependency instead of a runtime-only MDX import. For example:

```tsx
import * as DateFns from "date-fns";

const options = {
  enableModuleResolution: true,
  modules: { "date-fns": DateFns },
  nativeModuleImportFallback: false,
};
```

Use this registry with `evaluate` or `MDXRemote`. The same MRF registry can accompany SCF or SICF. Add other required module namespaces as appropriate. The registry does not change the deployment requirements of dependencies that themselves perform runtime-only loading.

### Include runtime-only native files and packages

Next.js output file tracing analyzes build-visible dependencies to select deployment files. It may omit npm packages referenced exclusively by MDX strings. A local runtime module may itself be included while a package it imports is absent. A Node.js built-in such as `node:path` does not require a copied npm package.

For example, include the local native modules and `date-fns` used by a server-rendered route:

```js
// next.config.mjs
export default {
  output: "standalone",
  outputFileTracingIncludes: {
    "/native-fallback": [
      "./native-modules/**/*",
      "./node_modules/date-fns/**/*",
    ],
  },
};
```

The example assumes these paths exist relative to the Next.js project root. Adapt the route pattern and file globs to your application, including any transitive runtime dependencies or assets not already traced. Do not rely on incidental file inclusion caused by a statically analyzable filesystem operation. Build and inspect the actual deployment artifact. Test it with the original project source tree and `node_modules` inaccessible, rather than starting the standalone server under the original project tree. See [Next.js output file tracing](https://nextjs.org/docs/app/api-reference/config/next-config-js/output#caveats) for route patterns, monorepo tracing roots and other deployment details.

### Resolve local native imports from the deployed document

A file can be present in the deployment but still fail to load if its URL refers to the build machine. With the audited Webpack configuration, deriving a native file base from the page module's `import.meta.url` retained a build-machine path; the audited Turbopack build used a deployed location instead. Do not rely on that bundler-specific difference for native file loading.

For a single-project deployment where the server's working directory is the application root, derive the document URL at runtime:

```tsx
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const baseUrl = pathToFileURL(join(process.cwd(), "article.mdx"));

// A relative MDX import such as "./native-modules/helper.mjs"
// now resolves relative to the deployed application root.
```

Here `article.mdx` is the location assigned to the root MDX document, not the location of the compiled Next.js server chunk. Use the actual content layout; when the article is stored in a subdirectory, preserve that directory in the base URL. If the server's working directory is not the content root (for example in a monorepo), derive the URL from an explicitly configured runtime content directory instead. For SCF and SICF, construct URL-keyed raw sources against the same layout so nested relative imports resolve consistently.

Relative native imports use their resolved URL. Bare specifiers, such as `date-fns`, are resolved by the Node.js loader from the server module executing the import, not from `mdxOptions.baseUrl`. Changing the document URL does not install a package. Logical URLs used as registry keys need not correspond to files; native local imports need usable deployed `file:` URLs. Application aliases and bundler-generated asset namespaces still belong in the registry.

### Verified production behavior

The supplied beta.6 native fallback consumer audit exercised static and dynamic imports, root and nested raw sources, registered namespaces and unregistered native imports with both Turbopack and Webpack. The standard production suites passed. In isolated standalone output, the tests confirmed the expected errors when runtime-only dependencies were missing or a native file URL referred to the build machine. Explicit file tracing includes restored the tested package and local-module imports; the Webpack build-machine URL also needed a runtime-derived base. No NMRC runtime defect was reported. The results are specific to the tested consumer and do not imply that every standalone application automatically includes native dependencies.

## Dynamic imports

Static lookups run during MDX module execution. A dynamic import returns a Promise when the expression runs, so any RSC native fallback is deferred until that point. This RSC example can use the same `{ "date-fns": DateFns }` entry as the first example.

```mdx
export const loadDates = (specifier = "date-fns") => import(specifier);
export const dates = await loadDates();

Today is {dates.format(new Date(), "PPP")}.
```

Literal and computed specifiers follow the same URL rules. A missing key in registry-only mode, a native loader failure, or a path without a usable base rejects the Promise. The async RSC path supports top-level `await`. On synchronous paths, including RSC with `disableImports: true`, await imports inside an async function, such as a browser event handler in CSR.

Dynamic imports use the preloaded namespaces or the applicable native fallback.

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

`hydrate` and `hydrateLazy` expose the compiled component in `mod.default` once execution succeeds, with or without a registry. As in RSC, it is not enumerable. Pending `hydrateLazy` results and error results have an empty `mod`.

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

Define `modules` outside the component, as above. `MDXClient` runs the MDX again when the `modules`, `scope` or `frontmatter` reference changes, which remounts the content and resets the state of its components. A registry created inside the component is new on every render. Use `useMemo` for a scope created there, and omit `modules` when the MDX was serialized without `enableModuleResolution: true`.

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

## Limitations

- **Reusable MDX in CSR.** Supply precompiled namespaces that the browser can load, or let `serialize` compile raw MDX sources with [SCF](source-composition.md#use-scf-in-the-pages-router).
- **Namespace re-exports.** MDX 3.1.1 lowers `export * as Dates from "date-fns"` like a wildcard re-export when compiling to a function body. To export the namespace under `Dates`, use `import * as Dates from "date-fns"` followed by `export { Dates }`.
- **Trust.** Execute only trusted MDX. The registry and `disableImports` control import handling. MDX still executes JavaScript. [Security considerations](../README.md#security)

## Troubleshooting

| Symptom                                                                      | What to check                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `The "modules" option requires "enableModuleResolution" to be enabled.` | Set `enableModuleResolution: true` in RSC options or remove `modules`. |
| `Expected a preloaded namespace for "…"`                                     | Supply a module namespace object, such as the result of `import * as Module`, or an object of selected exports.                                                                           |
| `Module "…" is not registered`                                               | Use the key printed in the error. For `./` or `../` imports, supply the resolved URL rather than the relative spelling.                                                                   |
| `"…" is not registered for module "…"`                                       | Include the requested export as an own property of the registry entry. For an aliased import, use the original name. A default import needs a `default` property.                         |
| `A valid mdxOptions.baseUrl is required`                                     | Supply the document's URL. In CSR, pass it to `serialize`.                                                         |
| Imports resolve from the wrong directory                                     | Use the MDX document's URL as `baseUrl`. Resolve glob paths from the caller and Webpack context keys from the context directory.                                                         |
| Native package is not found only in standalone output | Check that the runtime-only package and its dependencies are deployed and resolvable from the generated server module. Use MRF or [explicit tracing includes](#include-runtime-only-native-files-and-packages). |
| A native local file import refers to the build machine | Use a [runtime-derived file URL](#resolve-local-native-imports-from-the-deployed-document) and include the target file in the deployment. |
| `nativeModuleImportFallback: false` appears to be ignored | Enable MRF as well as SCF or SICF; the option has no effect without MRF. |
| Serialized MDX fails after upgrading                                         | Serialize and hydrate with matching NMRC builds and regenerate saved compiled output.                                                                                                     |

## Performance and compatibility

With MRF, SCF and SICF off, standard RSC evaluation leaves the module-resolution compiler unloaded. Serialization with MRF off also leaves that compiler unloaded. SCF and SICF can reuse module resolution infrastructure even when MRF is off. The CSR bundle still includes the synchronous resolver code. With MRF enabled, the first import lookup initializes the resolver for that execution.

During earlier 3.1.0 development, production fixtures built with Vite and Next.js using Turbopack and Webpack added **417–458 gzip bytes** to the initial application JavaScript over v3.0.0 with module resolution off. Those figures cover `MDXClient`, `MDXClientLazy`, `hydrate`, and `hydrateLazy`. They describe the JavaScript requested at startup, measured as gzip-compressed bytes.

In the earlier beta implementation, opting in added about **20–23%** to compile, serialize, and RSC evaluation times for the measured 10 KiB imports-free fixture compared with the same integrated build with the feature off. Eager discovery can still add every matched file to the application build.

These measurements use React 19 and Node.js 24.22.3 with specific fixtures and toolchain versions. See the [cost analysis](experimental/module-resolution/MR10B-COST-ANALYSIS.md) for the comparison, variability, and reproduction commands.

The earlier measurements are historical. Beta.6 production behavior has been verified in the consumer described in [native imports in production](#native-imports-in-production) and the [SCF production validation](source-composition.md#production-validation). Those results do not establish new bundle-size or performance measurements.
