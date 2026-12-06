/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

type ConstructionMode = "sync" | "async";
type ConstructedFunction = (...values: unknown[]) => unknown;
type CacheEntry = { fn: ConstructedFunction; size: number };

const MAX_ENTRIES = 64;
// Estimated UTF-16 key bytes, not total JavaScript heap or code memory.
const MAX_KEY_BYTES = 2 * 1024 * 1024;
const cache = new Map<string, CacheEntry>();
let cacheBytes = 0;

/* v8 ignore next */
const SyncFunction = function () {}.constructor;
/* v8 ignore next */
const AsyncFunction = async function () {}.constructor;

function construct(
  mode: ConstructionMode,
  keys: string[],
  compiledSource: string,
): ConstructedFunction {
  const constructor = mode === "sync" ? SyncFunction : AsyncFunction;
  return Reflect.construct(constructor, keys.concat(compiledSource)) as ConstructedFunction;
}

/**
 * Reuses only constructed functions, never their arguments or execution results.
 * Map insertion order tracks least to most recently used entries.
 */
export function getConstructedFunction(
  mode: ConstructionMode,
  keys: string[],
  compiledSource: string,
): ConstructedFunction {
  // Cache sources with the standard MDX strict-mode prefix only. Sloppy code
  // can observe its function identity via arguments.callee.
  if (
    !compiledSource.startsWith('"use strict";') ||
    compiledSource.length > MAX_KEY_BYTES / 2
  ) {
    return construct(mode, keys, compiledSource);
  }

  // JSON preserves parameter boundaries and order; the separator cannot occur
  // literally in the JSON signature. No hashing or scope values are needed.
  const key = `${mode}:${JSON.stringify(keys)}\0${compiledSource}`;
  const size = key.length * 2;
  if (size > MAX_KEY_BYTES) return construct(mode, keys, compiledSource);

  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached.fn;
  }

  // Construct before eviction so a syntax error leaves the cache unchanged.
  const fn = construct(mode, keys, compiledSource);
  while (cache.size >= MAX_ENTRIES || cacheBytes + size > MAX_KEY_BYTES) {
    // Eviction is needed only when at least one entry exists.
    for (const [oldestKey, oldest] of cache) {
      cache.delete(oldestKey);
      cacheBytes -= oldest.size;
      break;
    }
  }

  cache.set(key, { fn, size });
  cacheBytes += size;
  return fn;
}
