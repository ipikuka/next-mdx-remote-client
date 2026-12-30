/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { MDXProvider, useMDXComponents } from "@mdx-js/react";

import { runSync } from "../lib/run.js";
import type { RunResult } from "../lib/types.js";

import type { HydrateProps } from "./types.js";

type ExecutionResult = RunResult & { error?: Error };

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
      disableRuntimeCache,
      modules,
      mdxOptions: {
        useMDXComponents,
      },
    });
  } catch (error: unknown) {
    // With "enableModuleResolution", the compiled source has no "await import".
    if (modules && error instanceof SyntaxError && compiledSource.includes("await import(")) {
      error.message += '\nDid you forget "enableModuleResolution: true" in "serialize"?';
    }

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
