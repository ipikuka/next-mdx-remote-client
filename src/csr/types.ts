/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type {
  CompileOptions as OriginalCompileOptions,
  RunOptions as OriginalRunOptions,
} from "@mdx-js/mdx";
import type { Compatible } from "vfile";

import type { MDXComponents } from "../lib/mdx-types.js";
import type { Modules } from "../lib/mrf/module-registry.js";
import type { MDXExports, Sources, SourcesCompilation } from "../lib/types.js";
export type { Sources, SourcesCompilation } from "../lib/types.js";
import type { VfileDataIntoScope } from "../lib/util.js";

export type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type SerializeProps<TScope extends Record<string, unknown> = Record<string, unknown>> = {
  /**
   * markdown or MDX source.
   */
  source: Compatible;
  /**
   * serialize options.
   */
  options?: SerializeOptions<TScope>;
};

export type SerializeOptions<TScope extends Record<string, unknown> = Record<string, unknown>> =
  {
    /**
     * These options are passed to the MDX compiler.
     * See [the MDX docs.](https://github.com/mdx-js/mdx/blob/master/packages/mdx/index.js).
     */
    mdxOptions?: SerializeMdxOptions;
    /**
     * Compiles imports as lookups in the `modules` that are supplied later at execution.
     *
     * @default false
     */
    enableModuleResolution?: boolean;
    /**
     * Raw MDX sources, keyed by module specifier.
     * Supplying them, even as an empty object, enables source composition.
     */
    sources?: Sources;
    /**
     * Whether each source is compiled once and shared by all its uses, or compiled separately
     * for each static use. Requires `sources`.
     *
     * @default "compile-once"
     */
    sourcesCompilation?: SourcesCompilation;
    /**
     * Whether or not strip out "export"s from MDX. Defaults to false, which means it does NOT strip out.
     */
    disableExports?: boolean;
    /**
     * Whether or not strip out "import"s from MDX. Defaults to false, which means it does NOT strip out.
     */
    disableImports?: boolean;
    /**
     * Indicates whether or not the frontmatter should be parsed out of the MDX. Defaults to false.
     */
    parseFrontmatter?: boolean;
    /**
     * An arbitrary object of data which will be supplied to the MDX.
     *
     * For example, in cases where you want to provide template variables to the MDX, like `my name is {name}`,
     * you could provide scope as `{ name: "Some name" }`.
     */
    scope?: TScope;
    /**
     * Compiled source vfile.data may hold some extra information.
     * Some field names in vfile.data may be needed to pass into the scope.
     * If you need to change the name of the field, specify it { name: string; as: string } while passing.
     * if the scope has the same key already, vfile.data overrides it.
     */
    vfileDataIntoScope?: VfileDataIntoScope;
  };

type SerializeMdxOptions = Omit<
  OriginalCompileOptions,
  "outputFormat" | "providerImportSource"
>;

export type SerializeResult<
  TFrontmatter = Record<string, unknown>,
  TScope = Record<string, unknown>,
> = Prettify<
  (
    | {
        /**
         * The compiledSource, generated from the serialize function
         */
        compiledSource: string;
      }
    | {
        /**
         * The formatted MDX error object if compilation of the source is failed.
         *
         * It is a plain object, not an instance of `Error`, so that it can be sent as a page prop.
         * Read `error.message`; `error instanceof Error` is `false`.
         */
        error: Error;
      }
  ) & {
    /**
     * If parseFrontmatter was set to true, contains any parsed frontmatter found in the MDX source.
     */
    frontmatter: TFrontmatter;
    /**
     * An arbitrary object of data which will be supplied to the MDX.
     *
     * For example, in cases where you want to provide template variables to the MDX, like `my name is {name}`,
     * you could provide scope as `{ name: "Some name" }`.
     */
    scope: TScope;
  }
>;

export type HydrateProps = {
  /** Preloaded module namespaces for MDX serialized with `enableModuleResolution: true`. */
  modules?: Modules;
  /**
   * The compiledSource, generated from the serialize function
   */
  compiledSource: string;
  /**
   * If parseFrontmatter was set to true, contains any parsed frontmatter found in the MDX source.
   */
  frontmatter?: Record<string, unknown>;
  /**
   * Indicates whether or not the frontmatter should be parsed out of the MDX. Defaults to false.
   */
  scope?: Record<string, unknown>;
  /**
   * An object mapping names to React components.
   * The key used will be the name accessible to MDX.
   *
   * For example: `{ ComponentName: Component }` will be accessible in the MDX as `<ComponentName/>`.
   */
  components?: MDXComponents;
  /**
   * Disable parent context
   *
   * @see https://github.com/mdx-js/mdx/blob/8f754f707207915bd34c3af8f9064e367c125a58/packages/react/lib/index.js#L70
   */
  disableParentContext?: boolean;
  /**
   * Whether or not to bypass the internal runtime cache. Defaults to false.
   */
  disableRuntimeCache?: boolean;
};

export type HydrateResult = {
  /**
   * React element that renders the MDX compiled source using the component names mapping object.
   */
  content: React.JSX.Element;
  /**
   * The compiled component under `default` and named MDX exports. Empty while pending or on error.
   * `default` is not enumerable: read it as `mod.default`; `{ ...mod }` copies only the named exports.
   */
  mod: MDXExports;
  /**
   * The error object if construction of the compiled source is failed.
   */
  error?: Error;
};

export type MDXClientProps = Prettify<
  HydrateProps & {
    onError?: React.ComponentType<{ error: Error }>;
  }
>;

export type HydrateAsyncProps = Prettify<
  Omit<HydrateProps, "modules"> & {
    /**
     * hydrate options which is experimental for hydrateAsync only. It is INEFFECTIVE for hydrate and hydrateLazy.
     */
    options?: HydrateAsyncOptions;
    /**
     * fallback loading component
     */
    loading?: () => React.JSX.Element;
  }
>;

export type HydrateAsyncOptions = {
  /**
   * All RunOptions are pre-defined except the "baseUrl"
   */
  baseUrl?: OriginalRunOptions["baseUrl"];
};

export type MDXClientAsyncProps = Prettify<
  HydrateAsyncProps & {
    onError?: React.ComponentType<{ error: Error }>;
  }
>;

export type MDXClientAsyncOptions = HydrateAsyncOptions;
