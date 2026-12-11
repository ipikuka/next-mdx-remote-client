# Experimental Module Resolution

## Your first import

When your application imports an MDX file directly, its bundler can resolve the file's imports at build time. Remote MDX arrives as source text, often from a CMS or a database. Experimental `next-mdx-remote-client` (NMRC) lets that text import modules the host application supplies.

For example, a CMS document can use a button from your application:

```mdx
import { Button } from "@/components";

# Hello World

<Button>Continue</Button>
```

In this example, `@/components` is an application alias for a module that exports `Button`:

```tsx
// components/index.tsx
import type { ReactNode } from "react";

export function Button({ children }: { children: ReactNode }) {
  return <button type="button">{children}</button>;
}
```

Import that module as a namespace in your application and pass it under the key the MDX uses:

```tsx
import * as AppComponents from "@/components";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

export function Article({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ modules: { "@/components": AppComponents } }} />;
}
```

Your application decides which modules are available. NMRC looks them up in the supplied registry. Package installation, filesystem access, bundling, and fetching source from a CMS are all handled by your application.

**Only execute trusted MDX.** MDX can execute JavaScript, including in imported raw MDX documents. The registry controls which imports resolve. It provides no sandbox. See the [security considerations](../README.md#security).

## Installation and entry points

These features target `3.1.0-beta.0`. After the beta is published, install it with:

```bash
npm install next-mdx-remote-client@beta
```

The package is ESM-only and requires Node.js `^22.18.0 || >=24.11.0`. Use matching versions of React and React DOM in the supported range `^18.3.0 || ^19.0.0`, subject to your framework's own requirements.

| Entry point (after `next-mdx-remote-client`) | Exports                                                |
| -------------------------------------------- | ------------------------------------------------------ |
| `/experimental/rsc`                          | `evaluate`, `MDXRemote`                                |
| `/experimental/serialize`                    | `serialize`                                            |
| `/experimental/csr`                          | `MDXClient`, `MDXClientLazy`, `hydrate`, `hydrateLazy` |

The [stable entry points](../README.md) remain available. Opt in with the experimental paths where you need module resolution. These paths are beta APIs. When serializing for the browser, use the experimental serializer and runtime from the same package version. Regenerate stored `compiledSource` when upgrading. Cross-version compatibility for the experimental compiled output is unsupported.

## The modules registry

`modules` is optional. Each key identifies a module, and each namespace exposes the exports that MDX can import. With `{ "@/components": AppComponents }`, `import { Button } from "@/components"` reads `AppComponents.Button`. A default import reads the namespace's `default` export. Pass the original namespace with `import * as ...` so its export names and values are preserved, including for assets.

RSC accepts module namespaces and raw MDX source strings under `options.modules`. Raw source strings use [automatic MDX preparation](#prepare-raw-mdx-on-the-server). CSR execution accepts only namespaces via the top-level `modules` prop or argument. The experimental serializer receives compiler options and sends no registry to the client.

Use `components` to supply JSX tags by name or override Markdown elements, `scope` for values used directly in expressions, and `modules` for values addressed by ESM imports. They can be used together:

```mdx
import { Button } from "@/components";

<Notice>There are {remaining} seats left.</Notice>
<Button>Reserve a seat</Button>
```

```tsx
import type { ReactNode } from "react";
import * as AppComponents from "@/components";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

function Notice({ children }: { children: ReactNode }) {
  return <aside>{children}</aside>;
}

export function Reservation({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      components={{ Notice }}
      options={{
        scope: { remaining: 3 },
        modules: { "@/components": AppComponents },
      }}
    />
  );
}
```

## Import npm packages

Install the packages in your application:

```bash
npm install date-fns github-slugger
```

Use the exact package or subpath as the key. This document uses a default import, a renamed named import, a namespace import, a subpath import, and a side-effect-only import:

```mdx
import GithubSlugger from "github-slugger";
import { format as formatDate } from "date-fns";
import * as dates from "date-fns";
import { enUS } from "date-fns/locale";
import "date-fns";

# Release notes

Slug: {new GithubSlugger().slug("Release Notes")}

Date: {formatDate(new Date(2026, 0, 15), "PPP", { locale: enUS })}

Days in January: {dates.getDaysInMonth(new Date(2026, 0, 15))}
```

```tsx
import * as DateFns from "date-fns";
import * as DateFnsLocale from "date-fns/locale";
import * as GitHubSlugger from "github-slugger";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const modules = {
  "date-fns": DateFns,
  "date-fns/locale": DateFnsLocale,
  "github-slugger": GitHubSlugger,
};

export function ReleaseNotes({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ modules }} />;
}
```

A side-effect-only import still requires a registry entry. Loading the module in the host application runs its initialization under the host module system's normal rules. NMRC's lookup does not run that initialization again.

## Import local JavaScript and TypeScript

The host can register ordinary values and functions alongside React components. Suppose your application has these files:

```text
components/index.tsx
content/
  guides/
    guide.mdx
    utils.ts
```

```ts
// content/guides/utils.ts
export function double(value: number) {
  return value * 2;
}
```

```mdx
import { Button } from "@/components";
import { double } from "./utils.ts";

<Button>Show {double(3)} results</Button>
```

Assuming the document is identified by `https://example.com/content/guides/guide.mdx`, register the component alias exactly and give the utility the URL the document resolves:

```tsx
import * as AppComponents from "@/components";
import * as GuideUtils from "@/content/guides/utils";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const baseUrl = new URL("https://example.com/content/guides/guide.mdx");
const modules = {
  "@/components": AppComponents,
  [new URL("./utils.ts", baseUrl).href]: GuideUtils,
};

export function Guide({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ mdxOptions: { baseUrl }, modules }} />;
}
```

The host's bundler resolves `@/content/guides/utils` when it imports the TypeScript module. NMRC uses the URL key to find the supplied namespace. The example URL can identify the document even when the MDX is stored in a database.

## How baseUrl resolves specifiers

`mdxOptions.baseUrl` is the document's location for relative URL resolution. Use a full document URL, as a string or `URL` object. With the example above, `./utils.ts` resolves next to `guide.mdx` and `../utils.ts` resolves one directory up. A leading `/` resolves from the URL root, and `//` inherits the base URL's protocol.

The table uses the same document base, `https://example.com/content/guides/guide.mdx`. Names in the last column refer to namespace imports in the host application.

| Specifier         | Import in MDX                                               | Uses baseUrl? | Registry key                                  | Host registry entry                                               |
| ----------------- | ----------------------------------------------------------- | ------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| Bare package      | `import * as dates from "date-fns"`                         | No            | `date-fns`                                    | `"date-fns": DateFns`                                             |
| Package subpath   | `import { enUS } from "date-fns/locale"`                    | No            | `date-fns/locale`                             | `"date-fns/locale": DateFnsLocale`                                |
| Application alias | `import { Button } from "@/components"`                     | No            | `@/components`                                | `"@/components": AppComponents`                                   |
| Current directory | `import { double } from "./utils.ts"`                       | Yes           | `https://example.com/content/guides/utils.ts` | `[new URL("./utils.ts", baseUrl).href]: GuideUtils`               |
| Parent directory  | `import * as utils from "../utils.ts"`                      | Yes           | `https://example.com/content/utils.ts`        | `[new URL("../utils.ts", baseUrl).href]: SharedUtils`             |
| Root-relative     | `import Logo from "/images/logo.png"`                       | Yes           | `https://example.com/images/logo.png`         | `[new URL("/images/logo.png", baseUrl).href]: LogoModule`         |
| Protocol-relative | `import * as utils from "//example.com/module.js"`          | Yes           | `https://example.com/module.js`               | `[new URL("//example.com/module.js", baseUrl).href]: SharedUtils` |
| Absolute URL      | `import * as utils from "https://example.com/module.js"`    | No            | `https://example.com/module.js`               | `"https://example.com/module.js": SharedUtils`                    |
| Absolute file URL | `import * as utils from "file:///project/content/utils.js"` | No            | `file:///project/content/utils.js`            | `"file:///project/content/utils.js": SharedUtils`                 |

For example, the host could obtain `SharedUtils` with `import * as SharedUtils from "@/content/utils"` and `LogoModule` with `import * as LogoModule from "@/assets/logo.png"`. You only need entries for the imports your documents use. The two `example.com/module.js` imports above address the same key.

NMRC uses `new URL(specifier, baseUrl).href` for `/`, `./`, `../`, and `//`. Bare names, subpaths, aliases, and already absolute URL strings are kept as written. Lookup uses the resolved key only. URL keys identify registry entries and never trigger an HTTP request or filesystem read.

For local content, you can derive the document URL from `import.meta.url` in a nearby application module. For example, in `app/guide.tsx` with the directory structure above:

```ts
const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../content/guides/guide.mdx", moduleUrl);
const utilityKey = new URL("./utils.ts", baseUrl).href;
```

If your document uses only exact-key imports of preloaded namespaces, you can omit `baseUrl`. Provide it for path-based imports and when preparing reachable raw MDX. If your RSC document reads `import.meta.url`, use `baseUrl` to set that value. A static `./utils.ts` import with a missing or unusable base fails compilation with `A valid mdxOptions.baseUrl is required for module specifier "./utils.ts"`. If the base is valid but the resolved key is absent, lookup reports `No preloaded module for "…"`.

## Import images and other media

Register the namespace from your bundler's asset import. In Next.js, for example, the default export of a static image import is metadata that `next/image` can use directly.

```mdx
import Logo from "./assets/logo.png";

<Image src={Logo} alt="Project logo" />
```

```tsx
import Image from "next/image";
import * as LogoModule from "@/assets/logo.png";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const baseUrl = new URL("https://example.com/content/branding.mdx");
const modules = {
  [new URL("./assets/logo.png", baseUrl).href]: LogoModule,
  [new URL("/images/logo.png", baseUrl).href]: LogoModule,
};

export function Branding({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      components={{ Image }}
      options={{ mdxOptions: { baseUrl }, modules }}
    />
  );
}
```

With the second key, the same MDX can use `import Logo from "/images/logo.png"`. Either import returns the original bundler export, including any dimensions or placeholder metadata it provides. NMRC neither loads assets nor converts application-specific export shapes. The application chooses a renderer that accepts the export.

Ordinary public URLs still work with an empty registry. For example, Next.js can serve a separate file placed at `public/images/banner.png`:

```mdx
![Public banner](/images/banner.png)

<img src="/images/banner.png" alt="Public banner" />
```

Optional recma plugins can change how you author media references:

- [recma-mdx-import-media](https://github.com/ipikuka/recma-mdx-import-media) turns supported relative Markdown and JSX media paths such as `![Logo](./assets/logo.png)` into imports. Supply the resulting namespace under its registry key as above. If your bundler returns image metadata, configure a renderer that accepts it. Public root-relative and absolute URLs stay as URLs.
- [recma-mdx-change-imports](https://github.com/ipikuka/recma-mdx-change-imports) can turn eligible relative media import declarations into URL strings, using its `pathname` option. The rewritten values no longer need a registry lookup. Plugin order matters when using both. Put the rewrite first if you want imports generated by the media plugin to stay as registry-backed assets.

## Dynamic imports

Static imports resolve synchronously from the registry during execution. `import()` looks up a namespace when called and returns a Promise. It supports a literal or an expression that produces a specifier. The same key rules apply. An unregistered key rejects the Promise. For a specifier evaluated at runtime, a missing required base also rejects the Promise.

For example, in RSC you can await a package import at the top level of the document:

```mdx
export const format = (await import("date-fns")).format;

Today is {format(new Date(), "PPP")}.
```

```tsx
import * as DateFns from "date-fns";
import { evaluate } from "next-mdx-remote-client/experimental/rsc";

export async function DynamicDates({ source }: { source: string }) {
  const result = await evaluate({ source, options: { modules: { "date-fns": DateFns } } });
  if (result.error) throw result.error;
  return result.content;
}
```

RSC supports authored top-level `await` on its normal async path. CSR execution is synchronous, including lazy hydration once it starts. In CSR, put dynamic imports and their awaits inside an async function or event handler. When using `disableImports: true`, RSC also uses synchronous execution. This option strips static imports and is no substitute for trusted content.

A raw MDX source reached only by `import()` is never automatically prepared. Preload its namespace for dynamic-only use. A dynamic import can also use a raw MDX module already prepared through a reachable static import in the same evaluation.

## Import another MDX document

Create a reusable document:

```mdx
{/* content/partials/Partial.mdx */}

# Reusable content
```

Then import and render it in the main document, identified here as `content/main.mdx`:

```mdx
import Partial from "./partials/Partial.mdx";

# Main document

<Partial />
```

The consuming application can provide either an already compiled namespace or the original MDX source.

### Register a precompiled MDX module

In a Next.js App Router application configured with `@next/mdx` and `mdx-components.tsx`, import the local document as a namespace. Place reusable MDX outside your routes, for example in `content/partials/`. You can use the default page extensions. NMRC still compiles the main source. Follow the [Next.js MDX setup](https://nextjs.org/docs/app/guides/mdx) for the framework dependency and provider file.

```tsx
// app/article.tsx
import * as PartialModule from "../content/partials/Partial.mdx";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../content/main.mdx", moduleUrl);
const partialKey = new URL("./partials/Partial.mdx", baseUrl).href;

export function Article({ source }: { source: string }) {
  return (
    <MDXRemote
      source={source}
      options={{ mdxOptions: { baseUrl }, modules: { [partialKey]: PartialModule } }}
    />
  );
}
```

An MDX namespace exposes the document component as `default`, plus any explicit named exports. You can use the component as an ordinary React component, pass props to it, or import a layout component and use it to wrap content. Pass a `components` map explicitly when a child needs the caller's overrides, for example `<Partial components={props.components} />` inside MDX. Precompiled documents can also use the provider configured by their host compiler. Frontmatter is separate from named exports.

### Prepare raw MDX on the server

With experimental RSC, register the resolved document URL with its source text as a string. No MDX loader is needed for this approach:

```tsx
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const baseUrl = new URL("https://example.com/content/main.mdx");
const partialUrl = new URL("./partials/Partial.mdx", baseUrl);
const source = `
import Partial from "./partials/Partial.mdx";

# Main document

<Partial />
`;

export function Article() {
  return (
    <MDXRemote
      source={source}
      options={{
        mdxOptions: { baseUrl },
        modules: { [partialUrl.href]: "# Reusable content" },
      }}
    />
  );
}
```

Your application can obtain either source from local files, a CMS, or a database. Assign the main document a valid `baseUrl` and register each raw dependency under its canonical absolute URL, for example `partialUrl.href`. The URL can be a logical identifier even when you obtain the text through a separate CMS API.

To share a nested document, have `Partial.mdx` and `Disclaimer.mdx` both use `import Note from "../shared/Note.mdx"` and render `<Note />`. Add the following keys to the same registry, using the source text of each file:

```ts
const modules = {
  [new URL("./partials/Partial.mdx", baseUrl).href]: partialSource,
  [new URL("./partials/Disclaimer.mdx", baseUrl).href]: disclaimerSource,
  [new URL("./shared/Note.mdx", baseUrl).href]: noteSource,
};
```

If the main document imports both partials, they share one prepared `Note.mdx` module. If it imports just `Partial.mdx`, NMRC prepares it and `Note.mdx` and leaves `Disclaimer.mdx` untouched. Each reachable dependency compiles and executes once per evaluation. A cycle fails with a diagnostic showing the URL chain.

NMRC applies the same `mdxOptions` to the root and automatically prepared children, giving each child its own registry URL as its `baseUrl`. A child can use relative imports for other MDX documents, utilities, and media. The same registry can contain namespace entries for packages and bundler assets alongside raw sources. Root `scope` values do not become child scope. Pass values and component mappings to imported components as props where needed. With `parseFrontmatter` enabled, frontmatter is parsed separately. Declare an explicit export for any value you want another MDX document to import.

### Discover reusable source files

Start by discovering just the MDX documents people reuse, such as introductions, conclusions, and disclaimers under `content/partials/` or `content/shared/`. Pass the page's main source directly to `MDXRemote`. Your application chooses the discovery mechanism, directories, and scope.

For example, in a Next.js Turbopack application, add a text rule for raw MDX imports in the partials directory:

```js
// next.config.mjs
export default {
  turbopack: {
    rules: {
      "*.mdx": {
        condition: { path: /(?:^|[\\/])content[\\/]partials[\\/]/, query: "?raw" },
        type: "text",
      },
    },
  },
};
```

Then discover those sources on the server:

```tsx
// app/article.tsx
import * as DateFns from "date-fns";
import { MDXRemote } from "next-mdx-remote-client/experimental/rsc";

const moduleReference = import.meta.url;
const moduleUrl = new URL(moduleReference);
const baseUrl = new URL("../content/main.mdx", moduleUrl);
const partials = import.meta.glob<string>("../content/partials/**/*.mdx", {
  eager: true,
  import: "default",
  query: "?raw",
});

const modules = {
  "date-fns": DateFns,
  ...Object.fromEntries(
    Object.entries(partials).map(([path, source]) => [new URL(path, moduleUrl).href, source]),
  ),
};

export function Article({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ mdxOptions: { baseUrl }, modules }} />;
}
```

Resolve glob keys against the URL of the module that calls the glob. Use the main document URL as its `baseUrl`. Directory paths remain part of the canonical keys, so `partials/en/Intro.mdx` and `partials/fr/Intro.mdx` can coexist. Adding a matching file requires no registry edits. Rebuild to include newly added files in production.

The eager glob includes all matching source text in the server bundle. NMRC still compiles just the reachable static sources for each evaluation. This discovery example uses the [Turbopack glob and raw import support](https://nextjs.org/docs/app/guides/migrating/from-vite#step-7-migrate-the-environment-variables).

## Serialize on the server, render in the browser

Experimental CSR supports importing preloaded namespaces. Serialize on the server, providing `mdxOptions.baseUrl` there if your source uses path-based imports:

```tsx
// app/article.tsx
import { serialize } from "next-mdx-remote-client/experimental/serialize";
import { ClientArticle } from "./client-article";

export async function Article({ source }: { source: string }) {
  const result = await serialize({ source });
  if ("error" in result) throw new Error(result.error.message);
  const { compiledSource, frontmatter, scope } = result;
  return <ClientArticle {...{ compiledSource, frontmatter, scope }} />;
}
```

Supply the registry where the generated content executes, for example in the client module for an MDX document that imports `date-fns`:

```tsx
// app/client-article.tsx
"use client";

import * as DateFns from "date-fns";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/experimental/csr";

const modules = { "date-fns": DateFns };

type ArticleProps = Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">;

export function ClientArticle(props: ArticleProps) {
  return <MDXClient {...props} modules={modules} />;
}
```

Use the same namespace-only `modules` input with `MDXClientLazy`, `hydrate`, or `hydrateLazy`. Keep registry construction in the execution environment. Pass the serialized payload across the server/client boundary and load the namespaces on the client side. For reusable MDX in CSR, register a precompiled namespace available to the browser. Raw MDX preparation is RSC-only, and lazy hydration still requires the same preloaded registry.

## Benchmark summary

The final beta was benchmarked locally with React 19.3.1 and Node.js 24.22.3. The table compares experimental and stable entry points of the same beta on five Markdown fixtures without imports. It reports the median of paired timing ratios across two runs (20 samples per case per run), expressed as additional time and rounded to the nearest percent.

| Fixture | Compile | Serialize |
| ------- | ------: | --------: |
| XS      |    +29% |      +27% |
| S       |     +8% |      +26% |
| M       |    +11% |      +22% |
| L       |    +21% |      +18% |
| XL      |     +9% |       +7% |

For the React 19 Vite production fixture, experimental `MDXClient` with a registry added 476 bytes of gzip-compressed JavaScript compared with the stable beta fixture. Both bundle runs produced the same size. These measurements describe the tested workloads. Times depend on the document, plugins, and runtime. React 18 was verified for behavior separately.
