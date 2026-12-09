/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { useMemo } from "react";

import type { MDXClientProps } from "./types.js";
import { executeMDXSync, renderMDXContent } from "./hydrate-shared.js";

/**
 * Renders the MDX content on the client side (csr).
 */
export function MDXClient({
  compiledSource,
  frontmatter,
  scope,
  modules,
  components,
  disableParentContext,
  disableRuntimeCache = false,
  onError: ErrorComponent,
}: MDXClientProps): React.JSX.Element {
  // Keep the Content component identity stable across unrelated renders.
  const result = useMemo(
    () => executeMDXSync(compiledSource, frontmatter, scope, disableRuntimeCache, modules),
    [compiledSource, frontmatter, scope, disableRuntimeCache, modules],
  );

  try {
    if ("error" in result) throw result.error;

    return renderMDXContent(result.Content, components, disableParentContext);
  } catch (error: unknown) {
    if (error) {
      if (!ErrorComponent) throw error;

      return <ErrorComponent error={error as Error} />;
    }

    return <div className="mdx-empty" />;
  }
}
