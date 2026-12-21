/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { serializeError } from "serialize-error";

import type { CompileMdxOptions } from "../lib/types.js";
import { passVfileDataIntoScope } from "../lib/util.js";
import { prepare } from "../lib/prepare.js";
import { registerSourceContext } from "../lib/source-context.js";
import { compile } from "../lib/compile.js";
import { routeComposedPlugins } from "../lib/scf/operate-in-composed-ast.js";

import type { SerializeResult, SerializeProps, SerializeOptions, Sources } from "./types.js";

export type { SerializeResult, SerializeProps, SerializeOptions, Sources };

export {
  operateInComposedAst,
  operateOnlyInComposedAst,
} from "../lib/scf/operate-in-composed-ast.js";
export { getSourceId } from "../lib/scf/source-id.js";
export {
  getSourceInstanceId,
  getSourceInstance,
  type SourceInstance,
} from "../lib/sicf/source-instance.js";
export { getSourceContext } from "../lib/source-context.js";

/**
 * compiles the MDX source.
 *
 * the compiled source can be passed into "<MDXClient />" or "hydrate" to be rendered on the client side (csr).
 *
 */
export async function serialize<
  TFrontmatter extends Record<string, unknown> = Record<string, unknown>,
  TScope extends Record<string, unknown> = Record<string, unknown>,
>({
  source,
  options = {},
}: SerializeProps<TScope>): Promise<SerializeResult<TFrontmatter, TScope>> {
  const { enableSourceComposition, enableSourceInstanceComposition } = options;

  if (enableSourceInstanceComposition === true && enableSourceComposition !== true) {
    const { serializeWithSourceInstanceComposition } = await import("./serialize-with-sicf.js");
    return serializeWithSourceInstanceComposition<TFrontmatter, TScope>({ source, options });
  }

  if (enableSourceComposition === true && enableSourceInstanceComposition !== true) {
    const { serializeWithSourceComposition } = await import("./serialize-with-scf.js");
    return serializeWithSourceComposition<TFrontmatter, TScope>({ source, options });
  }

  try {
    if (enableSourceComposition === true) {
      throw new Error(
        '[source instance composition in mdx] "enableSourceComposition" and "enableSourceInstanceComposition" cannot both be enabled.',
      );
    }

    if (options.sources !== undefined) {
      throw new Error(
        '[source composition in mdx] The "sources" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
      );
    }

    if (options.enableComposedAst === true) {
      throw new Error(
        '[composed ast in mdx] The "enableComposedAst" option requires "enableSourceComposition" to be enabled or "enableSourceInstanceComposition" to be enabled.',
      );
    }

    // Disabled registrations must still be unwrapped before ordinary compilation.
    const remark = routeComposedPlugins(options.mdxOptions?.remarkPlugins, false);
    const rehype = routeComposedPlugins(options.mdxOptions?.rehypePlugins, false);
    if (remark || rehype) {
      options = {
        ...options,
        mdxOptions: {
          ...options.mdxOptions,
          ...(remark && { remarkPlugins: remark.ordinaryPlugins }),
          ...(rehype && { rehypePlugins: rehype.ordinaryPlugins }),
        },
      };
    }
  } catch (error: unknown) {
    const { frontmatter } = prepare<TFrontmatter>(source, options.parseFrontmatter);

    return {
      error: serializeError(error) as Error,
      frontmatter,
      scope: options.scope ?? ({} as TScope),
    };
  }

  if (options.enableModuleResolution === true) {
    const { serializeWithModuleResolution } = await import("./serialize-with-mrf.js");
    return serializeWithModuleResolution<TFrontmatter, TScope>({ source, options });
  }

  const {
    mdxOptions = {},
    disableExports,
    disableImports,
    parseFrontmatter,
    scope = {} as TScope,
    vfileDataIntoScope,
  } = options;

  const { vfile, frontmatter } = prepare<TFrontmatter>(source, parseFrontmatter);
  registerSourceContext(vfile, frontmatter, scope);

  const compileMDXOptions: CompileMdxOptions = {
    ...mdxOptions,
    providerImportSource: "#", // important! doesn't matter "@mdx-js/react" since the outputFormat is "function-body"
  };

  try {
    const { compiledSource } = await compile(vfile, {
      mdxOptions: compileMDXOptions,
      disableExports,
      disableImports,
    });

    if (vfileDataIntoScope)
      passVfileDataIntoScope(compiledSource.data, vfileDataIntoScope, scope);

    return {
      compiledSource: String(compiledSource),
      frontmatter,
      scope,
    };
  } catch (error: unknown) {
    return {
      error: serializeError(error) as Error,
      frontmatter,
      scope,
    };
  }
}
