// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { getConstructedFunction as GetConstructedFunction } from "../src/lib/function-cache.js";

let get: typeof GetConstructedFunction;
const strict = '"use strict";\n';
const budget = 2 * 1024 * 1024;

function source(id: number): string {
  return `${strict}return ${id};`;
}

function paddedSource(id: number, length: number): string {
  const code = source(id);
  return `${code}/*${"x".repeat(length - code.length - 4)}*/`;
}

beforeEach(async () => {
  vi.resetModules();
  ({ getConstructedFunction: get } = await import("../src/lib/function-cache.js"));
});

describe("bounded function cache", () => {
  test("reuses a function but executes it with the supplied values each time", () => {
    const code = `${strict}return { value };`;
    const first = get("sync", ["value"], code);
    const second = get("sync", ["value"], code);
    expect(second).toBe(first);
    const result = first("first");
    expect(result).toEqual({ value: "first" });
    expect(second("second")).toEqual({ value: "second" });
    expect(second("first")).not.toBe(result);
  });

  test.each(["sync", "async"] as const)(
    "bypasses %s cache reads and writes when disabled",
    async (mode) => {
      const code = source(42);
      const first = get(mode, [], code, true);
      const second = get(mode, [], code, true);
      expect(second).not.toBe(first);
      expect(await first()).toBe(42);
      expect(await second()).toBe(42);

      const cached = get(mode, [], code);
      expect(cached).not.toBe(first);
      expect(cached).not.toBe(second);
      expect(get(mode, [], code, false)).toBe(cached);
      expect(get(mode, [], code, true)).not.toBe(cached);
      expect(get(mode, [], code, undefined)).toBe(cached);
    },
  );

  test("does not promote cached entries or evict them on bypass", () => {
    const entries = Array.from({ length: 64 }, (_, i) => get("sync", [], source(i)));
    expect(get("sync", [], source(0), true)).not.toBe(entries[0]);
    const uncached = get("sync", [], source(64), true);
    expect(get("sync", [], source(63))).toBe(entries[63]);

    expect(get("sync", [], source(64))).not.toBe(uncached);
    expect(get("sync", [], source(1))).toBe(entries[1]);
    expect(get("sync", [], source(0))).not.toBe(entries[0]);
  });

  test("separates sources, parameter names, order and boundaries", () => {
    const code = `${strict}return Array.from(arguments);`;
    const original = get("sync", ["a", "b"], code);
    expect(get("sync", ["b", "a"], code)).not.toBe(original);
    expect(get("sync", ["a", "c"], code)).not.toBe(original);
    expect(get("sync", ["a"], code)).not.toBe(original);
    expect(get("sync", ["a", "b", "c"], code)).not.toBe(original);
    expect(get("sync", ["a,b"], code)).not.toBe(original);
    expect(get("sync", ["a", "b"], `${code}\n`)).not.toBe(original);
    expect(get("sync", ["a", "b"], code)).toBe(original);
    expect(original(1, 2)).toEqual([1, 2]);
  });

  test("separates sync and async construction while reusing each mode", async () => {
    const code = source(42);
    const sync = get("sync", [], code);
    const asyncFn = get("async", [], code);
    expect(asyncFn).not.toBe(sync);
    expect(get("sync", [], code)).toBe(sync);
    expect(get("async", [], code)).toBe(asyncFn);
    expect(sync()).toBe(42);
    await expect(asyncFn()).resolves.toBe(42);
    const asyncOnly = `${strict}return await Promise.resolve(43);`;
    await expect(get("async", [], asyncOnly)()).resolves.toBe(43);
    expect(() => get("sync", [], asyncOnly)).toThrow(SyntaxError);
  });

  test("evicts the least recently used entry across both modes at 64 entries", () => {
    const entries = Array.from({ length: 64 }, (_, i) =>
      get(i % 2 === 0 ? "sync" : "async", [], source(i)),
    );
    expect(get("sync", [], source(0))).toBe(entries[0]);
    const newest = get("sync", [], source(64));
    expect(get("sync", [], source(0))).toBe(entries[0]);
    expect(get("sync", [], source(2))).toBe(entries[2]);
    expect(get("sync", [], source(64))).toBe(newest);
    expect(get("async", [], source(1))).not.toBe(entries[1]);
  });

  test("recreates a signature bucket when eviction removes its final entry", () => {
    const first = get("sync", ["solo"], source(0));
    const others = Array.from({ length: 63 }, (_, i) => get("sync", ["other"], source(i + 1)));

    // The next insertion evicts the only entry in the target bucket itself.
    const replacement = get("sync", ["solo"], source(64));
    expect(get("sync", ["solo"], source(64))).toBe(replacement);
    expect(get("sync", ["other"], source(1))).toBe(others[0]);
    expect(get("sync", ["solo"], source(0))).not.toBe(first);
    expect(get("sync", ["solo"], source(64))).toBe(replacement);
  });

  test("shares the entry limit across distinct signatures and reuses equal source strings", () => {
    const code = `${strict}return arguments[0];`;
    const entries = Array.from({ length: 64 }, (_, i) => get("sync", [`key${i}`], code));
    const equalCode = Array.from(code).join("");
    expect(get("sync", ["key0"], equalCode)).toBe(entries[0]);

    const newest = get("async", ["key64"], equalCode);
    expect(get("async", ["key64"], code)).toBe(newest);
    expect(get("sync", ["key0"], code)).toBe(entries[0]);
    expect(get("sync", ["key2"], code)).toBe(entries[2]);
    expect(get("sync", ["key1"], code)).not.toBe(entries[1]);
  });

  test("evicts multiple least recently used entries to respect the key byte budget", () => {
    const smallLength = 200 * 1024;
    const codes = Array.from({ length: 5 }, (_, i) => paddedSource(i, smallLength));
    const entries = codes.map((code) => get("sync", [], code));
    // Keep entry 0 most recent. The new key requires space from three old keys.
    expect(get("sync", [], codes[0])).toBe(entries[0]);
    const large = paddedSource(99, 600 * 1024);
    const latest = get("async", [], large);
    expect(get("sync", [], codes[0])).toBe(entries[0]);
    expect(get("sync", [], codes[4])).toBe(entries[4]);
    expect(get("async", [], large)).toBe(latest);
    expect(get("sync", [], codes[1])).not.toBe(entries[1]);
    expect(get("sync", [], codes[2])).not.toBe(entries[2]);
    expect(get("sync", [], codes[3])).not.toBe(entries[3]);
  });

  test("bypasses oversized sources and oversized complete keys without eviction", () => {
    const retained = get("sync", [], source(1));
    for (const length of [budget / 2 + 1, budget / 2]) {
      const code = paddedSource(2, length);
      const first = get("sync", [], code);
      const second = get("sync", [], code);
      expect(second).not.toBe(first);
      expect(first()).toBe(2);
      expect(second()).toBe(2);
    }
    expect(get("sync", [], source(1))).toBe(retained);
  });

  test("reuses non-strict sources, including observable function identity", () => {
    const code = "return arguments.callee;";
    const first = get("sync", [], code);
    const second = get("sync", [], code);
    expect(first()).toBe(first);
    expect(second()).toBe(second);
    expect(second).toBe(first);

    const valueCode = "return { value };";
    const withValue = get("sync", ["value"], valueCode);
    const reused = get("sync", ["value"], valueCode);
    expect(reused).toBe(withValue);
    const result = withValue("first");
    expect(result).toEqual({ value: "first" });
    expect(reused("second")).toEqual({ value: "second" });
    expect(reused("first")).not.toBe(result);
  });

  test("does not evict valid entries on construction errors", () => {
    const entries = Array.from({ length: 64 }, (_, i) => get("sync", [], source(i)));
    const invalid = `${strict}return ; }`;
    expect(() => get("sync", [], invalid)).toThrow(SyntaxError);
    expect(() => get("sync", [], invalid)).toThrow(SyntaxError);
    expect(get("sync", [], source(0))).toBe(entries[0]);
  });

  test("keeps a valid construction reusable after an execution error", () => {
    const code = `${strict}if (fail) throw new Error("execution"); return 42;`;
    const fn = get("sync", ["fail"], code);
    expect(() => fn(true)).toThrow("execution");
    expect(get("sync", ["fail"], code)).toBe(fn);
    expect(fn(false)).toBe(42);
  });
});
