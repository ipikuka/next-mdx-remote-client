# Add many files at once with Webpack

The [module resolution guide](module-resolution.md#5-add-many-files-at-once) and the [source composition guide](source-composition.md#let-the-bundler-find-the-partials) use `import.meta.glob` to find files. That works with Turbopack. **This page shows the same with Webpack.** Everything else in those guides is the same for both.

Next.js uses Turbopack by default. You use Webpack if you run Next.js like this:

```sh
npx next dev --webpack
npx next build --webpack
```

The examples were tested with Next.js 16.5.1.

## What is different?

Webpack has `import.meta.webpackContext` instead of `import.meta.glob`:

| | Turbopack | Webpack |
| --- | --- | --- |
| Function | `import.meta.glob` | `import.meta.webpackContext` |
| The path of a file starts from | your page: `../../../content/assets/logo.png` | the folder you searched: `./logo.png` |

So with Webpack, you make the key from the address of **the folder**:

```ts
new URL("./logo.png", "https://example.com/content/assets/").href;
// "https://example.com/content/assets/logo.png"
```

Do not forget the `/` at the end of the folder.

### Tell TypeScript about it

TypeScript does not know `webpackContext`. Add this file to your project:

```ts
// types/webpack-context.d.ts
interface ImportMeta {
  webpackContext<T>(
    directory: string,
    options: { recursive?: boolean; regExp?: RegExp; mode?: "sync" },
  ): {
    (path: string): T;
    keys(): string[];
  };
}
```

## Add all images

```ts
// app/articles/[slug]/page.tsx
import type { StaticImageData } from "next/image";

const images = import.meta.webpackContext<{ default: StaticImageData }>(
  "../../../content/assets",
  { regExp: /\.png$/, mode: "sync" },
);

const imageModules = Object.fromEntries(
  images
    .keys()
    .map((path) => [new URL(path, "https://example.com/content/assets/").href, images(path)]),
);
// { "https://example.com/content/assets/logo.png": LogoModule, ... }
```

Then use them in `modules`:

```ts
const modules = { "date-fns": DateFns, ...imageModules };
```

## Add all MDX documents

First, tell Webpack to give you the **text** of the files in this folder:

```js
// next.config.mjs
import { fileURLToPath } from "node:url";

const partials = fileURLToPath(new URL("./content/partials/", import.meta.url));

export default {
  webpack(config) {
    config.module.rules.push({ test: /\.mdx$/, include: partials, type: "asset/source" });
    return config;
  },
};
```

Then build `sources`:

```ts
// app/articles/[slug]/page.tsx
const partials = import.meta.webpackContext<string>("../../../content/partials", {
  regExp: /\.mdx$/,
  mode: "sync",
});

const sources = Object.fromEntries(
  partials
    .keys()
    .map((path) => [new URL(path, "https://example.com/content/partials/").href, partials(path)]),
);
// { "https://example.com/content/partials/note.mdx": "**Please note:** ...", ... }
```

## Use both in the page

```tsx
<MDXRemote
  source={source}
  components={{ Image }}
  options={{
    modules,
    sources,
    mdxOptions: { baseUrl: `https://example.com/content/articles/${slug}.mdx` },
  }}
/>;
```

In the `pages` router, build `modules` and `sources` in the same way. Then pass `sources` and `enableModuleResolution: true` to `serialize`, and `modules` to `MDXClient`.

## If you also use `@next/mdx`

You need this section only if Next.js compiles some of your MDX files and `next-mdx-remote-client` compiles others.

Keep them in separate folders, because a file can be handled in only one way:

| Folder | You get | Goes in |
| --- | --- | --- |
| `content/partials/` | the text | `sources` |
| `content/compiled/` | a component compiled by Next.js, for the `pages` router and Client Components | `modules` |
| `content/compiled-rsc/` | a component compiled by Next.js, for Server Components | `modules` |

Install `@next/mdx` as in the [module resolution guide](module-resolution.md#compile-them-with-nextmdx), then use this configuration:

```js
// next.config.mjs
import { fileURLToPath } from "node:url";
import createMDX from "@next/mdx";

const partials = fileURLToPath(new URL("./content/partials/", import.meta.url));
const compiledRsc = fileURLToPath(new URL("./content/compiled-rsc/", import.meta.url));

const nextConfig = {
  webpack(config, { isServer }) {
    // 1. give me the text of these files
    config.module.rules.push({ test: /\.mdx$/, include: partials, type: "asset/source" });

    // 2. use the server version of React in these files
    if (isServer) {
      config.module.rules.push({
        test: /\.mdx$/,
        include: compiledRsc,
        resolve: { conditionNames: ["react-server", "..."] },
      });
    }

    return config;
  },
};

export default createMDX({
  // 3. let Next.js compile only these files
  extension: /[\\/]content[\\/]compiled(-rsc)?[\\/].+\.mdx$/,
})(nextConfig);
```

Without rule 2, `next dev --webpack` failed in our tests with `Cannot read properties of undefined (reading 'recentlyCreatedOwnerStacks')`. The error comes from this combination of Next.js and Webpack, and also appears without `next-mdx-remote-client`.
