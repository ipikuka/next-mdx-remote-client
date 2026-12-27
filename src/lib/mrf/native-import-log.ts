/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export type NativeImportLog = (key: string) => void;

/** Reports each natively loaded module once for the article and its imported documents. */
export function createNativeImportLog(
  enabled: boolean | undefined,
): NativeImportLog | undefined {
  if (!enabled) return;

  const logged = new Set<string>();
  return (key) => {
    if (logged.has(key)) return;
    logged.add(key);
    console.log(
      `[next-mdx-remote-client] native import: ${JSON.stringify(key)} is not in "modules" or "sources", so Node.js loads it`,
    );
  };
}
