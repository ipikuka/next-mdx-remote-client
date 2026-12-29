# MR9 — Next.js Webpack compatibility

This is consumer research against the accepted MR7G.2B artifact. The verified app is `../../nmrc-projects/nmrc-module-resolution/apps/next-webpack`, relative to the NMRC project root. The accepted Turbopack app, public guide, production code, and APIs were left intact.

## Environment

- Node.js 24.22.3, macOS 26.7.3, x64. TypeScript 6.0.3.
- Next.js 16.5.1, which was also the npm `latest` release checked for this investigation.
- App dependencies React and React DOM 19.3.1. Next.js also ships its own vendored React/React DOM 19.3.0-canary-89d7b2b4-20261123 for its application layers.
- Next's actual `webpack(config, { webpack })` callback reported **5.98.0** for Node.js, Edge, and browser compiler configurations in both `next dev --webpack` and `next build --webpack`. The tested pages use Node.js or the browser. Edge execution was outside the test.
- Experimental NMRC 3.1.0-beta.0, installed from `next-mdx-remote-client-3.1.0-beta.0-mr7g.2b.tgz`. `@next/mdx` 16.5.1 and `@mdx-js/loader` 3.1.1 were used for precompiled MDX. [Next.js CLI](https://nextjs.org/docs/app/api-reference/cli/next), [Next.js Webpack configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/webpack), [Next.js version-specific npm manifest](https://github.com/vercel/next.js/blob/v16.5.1/packages/next/package.json)

## Compatibility matrix

Development and production entries refer to observed browser behavior. † marks the unmodified precompiled configuration; all other precompiled results use the scoped rule below.

| Stage and capability                                                | Development | Production  | Setup and evidence                                                                                                                                                                                                   |
| ------------------------------------------------------------------- | ----------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A — Manual package, subpath, alias, component, JS and TS namespaces | PASS        | PASS        | `/manual` rendered named, default, and namespace imports, the DateFns locale, and a dynamic import from the registry. The image namespace returned original Next metadata.                                           |
| A — Logical, file-derived, and module-relative URL bases            | PASS        | PASS        | `/manual` recorded exact keys, authored `import.meta.url`, and exported values. On this machine, the two file-based approaches yielded equal keys.                                                                   |
| A/F — Stock `@next/mdx` in App Router RSC †                         | FAIL        | NOT TESTED  | Direct `/probes/precompiled` and NMRC rendering both returned 500 in development. The failure occurred during rendering of generated JSX.                                                                            |
| A/F — Scoped `@next/mdx` and raw/precompiled coexistence            | PASS        | PASS        | Dev verified precompiled and raw modes independently, then together. The combined production build rendered both.                                                                                                    |
| B — Native `import.meta.glob`                                       | UNSUPPORTED | UNSUPPORTED | Next's ambient type accepted the probe. Webpack compiled with a diagnostic and the runtime returned `TypeError: {}.glob is not a function`.                                                                          |
| C — Ordinary TS/React contexts, recursive names                     | PASS        | PASS        | `/probes/context` returned `./north/Badge.tsx` and `./south/Badge.tsx` with `default` exports, plus `./labels.ts` with `tsLabel`. Both badges and the label rendered.                                                |
| D — `?raw` and directory-scoped raw context                         | PASS        | PASS        | The manual default import of `Intro.mdx?raw` and sync raw context each yielded primitive strings. The context contained reusable partials only.                                                                      |
| D — Raw MDX preparation                                             | PASS        | PASS        | Nested `./Note.mdx` imports shared the same token object. An invalid unused raw source remained registered without being compiled. Circular imports reported the URL chain.                                          |
| E — Original image namespaces                                       | PASS        | PASS        | Context returned objects with `default` metadata. The logo namespace and its default had the same identity as the corresponding ESM namespace import. PNGs, nested PNG, and nested JPEG rendered through Next Image. |
| D/E — New partial and JPEG                                          | PASS        | PASS        | Both entries were absent in the first production bundle. Webpack dev picked them up after file creation. The rebuilt production app rendered the third article without a registry change.                            |
| G — Combined dynamic article route                                  | PASS        | PASS        | Two articles used one registry and their own logical bases. `MDXRemote` and direct `evaluate` matched. Missing and invalid slugs returned 404.                                                                       |
| H — App Router and Pages Router CSR                                 | PASS        | PASS        | SSR output and interactive hydration passed in both routers. Namespace contexts, precompiled MDX, and Promise-based dynamic imports worked across `MDXClient`, `MDXClientLazy`, `hydrate`, and `hydrateLazy`.        |
| H — Browser compiler and filesystem isolation                       | NOT TESTED  | PASS        | The production audit found both CSR routes in 17 browser source maps with 327 distinct sources. It found no NMRC compiler/RSC/serializer or filesystem module in the client graph.                                   |

## Findings and limits

**Native glob and typing.** The isolated `/probes/glob` route verifies that a successful TypeScript check is insufficient. Webpack emitted `Critical dependency: Accessing import.meta directly is unsupported (only property access or destructuring is supported)` in dev and build. Next's type declarations included `glob`. An isolated type probe produced TS2339 for `webpackContext`; the consumer supplies a small ambient declaration returning `unknown` and narrows each result before registration. Upstream Webpack added `webpackContext` in 5.70.0 and native `import.meta.glob` in 5.109.0. This investigation kept Next's bundled 5.98.0. [Next.js 16.5.1 glob documentation](https://github.com/vercel/next.js/blob/v16.5.1/docs/01-app/03-api-reference/08-turbopack.mdx#importmetaglob), [Webpack module variables](https://webpack.js.org/api/module-variables/#importmetaglob)

**URL identity and discovery.** Webpack emitted a `file:` URL identifying the caller in `app/manual/page.tsx`. Assigning `import.meta.url` to a local variable before constructing the `URL` object worked in both modes. In this fixture, deriving the article base from that object matched the `pathToFileURL()` base. Logical keys provided a common server/browser identity for CSR. Turbopack glob paths are relative to the caller. Webpack context keys are relative to the context directory and start with `./`, so `./Intro.mdx` resolves against `https://example.com/content/partials/`. Manual and discovered registries use the same final keys. [Webpack dependency management](https://webpack.js.org/guides/dependency-management/)

**Raw loading.** For a manual import, `{ test: /\.mdx$/, resourceQuery: /^\?raw$/, type: "asset/source" }` produced a source string when scoped to the query fixture directory. The Webpack context calls made ordinary file requests. A directory-scoped `asset/source` rule made every matching partial request return a string directly, so the context required neither a query nor default-export unwrapping. The articles directory was outside that rule. This is the Webpack counterpart to Turbopack's `type: "text"`. Context requests containing a query and `require.context` were unnecessary and were left untested. [Webpack asset modules](https://webpack.js.org/guides/asset-modules/)

**Images.** The image context used Next's normal pipeline and preserved the same namespace and default object as `import * as LogoModule`. For example, the logo was `320 × 192` in both builds, with `src` equal to `/_next/static/media/logo.0836f51c.png`. The rebuilt nested JPEG was `208 × 128`. The consumer passed these namespaces directly to NMRC and the MDX imports stayed unchanged. Separate `.jpeg` and `.webp` files were outside the browser fixtures.

**Precompiled MDX under Webpack.** With default loader options, direct rendering of imported `Intro.mdx` and rendering it through NMRC both failed in development with `Cannot read properties of undefined (reading 'recentlyCreatedOwnerStacks')`. Setting the loader's `development: false` alone also failed. The generated server module resolved `react/jsx-runtime` to the default application package entry. A standard Webpack rule scoped to `content/compiled-rsc/` on the server with `resolve: { conditionNames: ["react-server", "..."] }` resolved the RSC entry and passed. The fixture keeps raw partials, explicit raw queries, precompiled CSR modules, and precompiled RSC modules in separate directories. No NMRC change was needed. [Webpack Rule.resolve](https://webpack.js.org/configuration/module/#ruleresolve), [Next.js MDX guide](https://nextjs.org/docs/app/guides/mdx)

**CSR data and logs.** The App Router Flight check found the three serialized fields and no registry prop. Pages Router page props contained exactly `compiledSource`, `frontmatter`, and `scope`. Browser interaction exercised a dynamic registry import in each API and no hydration error was observed. A single combined dev run logged a server response stream error during navigation after file discovery. The targeted `dev csr-only` rerun and the production run did not reproduce it. The glob warning is expected in the isolated probe.

## Reproduction and evidence

Run these commands from the Webpack consumer. The browser runner launches Chrome and starts/stops its own local Next server with `next dev --webpack` or `next start`. The local lockfile points to the accepted tarball. `.logs/` contains build logs and browser-probe output.

```sh
npm run typecheck -- --incremental false
node verify.mjs dev compiled-stock
node verify.mjs dev compiled
node verify.mjs dev query
node verify.mjs dev raw
npx next build --webpack
node verify.mjs production before-addition
node verify.mjs dev both
npx next build --webpack
node verify.mjs production both
node verify-bundle.mjs
node verify.mjs dev csr-only
```

The discovery baseline excluded `content/partials/Added.mdx` and `content/assets/nested/extra.jpg`. The dev validation created them and detected them before the second build. The final consumer retains both files. The `before-addition` command is intended for a build made before those files exist.

The following section is a public guide draft for maintainer review.

## Using Webpack instead of Turbopack

With Next.js 16.5.1, use `next dev --webpack` and `next build --webpack` for the stock Webpack bundler. Preloaded package, application, and image namespaces use the same NMRC registry as before. You can also read raw partials with Node's filesystem API and use them in experimental RSC. Those registry patterns need no additional discovery configuration.

Next.js 16.5.1 bundles Webpack 5.98.0. Use `import.meta.webpackContext` for automatic discovery on this version. The newer upstream `import.meta.glob` API requires Webpack 5.109.0 or later. [Next.js v16.5.1](https://github.com/vercel/next.js/blob/v16.5.1/docs/01-app/03-api-reference/08-turbopack.mdx#importmetaglob), [Webpack context API](https://webpack.js.org/api/module-variables/#importmetawebpackcontext)

For automatic raw MDX, add a text rule limited to your partials directory:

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

From `app/articles/[slug]/page.tsx`, discover the source strings and normal Next.js image modules independently. Context keys such as `./Intro.mdx` are relative to the context directory, so use that directory's logical URL, including the trailing slash, when building the registry. Evaluate each article with its own `https://example.com/content/articles/{slug}.mdx` base.

```ts
const partials = import.meta.webpackContext("../../../content/partials", {
  recursive: true,
  regExp: /\.mdx$/,
  mode: "sync",
});
const images = import.meta.webpackContext("../../../content/assets", {
  recursive: true,
  regExp: /\.(png|jpg|jpeg|webp)$/,
  mode: "sync",
});

const modules = {
  ...Object.fromEntries(
    partials.keys().map((path) => {
      const source = partials(path);
      if (typeof source !== "string") throw new TypeError(`Expected MDX text for ${path}`);
      return [new URL(path, "https://example.com/content/partials/").href, source] as const;
    }),
  ),
  ...Object.fromEntries(
    images.keys().map((path) => {
      const namespace = images(path);
      if (!namespace || typeof namespace !== "object" || !("default" in namespace)) {
        throw new TypeError(`Expected image namespace for ${path}`);
      }
      return [new URL(path, "https://example.com/content/assets/").href, namespace] as const;
    }),
  ),
};
```

On this version of Next.js, add a declaration in a project `.d.ts` file for the API used above:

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

If you also use `@next/mdx`, scope its `extension` to separate precompiled directories so those files bypass the raw rule. For precompiled MDX imported into App Router Server Components, the tested Webpack setup also adds a server-side `.mdx` rule restricted to the RSC-only directory with `resolve: { conditionNames: ["react-server", "..."] }`. The default RSC precompiled development route reproduced a React JSX runtime error even without NMRC. Precompiled MDX used by CSR stays in its own directory with the normal React conditions.
