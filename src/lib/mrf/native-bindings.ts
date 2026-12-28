/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

/** Reports a missing export, as JavaScript does for a static import. */
export function assertNativeBindings(
  key: string,
  namespace: unknown,
  bindings: readonly string[],
): void {
  for (const name of bindings) {
    // A module that exports a "then" function can resolve to any value.
    if (name in Object(namespace)) continue;

    const missing =
      name === "default" ? "default export" : `export named ${JSON.stringify(name)}`;
    throw new Error(
      `[module resolution in mdx] Module ${JSON.stringify(key)} has no ${missing}`,
    );
  }
}
