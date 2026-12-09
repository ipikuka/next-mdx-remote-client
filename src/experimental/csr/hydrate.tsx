/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { executeMDXSync, renderMDXContent } from "./hydrate-shared.js";

import type { HydrateResult, HydrateProps } from "./types.js";

/**
 * "run"s the javascript code in the compiled source, and
 * returns the <Content /> component whether or not wrapped with the MDXProvider
 * in the domain of client side rendering (csr).
 */
export function hydrate({
  compiledSource,
  frontmatter,
  scope,
  modules,
  components,
  disableParentContext,
  disableRuntimeCache,
}: HydrateProps): HydrateResult {
  try {
    const result = executeMDXSync(
      compiledSource,
      frontmatter,
      scope,
      disableRuntimeCache,
      modules,
    );

    // Keep the original error path even when MDX throws a falsy value.
    if ("error" in result) throw result.error;

    const { Content, mod } = result;
    const content = renderMDXContent(Content, components, disableParentContext);

    return { content, mod };
  } catch (error: unknown) {
    return {
      content: <div className="mdx-empty" />,
      mod: {},
      error: error as Error,
    };
  }
}
