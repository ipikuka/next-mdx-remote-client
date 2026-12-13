# Module Resolution

Starting in `next-mdx-remote-client` **v3.1.0**, you can opt in to module resolution for remote MDX. Start with [one package import](#your-first-import), then learn [how document URLs work](#module-specifiers-and-baseurl). The [complete Next.js page](#build-a-dynamic-nextjs-article-page) brings those ideas together with reusable MDX and images.

## Why imports are challenging in remote MDX (Remote MDX imports work differently)

When a Next.js application imports a **local MDX file** as a module, a configured MDX loader (`@next/mdx`) compiles it and the bundler sees its imports. The bundler can resolve both of these the same way it would in a TypeScript file.

```ts
import { format } from "date-fns";
import { Button } from "@/components/Button";
```

On the otherhand, **Remote MDX** is source text passed to `next-mdx-remote-client` (NMRC). It can come from a local file, a CMS, a database, or an API. Even when the text comes from your own disk, reading the file and passing the text to NMRC leaves its imports outside the application's bundle graph.

Traditional MDX execution can use `baseUrl` to turn a relative path into a URL and let the runtime try to import it. That can work when the runtime already understands the target. A URL base provides a location. Framework aliases, TypeScript source, and imported image metadata depend on the host's resolution rules or transforms. Even a package name such as `date-fns` depends on which runtime does the loading and what it can see.

With module resolution enabled, **MDX can import modules supplied by the application**. The `modules` option connects names used in MDX to those values. RSC checks that registry first and lets the server runtime try to import a missing module by default. CSR resolves imports from the supplied registry.

**Only execute trusted MDX**, including reusable documents from a CMS. MDX executes JavaScript. The registry controls import lookup only, so the normal [MDX security considerations](../README.md#security) still apply.

### Why baseUrl alone was not enough

To see where `baseUrl` alone falls short, consider this import in `content/articles/article-1.mdx`:

```mdx
import { Button } from "../../components/Button.tsx";

<Button>Browser article</Button>
```

Without opting in to module resolution, the RSC API uses native imports. A `baseUrl` such as the following gives the runtime a location to resolve against.

```ts
const baseUrl = "file:///my-project/content/articles/article-1.mdx";
```

That base URL resolves the import to the following file URL.

```text
file:///my-project/components/Button.tsx
```

However, resolving a module's URL does not mean that the runtime can load and execute it. Node.js cannot natively execute TSX files, and the application's bundler does not process imports generated during runtime MDX compilation.

This could work if the target module were already transpiled into JavaScript and accessible to the runtime through a supported module URL.

The `modules` option solves this problem by letting the application import the module through its normal bundling process and supply its namespace to NMRC:

```ts
import * as ButtonModule from "../../components/Button";

const modules = {
  "file:///my-project/components/Button.tsx": ButtonModule,
};
```

The `baseUrl` determines the module's identity, while `modules` provides the actual module.

This makes it possible to use application components, TypeScript modules, framework aliases, and bundler-generated asset exports directly from remote MDX, without requiring the runtime to load or transpile those files itself.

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

This example needs only the package name and its namespace. You can start using imports with this one entry.

### Register only the exports you need

You do not have to register an entire module namespace. If your MDX documents only use specific exports from a package, you can register an object containing those exports instead.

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

An import of `date-fns/locale` looks up its own key. Registry-only execution reports `Module "date-fns/locale" is not registered` when that key is absent. With the default RSC fallback, the runtime can load that subpath. The namespace from `import * as Dates from "date-fns"` contains the supplied properties. Reading `Dates.addDays` gives `undefined` when that property is absent.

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

Passing `{}` enables module resolution with an empty registry. Add `nativeModuleImportFallback: false` to require every surviving lookup to have a registry entry. When `modules` is omitted, the option has no effect and native imports follow the standard MDX pipeline. That pipeline can require `mdxOptions.baseUrl` even when an opted-in RSC import of the same bare specifier would work without it. When `disableImports` is enabled, the compiler retains its existing import removal rules and fallback stays off for any remaining static or dynamic lookups.

An own registry key always takes precedence. With `{ "date-fns": { format } }`, even an unused `import { addDays } from "date-fns"` throws the missing-binding error above. The server attempts native loading only for an absent module key. Native misses use the same `import()` behavior as standard MDX. For example, a missing named binding can evaluate to `undefined` on the native path because MDX reads it from the loaded namespace. A native module with a callable export named `then` can yield the value supplied by that function because `import()` resolves a Promise. [JavaScript `import()` and module namespaces](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/import#module_namespace_object)

### What a module namespace contains

`import * as DateFns` is ordinary JavaScript. The resulting **module namespace** exposes exports under their original names, such as `DateFns.format`. A module with a default export exposes it as `namespace.default`. A namespace can be the entire value for one registry key even when different articles need different exports from it.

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

Pass the namespace itself. Passing `DateFns.format` supplies a single function, and passing `GitHubSlugger.default` supplies a constructor. NMRC expects exports at the top level of the registered namespace and uses them as supplied. For a side-effect-only import, the host module system handles initialization when it loads the package. NMRC's lookup leaves that initialization alone.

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

// Inside your Server Component
return (
  <MDXRemote
    source={source}
    components={{ Notice }}
    options={{ scope: { edition: "Winter" }, modules: { "date-fns": DateFns } }}
  />
);
```

Use `components` to supply JSX tags or override Markdown elements such as `h2`. Use `scope` for values MDX can reference directly. Use optional `modules` for imports. Server execution takes the registry under `options.modules` and can also accept raw MDX strings for [reusable documents](#second-way-register-raw-mdx-source-in-rsc). Client execution accepts preloaded namespaces only.

### Entry points and compatibility

Module resolution uses the [existing package entry points](../README.md#the-packages-exported-subpaths).

```ts
import { evaluate, MDXRemote } from "next-mdx-remote-client/rsc";
import { serialize } from "next-mdx-remote-client/serialize";
import { MDXClient, MDXClientLazy, hydrate, hydrateLazy } from "next-mdx-remote-client/csr";
```

Pass `options.modules` to `evaluate` or `MDXRemote` to opt in. An empty registry enables module resolution, while omission or `modules: undefined` uses the standard compiler. For CSR, pass `options.enableModuleResolution: true` to `serialize`, then supply `modules` where the MDX executes. Omission, `undefined` and `false` keep standard serialization. Passing a registry at execution does not transform already compiled MDX.

You can render output from the opted-in serializer without a registry when no registry import runs. A static lookup that needs a registry reports the error during execution. A dynamic lookup rejects its Promise when called.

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

The application resolves the alias when it imports `ButtonModule`. Inside MDX, the alias is just the spelling of a registry key. These examples can omit `baseUrl` because they use only exact-key namespace imports and need no document URL.

### Relative imports need a starting point (Why relative imports need a baseUrl)

Suppose both `article.mdx` (`content/articles/article.mdx`) and `Intro.mdx` (`content/partials/Intro.mdx`) contain the same relative import, but they are located in different directories.

```mdx
import Utils from "./utils.js";
```

The same import statement refers to two different utility files:

- `content/articles/article.mdx` → `content/articles/utils.js`
- `content/partials/Intro.mdx` → `content/partials/utils.js`

Using absolute URL keys in the registry allows NMRC to distinguish between these modules.

`mdxOptions.baseUrl` is the URL of the **MDX document being evaluated**. Its directory supplies the starting point for relative imports. A Next.js page URL, the application root, and the JavaScript caller's URL each describe a different location. Choose a URL that identifies the MDX document itself, or assign the document a logical URL.

Now consider `article.mdx` importing `Intro.mdx` as a reusable partial:

```text
app/articles/[slug]/page.tsx
content/articles/article.mdx
content/partials/Intro.mdx
```

**`content/articles/article.mdx`**

```mdx
import Intro from "../partials/Intro.mdx";

<Intro />
```

The following three approaches (logical URL, filesystem URL, and `import.meta.url`) demonstrate how to establish the document's `baseUrl` and the corresponding registry key for the same import.

### A. Assign a logical URL

For content from a CMS or a database, you may already have a stable way to identify documents. A logical URL can represent that identity without being a public address. Use a string base and write the resolved key directly.

```ts
const baseUrl = "https://example.com/content/articles/article.mdx";

const modules = {
  "https://example.com/content/partials/Intro.mdx": IntroModule,
};
```

`../` moves up from `content/articles/` to `content/`. The rest of the path identifies `partials/Intro.mdx`. NMRC uses the resulting URL string to find `IntroModule` in the registry.

These URLs can exist solely as identifiers within your application. On an RSC registry miss, the resulting HTTPS URL is passed to the native loader. The default Node.js loader does not support HTTPS imports. Supply a registry entry when using a logical URL for a local module.

### Compute a URL key with .href

When you compute a key, `new URL()` returns a standard JavaScript `URL` object. Its `.href` property gives the full URL as a string.

```ts
const introUrl = new URL("../partials/Intro.mdx", baseUrl);
const introKey = introUrl.href; // "https://example.com/content/partials/Intro.mdx"
```

`baseUrl` accepts a string or a `URL` object. A registry key uses the string form. You can write that string directly, as in the logical URL example above, or compute it programmatically.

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

Your application reads the source explicitly. `pathToFileURL()` handles spaces and platform-specific paths for both keys and bases. In this example the MDX import resolves to `file:///my-project/content/partials/Intro.mdx` and works because the registry uses that same identity. A `file:` URL also lets RSC fall back to a native import when the target is deployed and has a format the loader supports, such as the `.mjs` utility above.

### C. Derive a URL from import.meta.url

`import.meta.url` is a string identifying the JavaScript module where the expression appears. In `app/articles/[slug]/page.tsx` it identifies that module. Passing it directly as the MDX base would resolve the article's relative imports from `app/articles/[slug]/`. The direct form works when the module URL provides the intended resolution directory, for example for inline MDX that uses siblings of the module. For an MDX file elsewhere, derive the document's own URL.

```ts
const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../../../content/articles/article.mdx", moduleUrl);
const modules = { [new URL("../partials/Intro.mdx", baseUrl).href]: IntroModule };
```

The three `../` segments go up from `[slug]/` through `articles/` and `app/` to the project level. `baseUrl` now identifies the article. In the tested Turbopack setup, the intermediate `URL` object lets these expressions resolve URL strings at runtime without Turbopack treating the derived path as an asset reference. Bundlers can transform `import.meta.url`. Derive both keys and bases from the same reference so they stay consistent, even if the resulting URL differs from a physical source-file URL.

For a native fallback, check that the derived URL points to the actual deployed file. The resulting URL and the server loader determine loadability for all three approaches. Bare package names, package subpaths, and Node.js built-ins remain independent of the base. [Node.js ESM resolution](https://nodejs.org/docs/latest-v24.x/api/esm.html#resolution-and-loading-algorithm)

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

NMRC resolves `/`, `./`, `../`, and `//` as URLs and looks up only the resulting key. All other categories retain the exact specifier, including already absolute URLs. A root-relative import `/images/logo.png` with a Unix `file:` base resolves to `file:///images/logo.png`, at the filesystem root. With an HTTPS base, it resolves from the origin root. An explicit ESM import is a registry lookup. An ordinary Markdown image URL is a browser URL.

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

### Write the reusable documents once

Add these three files under `content/partials/`. `Intro.mdx` and `Disclaimer.mdx` both use the same `Note.mdx`.

**`Intro.mdx`**

```mdx
import Note from "./Note.mdx";

Welcome to the article.

<Note />
```

**`Disclaimer.mdx`**

```mdx
import Note from "./Note.mdx";

For reference only.

<Note />
```

**`Note.mdx`**

```mdx
Updates are posted here.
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

The application now has **two ways** to supply those same partials.

### First way: Register precompiled MDX namespaces via `@next/mdx`

The bundler can compile the reusable files into importable modules thanks to `@next/mdx`. Install `@next/mdx`, `@mdx-js/loader`, `@mdx-js/react`, and `@types/mdx` in the consumer app. Wrap the existing Next config with `createMDX()` as below and add the required App Router `mdx-components.tsx` provider file at the project root. The partials (reusable mdx files) are ordinary modules under `content/`, so the default `pageExtensions` can stay in place (we can import `content/partials/Intro.mdx` as a reusable component in a page). See the [Next.js MDX setup](https://nextjs.org/docs/app/guides/mdx).

```js
// next.config.mjs for the precompiled approach
import createMDX from "@next/mdx";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // no need to configure `pageExtensions`
  // ...other config
};

// pass empty mdx options, no need any plugin
const withMDX = createMDX({});

export default withMDX(nextConfig);
```

If you have no additional Next.js options, use this shorter configuration:

```js
// next.config.mjs
import createMDX from "@next/mdx";

export default createMDX()({});
```

Create `mdx-components.tsx` because `@next/mdx` requires it in App Router projects.

```tsx
// mdx-components.tsx
import type { MDXComponents } from "mdx/types";

export function useMDXComponents(): MDXComponents {
  return {}; // pass empty object, because we provide our components in place
}
```

From `app/articles/[slug]/page.tsx`, register the partials imported directly by the article. The bundler resolves their nested imports, so `Note.mdx` is already available to them.

```tsx
import { MDXRemote } from "next-mdx-remote-client/rsc";

import * as IntroModule from "../../../content/partials/Intro.mdx";
import * as DisclaimerModule from "../../../content/partials/Disclaimer.mdx";

const modules = {
  "https://example.com/content/partials/Intro.mdx": IntroModule,
  "https://example.com/content/partials/Disclaimer.mdx": DisclaimerModule,
};

export function Article({ source }: { source: string }) {
  const baseUrl = "https://example.com/content/articles/article-1.mdx";
  return <MDXRemote source={source} options={{ modules, mdxOptions: { baseUrl } }} />;
}
```

NMRC still compiles the article source. The default export of each precompiled namespace is the document component, and explicit named exports are available under their names. Use the same namespace registration for an MDX layout that you import and render around another block of content.

### Second way: Register raw MDX source in RSC

You can instead supply source strings and let NMRC prepare the modules. Start by reading the files directly on the server. Use the same logical URL keys as in the precompiled example, and add `Note.mdx` because NMRC will resolve the nested imports this time.

```tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MDXRemote } from "next-mdx-remote-client/rsc";

export async function Article() {
  const [source, introSource, disclaimerSource, noteSource] = await Promise.all(
    [
      "articles/article-1.mdx",
      "partials/Intro.mdx",
      "partials/Disclaimer.mdx",
      "partials/Note.mdx",
    ].map((path) => readFile(join(process.cwd(), "content", path), "utf8")),
  );

  const partialModules = {
    "https://example.com/content/partials/Intro.mdx": introSource,
    "https://example.com/content/partials/Disclaimer.mdx": disclaimerSource,
    "https://example.com/content/partials/Note.mdx": noteSource,
  };

  return (
    <MDXRemote
      source={source}
      options={{
        modules: partialModules,
        mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
      }}
    />
  );
}
```

This approach uses plain file reads. A CMS can supply the same strings under the same keys. If you prefer file identities, use `pathToFileURL()` for both the article and every raw partial key, following [the filesystem approach](#b-derive-a-url-from-a-filesystem-path).

During each evaluation, NMRC follows the article's static imports. It prepares only reachable source strings. For the first article, both partials import `Note.mdx` and share the same prepared module. It is compiled and executed once even though `<Note />` renders in two places. For the second article, the registry can stay exactly the same and `Disclaimer.mdx` remains unprepared. Circular dependencies fail with a diagnostic that includes the chain of document URLs.

The root and its imported raw documents share `mdxOptions`, with each child's registry URL as its own `baseUrl`. That is why `./Note.mdx` resolves relative to `Intro.mdx`, and why a partial can import a package from the same registry or resolve its own `../assets/logo.png`. Use a canonical absolute URL string for every raw source that is used. Pass root scope values as props to a child when it needs them. To forward component overrides, render `<Intro components={props.components} />`. Parsed frontmatter is separate from the module's exports. Use an explicit export when another document needs to import a value.

### Register image namespaces by hand

Assume `logo.png`, `banner.png`, and `cover.png` already exist under `content/assets/`. Extend `article-1.mdx` with the three imports at the top, then place these image elements where you want them in the article.

```mdx
import Logo from "../assets/logo.png";
import Banner from "../assets/banner.png";
import Cover from "../assets/cover.png";

You show some images in the article.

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

Here `partialModules` is the registry from the previous example. A Next.js static image module exposes image metadata as its default export. The namespace retains that export so the MDX variable `Logo` receives the same metadata that an application import would. The `Image` component receives it through `src` and can use its dimensions and any placeholder metadata.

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

The discovery examples below use Turbopack. With Next.js 16.5.1 and its bundled Webpack 5.98.0, use `import.meta.webpackContext` to supply the same registry. The [Webpack guide](module-resolution-webpack.md) covers discovery and the verified raw and precompiled MDX setup.

### Learn import.meta.glob with ordinary modules

`import.meta.glob` is a bundler feature. In the tested Next.js Turbopack setup, this call in `app/articles/[slug]/page.tsx` discovers TypeScript components in the project-level `components/` directory.

```ts
const components = import.meta.glob("../../../components/*.tsx", { eager: true });
```

The result looks like `{ "../../../components/Button.tsx": ButtonModule }`. The paths are relative to the **page module calling the glob**. `eager: true` makes the result contain loaded module namespaces. In the lazy form, the values are loader functions that return Promises when called. A loader function itself is unsuitable as a registry entry.

A glob returns paths, while the registry needs URL keys for document-relative imports. Resolve each glob path against the **glob caller's URL**, then resolve imports in MDX against the **MDX document's URL**. The next examples keep the logical URLs from the manual registries so only the way you gather the entries changes.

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

The query-only rule worked in development and production. The glob pattern already limits discovery to your partials directory, so the rule needs no additional directory condition for these examples. The rule targets imports queried with `?raw`. An app that also compiles MDX can keep the text rule and normal MDX transforms distinct. The validated mixed example scoped transforms and raw discovery to separate directories.

Normal static image imports use Next.js's existing image handling. Filesystem reads and CMS strings already provide source text and need no raw bundler rule. Raw preparation itself only needs the source strings and works without `@next/mdx`. The installed Next.js types provide `import.meta.glob`, including the type parameter used below. See the [Turbopack glob and raw import documentation](https://nextjs.org/docs/app/guides/migrating/from-vite#step-7-migrate-the-environment-variables).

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

Adding a matching file in development updates the discovered entries. Rebuild to include new matches in production. Start by discovering folders reserved for reusable MDX such as `content/partials/` or `content/shared/`. Eager discovery includes all matched text in the application build. NMRC prepares only the statically reached documents when it evaluates an article. You choose the folders and discovery scope.

### Discover the same image namespaces

Replace the named image imports and their manual entries with this glob. It covers the same PNG files and supports nested directories and several image extensions.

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

Using the same `pageUrl`, the glob paths resolve to `https://example.com/content/assets/logo.png`, `https://example.com/content/assets/banner.png`, and `https://example.com/content/assets/cover.png`. These are the manual image keys. The values are still whole image namespaces, so `import Logo from "../assets/logo.png"` reads the original default export.

| Option   | Raw MDX                                 | Image modules                                              |
| -------- | --------------------------------------- | ---------------------------------------------------------- |
| `eager`  | `true` to obtain the values directly    | `true` to obtain the namespaces directly                   |
| `import` | `"default"` to select the source string | Omitted to preserve the namespace and its `default` export |
| `query`  | `"?raw"` to select the text rule        | Omitted to use the image pipeline                          |

The same recursive pattern can register hundreds of reusable images. Each eager match has a bundling cost, so scope the glob to assets intended for MDX. The example discovers `content/assets/` independently of `content/partials/`.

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

Start the app with `npm run dev` and open the two article routes in your browser.

1. Visiting `/articles/article-1` makes Next.js pass `article-1` in `params`. The page reads `content/articles/article-1.mdx` and computes its URL from the same module reference used for glob keys.
2. NMRC compiles the article. The package and alias imports match their exact keys. The partial and image imports resolve from the article's URL and match the discovered keys.
3. NMRC prepares `Intro.mdx` and `Disclaimer.mdx` using their own URLs. Both resolve `Note.mdx` to one shared module. The image imports provide metadata to Next Image through the `Image` component supplied by the page.
4. Visiting `/articles/article-2` reads a different file and sets a different base. The registry stays the same. This article reaches only `Intro.mdx` and `Note.mdx`.

Add another article under `content/articles/` to give it a route without adding a registry entry. Add a reusable partial or asset in a matching glob directory to pick it up through discovery. The article sources are read on request. The reusable files are bundled. Deploy the article directory where the Node.js server can read it, relative to its working directory. For a traced or standalone deployment, check that the article files are included, and add a route-specific tracing include if needed. See the [Next.js output file tracing documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).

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

Use `MDXRemote` when you want a rendering component. Use `evaluate` when you also need the evaluation result or want to handle errors yourself. A successful `evaluate` call returns a ready-to-render React element in `content` and the compiled MDX component in `mod.default`, alongside any named exports. Render that component directly when you want to pass props or provide a different `components` mapping. The `modules` option controls import resolution. `mod.default` is available with or without a registry.

`frontmatter` holds parsed frontmatter when `parseFrontmatter` is enabled, and `scope` contains the values exposed to the root document. On failure, `evaluate` returns an error and an empty module. `MDXRemote` throws the error unless you supply an `onError` component.

## Native imports in production

Runtime imports from MDX are invisible to the application bundler. In the Next.js verification, the Turbopack and Webpack production trace manifests omitted both the runtime-only `date-fns` dependency and the native `.mjs` utility. Full-project deployments had both files available and rendered successfully. Deployments that ship only traced files need to include runtime-only dependencies explicitly. A native `file:` URL must still resolve to the file in the deployed application.

For example, a Next.js application serving the preceding article structure can include the necessary files for its article routes. Adjust the patterns to match the actual runtime files and packages in your deployment. [Next.js output file tracing](https://nextjs.org/docs/pages/api-reference/config/next-config-js/output#caveats)

```js
// next.config.mjs
export default {
  outputFileTracingIncludes: {
    "/articles/*": ["./content/utils/**/*.mjs", "./node_modules/date-fns/**/*"],
  },
};
```

Native imports use the runtime's package resolution context. A relative specifier uses the resolved URL, and a bare specifier resolves from the server module executing the import. Application aliases and bundler-specific asset transforms still belong in the registry. Native fallback gives trusted MDX access to modules that the server runtime can load.

## Dynamic imports

A static import is resolved while the document's module executes. A dynamic import waits until the expression runs and returns a Promise. With hybrid RSC resolution, a registry miss starts the native import only when that expression runs. For a registry hit, use the same `{ "date-fns": DateFns }` entry as in the first example.

```mdx
export const loadDates = (specifier = "date-fns") => import(specifier);
export const dates = await loadDates();

Today is {dates.format(new Date(), "PPP")}.
```

You can use a literal such as `import("date-fns")` or calculate the specifier before the call. The key follows the same URL rules. Missing keys in registry-only mode, native loader failures in hybrid mode, and path-based dynamic imports without a usable base all reject the Promise. RSC's normal async execution supports authored top-level `await`. A synchronous execution path, including CSR or RSC with `disableImports: true`, requires that authored awaits run inside an async function instead.

Raw MDX reached only by `import()` is outside automatic preparation. Register a precompiled namespace for a dynamic-only dependency. A dynamic lookup can also find a raw MDX module already prepared through a reachable static import in the same evaluation.

## Render serialized MDX in the browser (in App router)

The CSR APIs use preloaded namespaces for module lookup. Native `import()` is asynchronous, while `hydrate` and `MDXClient` execute synchronously. `hydrateLazy` and `MDXClientLazy` defer that synchronous execution. Both static and dynamic CSR imports use the registry.

Pass only the serialized MDX fields (`compiledSource`, `frontmatter`, and `scope`) from the Server Component to the Client Component. Import the namespaces and build the `modules` registry in the Client Component’s module. A namespace can contain functions, React components, and other values that React cannot serialize across that boundary.

On the initial page load, Next.js can render the Client Component on the server before hydrating it in the browser. The registry comes from the component’s imports in both environments.

For example, suppose this is the MDX for `content/articles/article-1.mdx`.

```mdx
import { Button } from "../../components/Button.tsx";

<Button>Browser article</Button>
```

The server enables module resolution and uses a logical article URL when serializing.

```tsx
// Article.tsx (a server component in app router)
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

The browser registry uses the absolute key that the server compiler gets from resolving the Button import. For a `client-article.tsx` beside the dynamic page, load the namespace from the same host path as the page.

```tsx
// client-article.tsx (client component)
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

Use the same top-level `modules` prop with `MDXClientLazy`. With the direct APIs, supply it with the hydration inputs, for example `hydrate({ compiledSource, frontmatter, scope, modules })` or `hydrateLazy({ compiledSource, frontmatter, scope, modules })`. For reusable MDX in CSR, supply a precompiled namespace that the browser can load. Raw source preparation runs in RSC only. Lazy hydration defers execution, and that execution is still synchronous. Await dynamic imports inside async handlers or functions rather than at the top level.

`hydrate` and `hydrateLazy` expose the compiled component in `mod.default` once execution succeeds, with or without a registry. Pending `hydrateLazy` results and error results have an empty `mod`.

## Render serialized MDX in the browser (in Pages router)

Use this example as an alternative to the [App Router example](#render-serialized-mdx-in-the-browser-in-app-router). Choose one implementation for the `/articles/[slug]` route in your application. In the Pages Router, the page can render `MDXClient` directly, with no separate Client Component or `"use client"` directive.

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

`getServerSideProps` runs on the server. It reads `params.slug`, validates it before constructing the file path, and serializes the requested article. Invalid slugs and missing files return a 404. Unexpected read errors and compilation errors surface normally. The page props contain only `compiledSource`, `frontmatter`, and `scope`. [Next.js getServerSideProps reference](https://nextjs.org/docs/pages/api-reference/functions/get-server-side-props)

The registry lives in the page module and stays out of the serialized props. The normal `ButtonModule` import makes the namespace available for both server rendering and browser hydration. Each article gets its own logical `baseUrl`, such as `https://example.com/content/articles/article-1.mdx` or `https://example.com/content/articles/article-2.mdx`. Both resolve the Button import to `https://example.com/components/Button.tsx`, so they can share the same registry.

For static article pages, list the slugs with `getStaticPaths` and use `getStaticProps` to read and serialize each article. `MDXClientLazy`, `hydrate`, and `hydrateLazy` take the same namespace registry described in the [App Router example](#render-serialized-mdx-in-the-browser-in-app-router). [Next.js getStaticPaths reference](https://nextjs.org/docs/pages/api-reference/functions/get-static-paths)

### Comparison of the two approaches in Client Side Rendering

|                               | App Router CSR              | Pages Router CSR                         |
| ----------------------------- | --------------------------- | ---------------------------------------- |
| Compilation                   | Server Component            | `getServerSideProps` or `getStaticProps` |
| Execution                     | Client Component            | Page Component                           |
| `"use client"`                | Required                    | Not required                             |
| Separate `ClientArticle`      | Required in this example    | Not required                             |
| Registry transfer             | Inside the Client Component | In the page module                       |
| NMRC API                      | `serialize` + `MDXClient`   | `serialize` + `MDXClient`                |
| Automatic raw MDX preparation | No                          | No                                       |

## Limitations

- **Module availability and exports.** The application installs and bundles modules and supplies namespaces. RSC can [fall back to the native loader](#let-the-server-load-unregistered-modules) on a registry miss. CSR uses registry lookup. Supply exports in the shape produced by the module or bundler.
- **URL keys.** Relative, root-relative, and protocol-relative imports need a usable document `baseUrl`. Register the [resolved URL key](#which-specifiers-use-the-base-url), since lookup uses that key without trying the original relative spelling.
- **Raw MDX.** Only RSC with module resolution enabled prepares raw MDX. It follows reachable static dependencies and rejects cycles. Dynamic imports can access namespaces prepared through the static graph. For dependencies reached only dynamically, and for MDX imports in CSR, supply precompiled namespaces.
- **Namespace re-exports.** MDX 3.1.1 lowers `export * as Dates from "date-fns"` like a wildcard re-export when compiling to a function body. To export the namespace under `Dates`, use `import * as Dates from "date-fns"` followed by `export { Dates }`.
- **CSR execution and transport.** CSR execution is synchronous. Await dynamic imports inside async functions or event handlers. Supply namespaces where the MDX executes and keep the registry out of serialized props because namespaces can hold non-serializable values.
- **Discovery and bundling.** Globs, raw imports, asset loading, and MDX precompilation depend on your application's bundler and configuration. Eager discovery includes every match in the build even though NMRC prepares only reachable raw MDX dependencies during evaluation.
- **Compatibility.** Use a compiler and runtime from the same NMRC build. Regenerate persisted `compiledSource` when upgrading.
- **Trust.** Execute only trusted MDX. The registry and `disableImports` affect import handling, and MDX retains its ability to execute JavaScript. See the [security considerations](../README.md#security).

## Troubleshooting

| Symptom                                                                      | What to check                                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Expected a preloaded namespace for "…"`                                     | Supply a module namespace object, such as the result of `import * as Module`, or an object of selected exports.                                                                           |
| `Module "…" is not registered`                                               | Use the key printed in the error. For `./` or `../` imports, supply the resolved URL rather than the relative spelling.                                                                   |
| `"…" is not registered for module "…"`                                       | Include the requested export as an own property of the registry entry. For an aliased import, use the original name. A default import needs a `default` property.                         |
| `A valid mdxOptions.baseUrl is required`                                     | Supply the document's URL. In CSR, pass it to `serialize`. In RSC, raw MDX reached through static imports also needs a root base.                                                         |
| Everything looks correct but relative imports point to a different directory | Use the MDX file's URL for its base. Resolve glob paths against the module that calls the glob. Keep logical, file-derived, or bundler-derived identities consistent within one registry. |
| The raw glob fails or returns modules with unexpected shapes                 | Check the Turbopack `?raw` text rule, `eager: true`, and `import: "default"`. For images, keep the full namespace and omit the raw query.                                                 |
| Raw MDX fails during browser execution                                       | Register a browser-compatible precompiled MDX namespace, or prepare the raw documents through RSC.                                                                                        |
| `Circular MDX dependency`                                                    | Follow the URL chain in the error to find and remove the import that closes the cycle.                                                                                                    |
| Serialized MDX fails after upgrading                                         | Serialize and hydrate with matching NMRC builds and regenerate saved compiled output.                                                                                                     |

## Performance and compatibility

With module resolution off, standard RSC evaluation and serialization leave the module-resolution compiler unloaded. The CSR bundle still includes the synchronous resolver code. With a registry supplied, the first import lookup initializes the resolver for that execution.

During 3.1.0 development, production fixtures built with Vite and Next.js using Turbopack and Webpack added **417–458 gzip bytes** to the initial application JavaScript over v3.0.0 with module resolution off. Those figures cover `MDXClient`, `MDXClientLazy`, `hydrate`, and `hydrateLazy`. They describe the JavaScript requested at startup, measured as gzip-compressed bytes.

Opting in added about **20–23%** to compile, serialize, and RSC evaluation times for the measured 10 KiB imports-free fixture compared with the same integrated build with the feature off. Raw MDX preparation compiles reachable dependencies. Eager discovery can still add every matched file to the application build.

These measurements use React 19 and Node.js 24.22.3 with specific fixtures and toolchain versions. See the [cost analysis](experimental/module-resolution/MR10B-COST-ANALYSIS.md) for the comparison, variability, and reproduction commands.
