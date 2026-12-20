# Module Resolution with Webpack in `next-mdx-remote-client`

Start with the [module resolution tutorial](module-resolution.md) for the feature available since `next-mdx-remote-client` **3.1.0**. This supplement uses the same articles, partials, and images and shows how Webpack discovers files and supplies them to NMRC: images through `modules`, and raw MDX through `sources` with the [Source Composition Feature (SCF)](source-composition.md). The Webpack examples were verified in development and production with **Next.js 16.5.1** and its bundled **Webpack 5.98.0**.

Follow the main tutorial’s [entry points and opt-in instructions](module-resolution.md#entry-points-and-compatibility).

Select Webpack explicitly when you run Next.js. Start with the first command for development. Use the last two for a production run. [Next.js CLI](https://nextjs.org/docs/app/api-reference/cli/next)

```sh
npx next dev --webpack
npx next build --webpack
npx next start
```

## Discover files with a Webpack context

A Webpack context lists matching files with `.keys()` and loads a match when you call the context with its key. Use `import.meta.webpackContext` with Next.js 16.5.1's bundled Webpack. On this version `import.meta.glob` can pass TypeScript checking yet fail at runtime. Upstream Webpack added native `import.meta.glob` in 5.109.0. [Next.js 16.5.1 bundler documentation](https://github.com/vercel/next.js/blob/v16.5.1/docs/01-app/03-api-reference/08-turbopack.mdx#importmetaglob) · [Webpack module variables](https://webpack.js.org/api/module-variables/#importmetawebpackcontext)

|                     | Turbopack                                                     | Webpack 5.98.0                                         |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------------ |
| Discovery API       | `import.meta.glob`                                            | `import.meta.webpackContext`                           |
| Synchronous access  | `eager: true`                                                 | `mode: "sync"`                                         |
| Key for `Intro.mdx` | `../../../content/partials/Intro.mdx`, relative to the caller | `./Intro.mdx`, relative to the context directory       |
| Read raw MDX        | `?raw` text rule and `import: "default"`                      | Directory-scoped `asset/source` returns source strings |
| Load images         | Eager glob returns namespaces                                 | Sync context returns namespaces                        |

The file path identifies a match within the bundler. The registry key identifies that same file from MDX. Resolve context keys against the logical URL of the **context directory**, with a trailing slash. For example, apply `./Intro.mdx` to `https://example.com/content/partials/` to obtain `https://example.com/content/partials/Intro.mdx`. The article still uses its own document URL as `mdxOptions.baseUrl`.

### Declare the TypeScript API

The tested Next.js types already declare `import.meta.glob` but leave `webpackContext` undeclared. In a TypeScript project, add the following declaration in a file such as `types/webpack-context.d.ts`. The lookups below check the shape of each `unknown` value before placing it in the registry.

```ts
interface ImportMeta {
  webpackContext(
    directory: string,
    options: { recursive?: boolean; regExp?: RegExp; mode?: "sync" },
  ): {
    (key: string): unknown;
    keys(): string[];
  };
}
```

## Register raw MDX and images automatically

### Load the partials as source text

Keep `Intro.mdx`, `Disclaimer.mdx`, and `Note.mdx` under `content/partials/`, as in the [main tutorial](module-resolution.md#create-and-import-reusable-mdx-documents). Configure Webpack to return the source of each MDX file in that directory. The context makes ordinary file requests, so each lookup already returns a string. The articles stay in `content/articles/` and the page still reads the requested article. [Webpack source assets](https://webpack.js.org/guides/asset-modules/#source-assets)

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

At module scope in `app/articles/[slug]/page.tsx`, replace the partial glob with a context. The following code builds the `sources` registry with the same logical keys as manual registration.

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

### Keep the image namespaces

Use a second context for `logo.png`, `banner.png`, and `cover.png` under `content/assets/`. Next.js handles the images through its normal pipeline. Each value is a namespace whose `default` contains the original static image metadata.

```ts
const images = import.meta.webpackContext("../../../content/assets", {
  recursive: true,
  regExp: /\.(png|jpg|jpeg|webp)$/,
  mode: "sync",
});

const imageModules = Object.fromEntries(
  images.keys().map((path) => {
    const namespace = images(path);
    if (!namespace || typeof namespace !== "object" || !("default" in namespace)) {
      throw new TypeError(`Expected image namespace for ${path}`);
    }
    return [new URL(path, "https://example.com/content/assets/").href, namespace] as const;
  }),
);
```

Register the images in `modules`, next to the package and component imports from the tutorial. Keep the raw partials in `sources`: `modules` accepts only loaded namespaces, and a raw string there is an error.

```tsx
const modules = {
  "date-fns": DateFns,
  "@/components/Button": ButtonModule,
  ...imageModules,
};

// inside the page component
<MDXRemote
  source={source}
  components={components}
  options={{
    enableModuleResolution: true,
    modules,
    enableSourceComposition: true,
    sources,
    mdxOptions: { baseUrl },
  }}
/>;
```

In the Pages Router, pass the same options except `modules` to `serialize`, and pass `modules` to `MDXClient`.

Compute each article's logical base inside the page function, for example `https://example.com/content/articles/article-1.mdx`. The existing MDX imports, such as `../partials/Intro.mdx` and `../assets/logo.png`, resolve to the keys above. See the [dynamic article page](module-resolution.md#build-a-dynamic-nextjs-article-page).

When adapting the dynamic article page from the main tutorial, replace its module-relative `baseUrl` with the following logical URL inside the page function:

```ts
const baseUrl = `https://example.com/content/articles/${slug}.mdx`;
```

This keeps the article's base URL consistent with the logical URL keys used in both registries above.

The verification covered nested partials, PNGs, and a nested `.jpg`. Adding a matching partial and JPEG updated discovery in development. A production rebuild picked up both files. Separate `.jpeg` and `.webp` files were outside the tested fixtures.

### Native fallback in Webpack's server build

The logical `https:` base used in this guide works for registry keys, including Webpack-discovered namespaces. Native local imports need a base that resolves to a deployed `file:` URL. The beta.6 isolated standalone audit reproduced two distinct Webpack deployment issues: missing runtime-only native dependencies, and a build-machine path retained through `import.meta.url`. Use route-specific file tracing includes for required runtime files and packages, and derive native filesystem bases from the runtime content directory (for example using `process.cwd()` when it is the application root). File tracing does not rewrite stale absolute URLs. See [native imports in production](module-resolution.md#native-imports-in-production) for the shared deployment guidance and examples.

## Use raw and precompiled MDX together

Keep raw files in `content/partials/`. Put precompiled MDX for the client and its server render in `content/compiled/`, and MDX imported into App Router Server Components in `content/compiled-rsc/`. The files can reuse the same content and nested imports. Follow the main tutorial's [precompiled MDX setup](module-resolution.md#first-way-register-precompiled-mdx-namespaces-via-nextmdx) to install the loader and plugins and add the shared component mapping and `mdx-components.tsx`.

In the Webpack config below, import the plugin functions in `next.config.mjs` and pass them to `@next/mdx`. This config replaces the raw-only config above and preserves the separate rules for all three directories. [Next.js remark and rehype plugins](https://nextjs.org/docs/app/guides/mdx#remark-and-rehype-plugins)

```js
// next.config.mjs
import { fileURLToPath } from "node:url";
import createMDX from "@next/mdx";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

const partialsDirectory = fileURLToPath(new URL("./content/partials/", import.meta.url));
const rscDirectory = fileURLToPath(new URL("./content/compiled-rsc/", import.meta.url));

/** @type {import("next").NextConfig} */
const nextConfig = {
  webpack(config, { isServer }) {
    config.module.rules.push({
      test: /\.mdx$/,
      include: partialsDirectory,
      type: "asset/source",
    });

    if (isServer) {
      config.module.rules.push({
        test: /\.mdx$/,
        include: rscDirectory,
        resolve: { conditionNames: ["react-server", "..."] },
      });
    }

    return config;
  },
};

export default createMDX({
  extension: /(?:^|[\\/])content[\\/]compiled(?:-rsc)?[\\/].+\.mdx$/,
  options: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeSlug],
  },
})(nextConfig);
```

The loader applies these plugins to precompiled MDX, and `mdx-components.tsx` supplies its component mapping. Configure the same plugin functions in NMRC's `mdxOptions` for the article, using `MDXRemote` or `serialize` as appropriate. Pass the same shared mapping when rendering with NMRC. For [raw partials prepared by NMRC](source-composition.md#register-raw-mdx-sources), the root's plugins and component mapping apply to each raw document. The Webpack `asset/source` rule supplies the source strings.

Without the scoped `react-server` rule, precompiled MDX rendered in an App Router Server Component failed in development with `Cannot read properties of undefined (reading 'recentlyCreatedOwnerStacks')`. Rendering the imported component directly, without NMRC, produced the same error. In this Next.js/Webpack setup, the generated JSX resolved to React's default package entry. The scoped `react-server` condition selects the server entry for imports from the RSC-only MDX files and `"..."` keeps the existing conditions. This is a workaround for the tested Next.js/Webpack versions. NMRC itself uses the same namespace registry in either case. [Webpack rule resolution](https://webpack.js.org/configuration/module/#ruleresolve)

The directory and resolve rules were verified in development and production for raw MDX, precompiled RSC MDX, and precompiled CSR MDX. The tests covered the App Router and Pages Router CSR patterns with logical keys. The plugin options above follow the loader's Webpack API. Register precompiled MDX as a namespace through `import * as ...`, following the main tutorial. The unscoped RSC setup was tested in development only. Edge runtime execution was outside the test.
