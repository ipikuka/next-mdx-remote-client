/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { MDXProvider, useMDXComponents } from "@mdx-js/react";

import { runSync } from "../lib/run.js";
import type { EmptyModule, RunResult } from "../lib/types.js";

import type { HydrateProps } from "./types.js";

type ExecutionResult =
  RunResult | { Content: RunResult["Content"]; mod: EmptyModule; error: Error };

/** Runs the compiled source independently of the component mapping. */
export function executeMDXSync(
  compiledSource: string,
  frontmatter: HydrateProps["frontmatter"] = {},
  scope: HydrateProps["scope"] = {},
  disableRuntimeCache?: boolean,
  modules?: HydrateProps["modules"],
): ExecutionResult {
  try {
    return runSync(compiledSource, {
      frontmatter,
      scope,
      modules,
      disableRuntimeCache,
      mdxOptions: {
        useMDXComponents,
      },
    });
  } catch (error: unknown) {
    return { Content: () => <div className="mdx-empty" />, mod: {}, error: error as Error };
  }
}

/** Creates an element from an existing Content component and the current component mapping. */
export function renderMDXContent(
  Content: RunResult["Content"],
  components: HydrateProps["components"],
  disableParentContext: HydrateProps["disableParentContext"],
): React.JSX.Element {
  return components ? (
    <MDXProvider components={components} disableParentContext={disableParentContext}>
      <Content />
    </MDXProvider>
  ) : (
    <Content />
  );
}
