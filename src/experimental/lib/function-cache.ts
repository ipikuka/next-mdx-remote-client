/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

type ConstructionMode = "sync" | "async";
type ConstructedFunction = (...values: unknown[]) => unknown;
type SourceBucket = Map<string, CacheEntry>;
type CacheEntry = {
  fn: ConstructedFunction;
  size: number;
  signature: string;
  source: string;
  bucket: SourceBucket;
};

const MAX_ENTRIES = 64;
// Estimated UTF-16 key bytes, not total JavaScript heap or code memory.
const MAX_KEY_BYTES = 2 * 1024 * 1024;
const cache = new Map<string, SourceBucket>();
const lru = new Set<CacheEntry>();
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
 * Source strings are looked up directly; a shared LRU spans all signatures.
 */
export function getConstructedFunction(
  mode: ConstructionMode,
  keys: string[],
  compiledSource: string,
  disableRuntimeCache?: boolean,
): ConstructedFunction {
  if (disableRuntimeCache || compiledSource.length > MAX_KEY_BYTES / 2) {
    return construct(mode, keys, compiledSource);
  }

  // JSON preserves parameter boundaries and order. Keep the potentially large
  // source separate from the small construction signature on every lookup.
  const signature = `${mode}:${JSON.stringify(keys)}`;
  // Keep the previous composite-key budget, including its separator.
  const size = (signature.length + 1 + compiledSource.length) * 2;
  if (size > MAX_KEY_BYTES) return construct(mode, keys, compiledSource);

  const cached = cache.get(signature)?.get(compiledSource);
  if (cached) {
    lru.delete(cached);
    lru.add(cached);
    return cached.fn;
  }

  // Construct before eviction so a syntax error leaves the cache unchanged.
  const fn = construct(mode, keys, compiledSource);
  while (lru.size >= MAX_ENTRIES || cacheBytes + size > MAX_KEY_BYTES) {
    for (const oldest of lru) {
      lru.delete(oldest);
      oldest.bucket.delete(oldest.source);
      if (oldest.bucket.size === 0) cache.delete(oldest.signature);
      cacheBytes -= oldest.size;
      break;
    }
  }

  // Resolve the bucket after eviction: its last entry may have been removed.
  let bucket = cache.get(signature);
  if (!bucket) {
    bucket = new Map<string, CacheEntry>();
    cache.set(signature, bucket);
  }

  const entry: CacheEntry = { fn, size, signature, source: compiledSource, bucket };
  bucket.set(compiledSource, entry);
  lru.add(entry);
  cacheBytes += size;
  return fn;
}
