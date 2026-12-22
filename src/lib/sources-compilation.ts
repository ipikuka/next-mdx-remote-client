/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Sources, SourcesCompilation } from "./types.js";

/** Reports a misspelled value, or a value that would have no effect. */
export function assertSourcesCompilation(
  value: SourcesCompilation | undefined,
  sources: Sources | undefined,
): void {
  if (value === undefined) return;

  if (value !== "compile-once" && value !== "compile-per-occurrence") {
    throw new Error(
      '[source composition in mdx] The "sourcesCompilation" option must be "compile-once" or "compile-per-occurrence".',
    );
  }

  if (sources === undefined) {
    throw new Error(
      '[source composition in mdx] The "sourcesCompilation" option requires the "sources" option.',
    );
  }
}
