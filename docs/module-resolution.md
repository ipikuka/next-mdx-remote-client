# Import packages, components and images in MDX

With **`next-mdx-remote-client` v3.1.0** or later, your MDX can have its own `import` statements:

```mdx
import { format } from "date-fns";

Today is {format(new Date(), "yyyy-MM-dd")}.
```

This is called the **Module Resolution Feature (MRF)**. This guide starts with one package and adds one thing at a time:

1. [Import a package](#1-import-a-package)
2. [Import your own component](#2-import-your-own-component)
3. [Import with a relative path](#3-import-with-a-relative-path)
4. [Import an image](#4-import-an-image)
5. [Add many files at once](#5-add-many-files-at-once)
6. [Put it all together](#6-put-it-all-together)

To import **other MDX documents**, such as `import Note from "./note.mdx"`, see the [source composition guide](source-composition.md). You can use both together.

> [!IMPORTANT]
> Only render MDX you trust. MDX runs as JavaScript in your application. See [Security](../README.md#security).

## The idea

Your application is built by a bundler, such as Turbopack or Webpack. The bundler finds every `import` in your code and prepares those files.

Remote MDX is different. It is only a string, and it may come from a file, a CMS or a database. **The bundler never sees the `import` statements in that string**, so it prepares nothing for them.

The solution: you import the module in your own code, then hand it over in `modules`.

```tsx
import * as DateFns from "date-fns"; // 1. the bundler sees this import

const modules = { "date-fns": DateFns }; // 2. you hand it over to MDX
```

When the MDX says `import { format } from "date-fns"`, the package looks for `"date-fns"` in `modules` and takes `format` from it. That is the whole idea.

The object you pass as `modules` is called the **registry**.

## 1. Import a package

```bash
npm install next-mdx-remote-client date-fns
```

The MDX:

```mdx
import { format } from "date-fns";

Today is {format(new Date(), "yyyy-MM-dd")}.
```

### In the `app` router

Pass `modules` in the options:

```tsx
import * as DateFns from "date-fns";
import { MDXRemote } from "next-mdx-remote-client/rsc";

const modules = { "date-fns": DateFns };

export function Article({ source }: { source: string }) {
  return <MDXRemote source={source} options={{ modules }} />;
}
```

`evaluate` takes the same option.

### In the `pages` router

Here the work has two parts. `serialize` compiles the MDX on the server, and `MDXClient` runs it later. A function such as `format` cannot travel from the server to the browser as JSON, so you give `modules` to `MDXClient`, not to `serialize`.

You only tell `serialize` that `modules` will come later, with `enableModuleResolution: true`:

```tsx
import * as DateFns from "date-fns";
import { MDXClient } from "next-mdx-remote-client/csr";
import { serialize, type SerializeResult } from "next-mdx-remote-client/serialize";

const modules = { "date-fns": DateFns };

export async function getStaticProps() {
  const mdxSource = await serialize({
    source,
    options: { enableModuleResolution: true }, // "modules will come later"
  });

  return { props: { mdxSource } };
}

export default function Page({ mdxSource }: { mdxSource: SerializeResult }) {
  if ("error" in mdxSource) return <p>{mdxSource.error.message}</p>;

  return <MDXClient {...mdxSource} modules={modules} />;
}
```

> [!TIP]
> Define `modules` outside the component, as above. If you create it inside, it is a new object on every render. `MDXClient` then runs the MDX again, and the components in it lose their state.

### Which option goes where?

| Router | Where | For packages and components | For [MDX documents](source-composition.md) |
| --- | --- | --- | --- |
| `app` | `evaluate`, `MDXRemote` | `options.modules` | `options.sources` |
| `pages`, step 1 | `serialize` | `options.enableModuleResolution: true` | `options.sources` |
| `pages`, step 2 | `MDXClient`, `hydrate` | `modules` | Nothing |

`sources` is plain text, so `serialize` can take it directly.

`MDXClientLazy` and `hydrateLazy` take `modules` too. `MDXClientAsync` and `hydrateAsync` do not.

The steps below show only `modules`. It is the same object in both routers.

### Register only the exports you need

`* as DateFns` means "everything that `date-fns` exports". If your MDX uses only `format`, you can hand over only `format`:

```ts
import { format } from "date-fns";

const modules = { "date-fns": { format } };
```

Keep the braces around `format`. The package looks for the name `format` in what you register, and the function alone does not have it:

```ts
const modules = { "date-fns": format }; // error
const modules = { "date-fns": { format } }; // correct
```

The MDX does not change. The bundler can now leave the unused functions out, which matters most in the `pages` router, where the modules are sent to the browser.

If the MDX then imports something you left out, you get a clear error:

```text
[module resolution in mdx] "addDays" is not registered for module "date-fns"
```

### All kinds of imports work

| The MDX says | It gets |
| --- | --- |
| `import { format } from "date-fns"` | the `format` export |
| `import { format as f } from "date-fns"` | the same export, named `f` in the MDX |
| `import * as dates from "date-fns"` | everything you registered, as `dates.format(...)` |
| `import Slugger from "github-slugger"` | the `default` export |
| `import { enUS } from "date-fns/locale"` | `enUS`, but register `"date-fns/locale"` too: it is a separate key |

**The key must be exactly the text after `from`.** `"date-fns"` does not cover `"date-fns/locale"`.

### Why `import * as` in your code?

The MDX can say `import dayjs from "dayjs"`. In your code, the same import is not enough for `modules`:

```ts
import dayjs from "dayjs";

const modules = { dayjs }; // error
```

The two kinds of imports give you different things:

| In your code | You get |
| --- | --- |
| `import * as Dayjs from "dayjs"` | the whole module, `{ default: dayjs }` |
| `import dayjs from "dayjs"` | only the function, taken out of `default` |

The import in the MDX looks for `default` in what you registered. The function alone does not have it. So register the whole module:

```ts
import * as Dayjs from "dayjs";

const modules = { dayjs: Dayjs };
```

Or name the export yourself:

```ts
import dayjs from "dayjs";

const modules = { dayjs: { default: dayjs } };
```

The first way is safer: it also works if the MDX later imports something else from the same module. The same applies to images: write `import * as LogoModule from "./logo.png"`, not `import logo from "./logo.png"`.

## 2. Import your own component

It works the same way. The MDX:

```mdx
import { Button } from "@/components/Button";

<Button>Save</Button>
```

Your code:

```tsx
import * as ButtonModule from "@/components/Button";

const modules = { "@/components/Button": ButtonModule };
```

The key is again the text after `from`. The package does not know what `@/` means and does not need to: it only compares the text.

### Do I need this, or `components`?

Often `components` is enough:

- **`components`**: you decide which components exist. The MDX uses `<Button />` without an import.
- **`scope`**: you give values. The MDX uses `{author}` without an import.
- **`modules`**: the MDX decides what it needs and imports it itself.

You can use all three together.

## 3. Import with a relative path

Now the MDX says:

```mdx
import { double } from "./utils.js";
```

`./` means "next to this document". But the MDX is only a string, so the package does not know where the document is. **You tell it with `baseUrl`:**

```tsx
import * as Utils from "../content/articles/utils.js";

const options = {
  mdxOptions: {
    baseUrl: "https://example.com/content/articles/article-1.mdx",
  },
  modules: {
    "https://example.com/content/articles/utils.js": Utils,
  },
};
```

It works like a link on a web page:

| | |
| --- | --- |
| The document is at | `https://example.com/content/articles/article-1.mdx` |
| It imports | `./utils.js` |
| So the key is | `https://example.com/content/articles/utils.js` |

**The address does not have to be real.** Nothing is downloaded from it. It is only a name, so `https://example.com/` is fine. What matters is that `baseUrl` and the keys follow the same folder structure.

In the `pages` router, pass `baseUrl` to `serialize`.

### Let JavaScript write the key

You do not need to work out long keys by hand. `new URL(path, base)` does it:

```ts
const baseUrl = "https://example.com/content/articles/article-1.mdx";

new URL("./utils.js", baseUrl).href;
// "https://example.com/content/articles/utils.js"

new URL("../assets/logo.png", baseUrl).href;
// "https://example.com/content/assets/logo.png"
```

### Which imports need `baseUrl`?

| The MDX imports | Needs `baseUrl`? | Key |
| --- | --- | --- |
| `date-fns` | No | `date-fns` |
| `@/components/Button` | No | `@/components/Button` |
| `./utils.js` | Yes | `https://example.com/content/articles/utils.js` |
| `../assets/logo.png` | Yes | `https://example.com/content/assets/logo.png` |
| `/images/logo.png` | Yes | `https://example.com/images/logo.png` |
| `https://example.com/a.js` | No | `https://example.com/a.js` |

In short: **if it starts with `.` or `..` or `/`, it needs `baseUrl`.** Otherwise the key is the text itself.

> [!TIP]
> Not sure what the key is? In the `app` router, set [`disableNativeImports: true`](#imports-you-did-not-register). The error then prints the key it looked for: `Module "https://example.com/content/articles/utils.js" is not registered`. In the `pages` router you get this error without any option.

## 4. Import an image

The MDX:

```mdx
import Logo from "../assets/logo.png";

<Image src={Logo} alt="Logo" />
```

Your code:

```tsx
import Image from "next/image";
import * as LogoModule from "../content/assets/logo.png";

const modules = { "https://example.com/content/assets/logo.png": LogoModule };

<MDXRemote
  source={source}
  components={{ Image }}
  options={{
    modules,
    mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
  }}
/>;
```

Next.js turns an imported image into an object with its address and size, which is what `next/image` needs.

If the image is in the `public` folder, you need no import at all:

```mdx
![Logo](/images/logo.png)
```

> [!TIP]
> [`recma-mdx-import-media`](https://github.com/ipikuka/recma-mdx-import-media) turns `![Logo](../assets/logo.png)` into an import for you, so authors can write plain Markdown.

## 5. Add many files at once

Adding every image by hand is tedious. `import.meta.glob` finds all files that match a pattern. It is a feature of Turbopack; for Webpack, see the [Webpack guide](module-resolution-webpack.md).

In `app/articles/[slug]/page.tsx`:

```ts
const images = import.meta.glob("../../../content/assets/*.png", { eager: true });
```

The result is an object with the path of each file and its module:

```ts
{
  "../../../content/assets/logo.png": LogoModule,
  "../../../content/assets/banner.png": BannerModule,
}
```

These paths start from `page.tsx`, but `modules` needs the keys from step 3. Convert them with `new URL`, using the place of `page.tsx` in the same folder structure:

```ts
const pageUrl = "https://example.com/app/articles/[slug]/page.tsx";

const imageModules = Object.fromEntries(
  Object.entries(images).map(([path, module]) => [new URL(path, pageUrl).href, module]),
);
// { "https://example.com/content/assets/logo.png": LogoModule, ... }
```

Every matching file becomes part of your build, so choose a folder that contains only files for MDX.

## 6. Put it all together

A project with several articles that use a package, a component and images:

```text
my-project/
├── app/articles/[slug]/page.tsx
├── components/Button.tsx
└── content/
    ├── articles/
    │   ├── article-1.mdx
    │   └── article-2.mdx
    └── assets/
        ├── logo.png
        └── banner.png
```

`content/articles/article-1.mdx`:

```mdx
import { format } from "date-fns";
import { Button } from "@/components/Button";
import Logo from "../assets/logo.png";

# My first article

<Image src={Logo} alt="Logo" />

Published {format(new Date(2026, 0, 15), "yyyy-MM-dd")}.

<Button>Save</Button>
```

`components/Button.tsx`:

```tsx
import type { ReactNode } from "react";

export function Button({ children }: { children: ReactNode }) {
  return <button type="button">{children}</button>;
}
```

`app/articles/[slug]/page.tsx`:

```tsx
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as DateFns from "date-fns";
import Image, { type StaticImageData } from "next/image";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote-client/rsc";

import * as ButtonModule from "@/components/Button";

const site = "https://example.com/";
const pageUrl = `${site}app/articles/[slug]/page.tsx`;

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../../content/assets/*.png",
  { eager: true },
);

// one registry for all articles
const modules = {
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
  ...Object.fromEntries(
    Object.entries(images).map(([path, module]) => [new URL(path, pageUrl).href, module]),
  ),
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  // allow only simple names, so nobody can read another folder with "../"
  if (!/^[a-z0-9-]+$/.test(slug)) notFound();

  const path = `content/articles/${slug}.mdx`;
  const source = await readFile(join(process.cwd(), path), "utf8").catch(() => null);
  if (source === null) notFound();

  return (
    <MDXRemote
      source={source}
      components={{ Image }}
      options={{
        modules,
        disableNativeImports: true, // an import that is not in "modules" is an error
        mdxOptions: { baseUrl: `${site}${path}` },
      }}
    />
  );
}
```

The registry is the same for every article. Only `source` and `baseUrl` change.

Run `npm run dev` and open `/articles/article-1`.

### Why `disableNativeImports: true`?

Suppose that you forget to add `date-fns` to `modules`, but `article-1.mdx` imports it.

Without this option, the server does not find `date-fns` in `modules`, so Node.js tries to load it from `node_modules`. This is called a **native import**:

- **On your computer**, `date-fns` is in `node_modules`. The page works, and you do not notice the mistake.
- **On the production server**, `date-fns` may be missing. For example, Next.js with `output: "standalone"` copies only the packages that it finds in your code, and it does not see the imports in an MDX file. The page then fails.

With `disableNativeImports: true`, Node.js does not try to load it. You get the same error everywhere, so you see the mistake while you develop:

| `date-fns` is not in `modules` | On your computer | On a server without `date-fns` |
| --- | --- | --- |
| Without the option | The page works | `Cannot find package 'date-fns'` |
| `disableNativeImports: true` | `Module "date-fns" is not registered` | `Module "date-fns" is not registered` |

To correct it, add the package to `modules`: `"date-fns": DateFns`.

Leave the option out if you use native imports on purpose. Then read [native imports in production](#native-imports-in-production) before you deploy.

In the `pages` router you do not need this option. An import that is not in `modules` is always an error there.

### The same page in the `pages` router

`pages/articles/[slug].tsx`:

```tsx
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as DateFns from "date-fns";
import type { GetStaticPaths, GetStaticProps } from "next";
import Image, { type StaticImageData } from "next/image";
import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import { serialize } from "next-mdx-remote-client/serialize";

import * as ButtonModule from "@/components/Button";

type Props = Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">;

const site = "https://example.com/";
const pageUrl = `${site}pages/articles/[slug].tsx`;

const images = import.meta.glob<{ default: StaticImageData }>(
  "../../content/assets/*.png",
  { eager: true },
);

const components = { Image };
const modules = {
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
  ...Object.fromEntries(
    Object.entries(images).map(([path, module]) => [new URL(path, pageUrl).href, module]),
  ),
};

export const getStaticPaths: GetStaticPaths = async () => {
  const files = await readdir(join(process.cwd(), "content/articles"));

  return {
    paths: files.map((file) => ({ params: { slug: file.replace(/\.mdx$/, "") } })),
    fallback: false,
  };
};

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const path = `content/articles/${params?.slug}.mdx`;

  const result = await serialize({
    source: await readFile(join(process.cwd(), path), "utf8"),
    options: { enableModuleResolution: true, mdxOptions: { baseUrl: `${site}${path}` } },
  });

  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return { props: { compiledSource, frontmatter, scope } };
};

export default function Page(props: Props) {
  return <MDXClient {...props} modules={modules} components={components} />;
}
```

`MDXClientLazy`, `hydrate` and `hydrateLazy` take `modules` in the same way.

### In a Client Component of the `app` router

If the MDX must run in the browser, use `serialize` and `MDXClient` here too. The page compiles the MDX, and a Client Component supplies `modules`:

```tsx
// article.tsx (Server Component)
import { serialize } from "next-mdx-remote-client/serialize";
import { ClientArticle } from "./client-article";

export async function Article({ source }: { source: string }) {
  const result = await serialize({ source, options: { enableModuleResolution: true } });

  if ("error" in result) throw new Error(result.error.message);

  const { compiledSource, frontmatter, scope } = result;
  return (
    <ClientArticle compiledSource={compiledSource} frontmatter={frontmatter} scope={scope} />
  );
}
```

```tsx
// client-article.tsx (Client Component)
"use client";

import { MDXClient, type MDXClientProps } from "next-mdx-remote-client/csr";
import * as ButtonModule from "@/components/Button";

const modules = { "@/components/Button": ButtonModule };

export function ClientArticle(
  props: Pick<MDXClientProps, "compiledSource" | "frontmatter" | "scope">,
) {
  return <MDXClient {...props} modules={modules} />;
}
```

## Imports you did not register

What happens if the MDX imports something that is not in `modules`?

- **In the `pages` router**, it is an error. The browser has nowhere else to look.
- **In the `app` router**, the server tries to load it by itself, with a normal JavaScript `import()`. This is called a **native import**.

A native import works only for what Node.js can load:

| The MDX imports | Without registering it, in the `app` router |
| --- | --- |
| `date-fns`, an installed package | Works |
| An installed package with React components | Works, but hooks need a plugin, see [below](#components-and-hooks) |
| `node:path`, a part of Node.js | Works |
| `./utils.mjs`, a JavaScript file | Works if `baseUrl` is the real address of the document, see [below](#native-imports-of-your-own-files) |
| `./Button.tsx`, `@/components/Button`, `../assets/logo.png` | Fails: Node.js cannot load these. Register them. |

A misspelled name in a native import is an error, as in a normal JavaScript file. If `utils.mjs` exports only `greet`, then `import { gret } from "./utils.mjs"` gives:

```
[module resolution in mdx] Module "file:///app/content/utils.mjs" has no export named "gret"
```

This check needs `modules` or `sources`. Without them, standard MDX runs, and the name is `undefined`.

If you prefer an error over a native import, turn it off:

```ts
const options = { modules, disableNativeImports: true };
```

We recommend this for production, because a native import can work on your computer and fail after deployment. The next section explains why.

`disableNativeImports` needs `modules` or `sources`. Without them, setting it is an error: standard MDX would still load the imports natively.

### See which imports are native

A native import gives no sign that it is native. To see it without an error, set `debugNativeImports: true`. In this example, `"date-fns"` is registered, but `"date-fns/locale"` is a separate key and is forgotten:

```tsx
import { evaluate } from "next-mdx-remote-client/rsc";
import * as dateFns from "date-fns";

const source = `
import { format } from "date-fns"
import { de } from "date-fns/locale"

Published in {format(new Date(2026, 0, 15), "MMMM", { locale: de })}.
`;

export default async function Page() {
  const { content, error } = await evaluate({
    source,
    options: {
      modules: { "date-fns": dateFns },
      debugNativeImports: true,
    },
  });

  if (error) return <p>{error.message}</p>;

  return content;
}
```

The page works and shows "Published in Januar." The console of the server prints the import that you forgot:

```
[next-mdx-remote-client] native import: "date-fns/locale" is not in "modules" or "sources", so Node.js loads it
```

To fix it, register that key too:

```ts
import * as dateFns from "date-fns";
import * as locales from "date-fns/locale";

const modules = { "date-fns": dateFns, "date-fns/locale": locales };
```

Nothing is printed now, and the import also works after deployment.

#### Without `modules` and `sources`

`debugNativeImports` also works if you supply neither `modules` nor `sources`. It then does one more thing: it checks that each imported name exists.

In this case, `mdxOptions.baseUrl` is required, as for every `import` in standard MDX:

```ts
const options = {
  mdxOptions: { baseUrl },
  debugNativeImports: true,
};
```

If you forget `baseUrl`, the import does not run. `evaluate` returns an error that begins with "Unexpected missing `options.baseUrl`", and nothing is printed.

For example, `format` is misspelled here:

```mdx
import { formt } from "date-fns"

Published in {formt(new Date(2026, 0, 15), "yyyy")}.
```

Without `debugNativeImports`, `evaluate` returns no `error`. The page fails later, while it renders:

```
formt is not a function
```

With `debugNativeImports: true`, `evaluate` returns an `error` that names the problem:

```
[module resolution in mdx] Module "date-fns" has no export named "formt"
```

So a page can show an `error` only while `debugNativeImports` is on. Correct the import; do not just turn the option off.

If you supply `modules` or `sources`, the names are always checked, and `debugNativeImports` only prints.

### Components and hooks

**Register every component that uses a hook.** A native import cannot run it, and the page fails with an error like this:

```
TypeError: Cannot read properties of null (reading 'useId')
```

The reason is that the page then has two copies of React:

- Next.js renders the page with its own copy of React.
- Node.js loads your component, and the component imports `react` from `node_modules`.

A hook works only in the copy that renders the page. A component without hooks renders correctly, so the error can look random.

The error happens while the page renders, after `evaluate` has finished. So `evaluate` returns no `error`, `MDXRemote` does not use `onError`, and you see the error in `error.tsx`.

**The solution is to register the component.** Your application then bundles it, with the same React as the page:

```tsx
import * as BadgeModule from "@/components/badge";

const modules = { "@/components/badge": BadgeModule };
```

This is the same for your own components and for npm packages.

To find a component that you forgot to register, set `disableNativeImports: true`. `evaluate` then returns an error with its name: `Module "@/components/badge" is not registered`.

If you use native imports on purpose, set `debugNativeImports: true` instead. The page continues to work, and the console of the server shows every module that Node.js loads:

```
[next-mdx-remote-client] native import: "fancy-badge" is not in "modules" or "sources", so Node.js loads it
```

If you cannot register the component, for example a `.mjs` file that is stored with your content, use the plugin [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react). It gives the component the React of the page. You write the component as usual:

```js
// content/badge.mjs
import { createElement, useId } from "react";

export default function Badge({ children }) {
  return createElement("strong", { id: useId() }, children);
}
```

```mdx
import Badge from "./badge.mjs"

<Badge>new</Badge>
```

```ts
import recmaMdxShareReact from "recma-mdx-share-react";

const options = {
  mdxOptions: { baseUrl, recmaPlugins: [recmaMdxShareReact] },
};
```

`baseUrl` must be the real address of the document, see [native imports of your own files](#native-imports-of-your-own-files).

- The plugin also works for npm packages, such as `react-icons`.
- Use the plugin in every document that imports the same module. Node.js loads a module only once, so the document that imports it first decides which React it gets. If that document does not use the plugin, hooks in the module also fail in the others.
- `useState` and `useEffect` still do not work, because the page is a Server Component. Add `"use client"` to such a component and register it.
- The plugin changes how Node.js loads the modules that MDX imports. If you do not want this, [`recma-mdx-import-react`](https://www.npmjs.com/package/recma-mdx-import-react) passes React to the component as a prop instead, and the component must read it from there.

### An empty registry

`modules: {}` counts as a registry, but `modules: undefined` does not. You will not write `{}` yourself, but your code may produce it:

```tsx
// returns {} for an article that needs no modules
const modules = await getModules(article);

<MDXRemote
  source={article.source}
  options={{ modules, disableNativeImports: true }}
/>;
```

Suppose someone adds `import { format } from "date-fns"` to an article and forgets to register it. You get the same "not registered" error for every article, whether its registry has other entries or none.

## Native imports in production

**The easiest way to avoid problems in production is to register everything your MDX imports.** You can then skip this section.

Next.js with `output: "standalone"` copies only the packages it finds in your code. It does not see the imports inside an MDX string. So an MDX document that imports `date-fns` natively works on your computer, where `node_modules` is complete, and can fail on the server, where `date-fns` was not copied.

If you still want native imports there, tell Next.js to copy the package:

```js
// next.config.mjs
export default {
  output: "standalone",
  outputFileTracingIncludes: {
    // the pages under /articles, and what they need
    "/articles/*": ["./node_modules/date-fns/**/*", "./content/**/*"],
  },
};
```

Write `"/articles/*"`, not `"/articles/[slug]"`. The key is a pattern, and square brackets have a special meaning in it. With Turbopack, `"/articles/[slug]"` copies nothing and shows no error.

If the package needs other packages, add those too. Test the result in a folder that does not contain your project, because otherwise the server may find the missing package in your own `node_modules`. See the [Next.js documentation](https://nextjs.org/docs/app/api-reference/config/next-config-js/output#caveats).

### Native imports of your own files

To load a file such as `./utils.mjs` natively, `baseUrl` must be the real address of the document on the server, not a made-up one. Build it while the server runs:

```ts
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const baseUrl = pathToFileURL(join(process.cwd(), "content/articles/article-1.mdx"));
```

Do not use `import.meta.url` for this. With Webpack, it can contain the address of the computer that built the application.

If you change such a file while `next dev` runs, restart the server to see the change. Node.js keeps the module that it has loaded, and a page reload does not load it again. This does not apply to modules that you register, because the bundler reloads those.

## Reusable MDX documents

To use one MDX document inside another, the simplest way is [source composition](source-composition.md): you supply the documents as strings in `sources`, and the package compiles them for you.

Choose one of the following only if you have a reason to compile the documents yourself. Both put a **compiled** document in `modules`. The examples use an article that imports `Intro.mdx`, which imports `Note.mdx`:

```mdx
import Intro from "../partials/Intro.mdx";

# My first article

<Intro />
```

### Compile them with `@next/mdx`

Useful if your project already uses `@next/mdx`. Next.js compiles the documents, like the rest of your code.

```bash
npm install @next/mdx @mdx-js/loader @mdx-js/react
npm install -D @types/mdx
```

```js
// next.config.mjs
import createMDX from "@next/mdx";

export default createMDX({})({
  // your Next.js options
});
```

`@next/mdx` requires a file named `mdx-components.tsx` in the root of the project:

```tsx
// mdx-components.tsx
import type { MDXComponents } from "mdx/types";

const components: MDXComponents = {};

export function useMDXComponents(): MDXComponents {
  return components;
}
```

You can now import the document like any other module:

```tsx
import * as IntroModule from "../../../content/partials/Intro.mdx";

const modules = { "https://example.com/content/partials/Intro.mdx": IntroModule };
```

You do not register `Note.mdx`: the bundler already found it while compiling `Intro.mdx`.

> [!IMPORTANT]
> Next.js compiles `Intro.mdx`, and `next-mdx-remote-client` compiles the article. Your options in `MDXRemote` therefore apply **only to the article**:
>
> - **Plugins:** add them to `createMDX` as well. With Turbopack, write their names as strings, such as `remarkPlugins: ["remark-gfm"]`.
> - **`components`:** return them from `mdx-components.tsx` as well.
> - **`scope`:** pass the values as props, such as `<Intro author={author} />`, and read them with `{props.author}`.

### Compile them with `evaluate`

You can also compile each document with `evaluate` and register the `mod` it returns. Start with the document that imports nothing:

```tsx
import { evaluate, MDXRemote, type ModuleNamespace } from "next-mdx-remote-client/rsc";

const partials = "https://example.com/content/partials/";

export async function Article({ source, noteSource, introSource }: Record<string, string>) {
  const modules: Record<string, ModuleNamespace> = {};

  // Note.mdx first, because Intro.mdx imports it
  for (const [name, partial] of [
    ["Note.mdx", noteSource],
    ["Intro.mdx", introSource],
  ]) {
    const baseUrl = partials + name;
    const { mod, error } = await evaluate({
      source: partial,
      options: { modules, mdxOptions: { baseUrl } },
    });

    if (error) throw error;
    modules[baseUrl] = mod;
  }

  return (
    <MDXRemote
      source={source}
      options={{
        modules,
        mdxOptions: { baseUrl: "https://example.com/content/articles/article-1.mdx" },
      }}
    />
  );
}
```

Give each `evaluate` call its own plugins, `components` and `scope`.

#### Register an evaluated document

Register `mod` itself. A copy such as `{ ...mod }` loses the component, because `mod.default` is not included when you copy the object:

```ts
modules[baseUrl] = mod; // correct
modules[baseUrl] = { ...mod, label: "Note" }; // error: "default" is not registered
modules[baseUrl] = { ...mod, default: mod.default, label: "Note" }; // correct
```

## Dynamic imports

`import()` inside MDX also uses `modules`:

```mdx
export const dates = await import("date-fns");

Today is {dates.format(new Date(), "yyyy-MM-dd")}.
```

`await` at the top of a document, as here, works only in the `app` router. In the `pages` router, use `import()` inside an async function, such as a click handler.

## Limitations

- Compile and run the MDX with the same version of `next-mdx-remote-client`. If you store the result of `serialize`, create it again after an upgrade.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `Module "…" is not registered` | Add the key in the message to `modules`, exactly as printed. |
| `Module "…" has no export named "…"`, or `has no default export` | Node.js loaded the module, but it does not export this name. Check the spelling in the import. |
| `"…" is not registered for module "…"` | You registered the module, but not this export. Add it. For `import X from "…"`, the export is named `default`. |
| `Expected a preloaded namespace for "…"` | The value in `modules` must be a module (`import * as X`) or an object of exports (`{ format }`), not a string or a function. |
| `A valid mdxOptions.baseUrl is required` | The MDX has a relative import. Set `baseUrl`; in the `pages` router, in `serialize`. |
| `The "disableNativeImports" option requires the "modules" or "sources" option.` | Supply `modules` or `sources`, or remove the option. |
| `Cannot read properties of null (reading 'useId')`, or another hook | The component is not registered, so it uses a different copy of React. Register it, or use `recma-mdx-share-react`. See [components and hooks](#components-and-hooks). |
| A relative import looks in the wrong folder | `baseUrl` must be the address of the **MDX document**, not of the page that renders it. |
| It works locally, but a package is missing in production | See [native imports in production](#native-imports-in-production). |
| Components in the MDX lose their state in the `pages` router | Define `modules` outside the component. |

## Performance

If you do not use this feature, the server does not load its code. In the browser, the package is less than 1 KB larger (gzip) than v3.0.0.

If you use it, compiling a document of about 10 KB took 20–23% longer in our tests during the development of v3.1.0. Your numbers depend on your documents and plugins.
