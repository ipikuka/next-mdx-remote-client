/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Expression } from "estree-jsx";

export function resolveStaticSpecifier(
  specifier: string,
  baseUrl: string | undefined,
  source: Expression,
): string {
  // MDX preserves an already absolute specifier verbatim before checking prefixes.
  if (
    URL.canParse(specifier) ||
    (!specifier.startsWith("./") && !specifier.startsWith("../") && !specifier.startsWith("/"))
  ) {
    return specifier;
  }

  try {
    return new URL(specifier, baseUrl).href;
  } catch {
    const error = new Error(
      `[module resolution in mdx] A valid mdxOptions.baseUrl is required for module specifier ${JSON.stringify(specifier)}`,
    );
    if (source.loc) {
      Object.assign(error, {
        position: {
          start: { line: source.loc.start.line, column: source.loc.start.column + 1 },
          end: { line: source.loc.end.line, column: source.loc.end.column + 1 },
        },
      });
    }
    throw error;
  }
}
