/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Returns a line with the key of "sources" that is most similar to a missing key,
 * or an empty string. Runs only when an import has already failed.
 */
export function suggestSource(missingKey: string, sources: object): string {
  const missingName = getFileName(missingKey);
  // A short name allows fewer typos, otherwise "a.mdx" would be similar to "b.mdx".
  const maxTypos = Math.min(2, Math.floor(missingName.length / 3));

  let suggestion: string | undefined;
  let shortest = Infinity;

  for (const key of Object.keys(sources)) {
    const hasSameName = missingName !== "" && getFileName(key) === missingName;
    if (!hasSameName && Math.abs(key.length - missingKey.length) > maxTypos) continue;

    const distance = getEditDistance(missingKey, key);
    if ((hasSameName || distance <= maxTypos) && distance < shortest) {
      suggestion = key;
      shortest = distance;
    }
  }

  return suggestion === undefined ? "" : `\nDid you mean ${JSON.stringify(suggestion)}?`;
}

/** Reports a missing key together with a similar key of "sources", if there is one. */
export function assertNoSimilarSource(key: string, sources: object): void {
  const suggestion = suggestSource(key, sources);
  if (!suggestion) return;

  throw new Error(
    `[module resolution in mdx] Module ${JSON.stringify(key)} is not registered${suggestion}`,
  );
}

/** The last part of the key in lower case, without its extension. */
function getFileName(key: string): string {
  return key
    .slice(key.lastIndexOf("/") + 1)
    .replace(/\.\w+$/, "")
    .toLowerCase();
}

/** The number of characters to add, remove or replace (Levenshtein distance). */
function getEditDistance(a: string, b: string): number {
  // The keys usually start with the same address.
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;

  let row = Array.from({ length: b.length - start + 1 }, (_, index) => index);

  for (let i = start; i < a.length; i++) {
    const next = [i - start + 1];

    for (let j = start; j < b.length; j++) {
      const column = j - start;
      const replaced = row[column] + (a[i] === b[j] ? 0 : 1);
      next.push(Math.min(replaced, row[column + 1] + 1, next[column] + 1));
    }

    row = next;
  }

  return row[b.length - start];
}
