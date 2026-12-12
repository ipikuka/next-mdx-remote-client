// @vitest-environment node

import { describe, expect, test, vi } from "vitest";
import { createElement } from "react";
import ReactDOMServer from "react-dom/server";
import { VFile } from "vfile";

import { compile } from "../src/lib/compile.js";
import { runSync, runAsync } from "../src/lib/run.js";

// Filter out unrelated constructions by the runtime and test harness.
function constructionsFor(calls: Array<Parameters<typeof Reflect.construct>>, code: string) {
  return calls.filter(([, args]) => Array.from(args).at(-1) === code);
}

describe("cached MDX function execution", () => {
  test("reuses actual compiled MDX while preserving scope, exports and Content isolation", async () => {
    const { compiledSource } = await compile(
      new VFile(
        "export const payload = { value, title: frontmatter.title }\n" +
          "export const execution = trackExecution(value)\n\n" +
          "# My {value} {frontmatter.title}",
      ),
    );
    const code = String(compiledSource);
    expect(code.startsWith('"use strict";')).toBe(true);
    const trackExecution = vi.fn((value: string) => value);
    const spy = vi.spyOn(Reflect, "construct");
    try {
      const first = runSync(code, {
        frontmatter: { title: "one" },
        scope: { value: "Alice", trackExecution },
      });
      const second = runSync(code, {
        frontmatter: { title: "two" },
        scope: { value: "Bob", trackExecution },
      });
      const third = runSync(code, {
        frontmatter: { title: "one" },
        scope: { value: "Alice", trackExecution },
      });

      expect(constructionsFor(spy.mock.calls, code)).toHaveLength(1);
      expect(trackExecution.mock.calls).toEqual([["Alice"], ["Bob"], ["Alice"]]);
      expect(first.Content).not.toBe(second.Content);
      expect(first.Content).not.toBe(third.Content);
      expect(first.mod).not.toBe(second.mod);
      expect(first.mod.payload).not.toBe(third.mod.payload);
      expect(first.mod.payload).toEqual({ value: "Alice", title: "one" });
      expect(second.mod.payload).toEqual({ value: "Bob", title: "two" });
      Object.assign(first.mod.payload as object, { value: "changed" });
      expect(third.mod.payload).toEqual({ value: "Alice", title: "one" });
      expect(ReactDOMServer.renderToStaticMarkup(createElement(first.Content))).toBe(
        "<h1>My Alice one</h1>",
      );
      expect(ReactDOMServer.renderToStaticMarkup(createElement(second.Content))).toBe(
        "<h1>My Bob two</h1>",
      );
    } finally {
      spy.mockRestore();
    }
  });

  test("uses each request's parameter values and runtime options for concurrent async execution", async () => {
    const code = `"use strict";
      const result = await gate();
      return {
        default: () => runMdxOptions.jsx("p", { children: value }),
        payload: { result, value, title: frontmatter.title },
        baseUrl: runMdxOptions.baseUrl,
        components: runMdxOptions.useMDXComponents()
      };`;
    const releases: Array<() => void> = [];
    const makeGate = (value: string) => () =>
      new Promise<string>((resolve) => releases.push(() => resolve(value)));
    const spy = vi.spyOn(Reflect, "construct");
    try {
      const pending = ["Alice", "Bob", "Carol"].map((value) =>
        runAsync(code, {
          frontmatter: { title: `title ${value}` },
          scope: { value, gate: makeGate(value) },
          mdxOptions: {
            baseUrl: `https://example.com/${value}/`,
            useMDXComponents: () => ({ h1: "h2" }),
          },
        }),
      );
      expect(releases).toHaveLength(3);
      expect(constructionsFor(spy.mock.calls, code)).toHaveLength(1);
      // Resolve in reverse order to exercise overlapping invocations.
      for (const release of releases.reverse()) release();
      const results = await Promise.all(pending);
      for (const [i, value] of ["Alice", "Bob", "Carol"].entries()) {
        expect(results[i].mod).toEqual({
          default: results[i].Content,
          payload: { result: value, value, title: `title ${value}` },
          baseUrl: `https://example.com/${value}/`,
          components: { h1: "h2" },
        });
        expect(ReactDOMServer.renderToStaticMarkup(createElement(results[i].Content))).toBe(
          `<p>${value}</p>`,
        );
      }
      expect(new Set(results.map((result) => result.Content)).size).toBe(3);
      expect(new Set(results.map((result) => result.mod)).size).toBe(3);
      expect(new Set(results.map((result) => result.mod.payload)).size).toBe(3);
    } finally {
      spy.mockRestore();
    }
  });

  test("preserves parameter order and key changes, and never reuses the wrong signature", () => {
    const code = `"use strict";
      return { default: () => null, values: Array.from(arguments).slice(2) };`;
    const frontmatter = {};
    const first = runSync(code, { frontmatter, scope: { a: 1, b: 2 } });
    const reordered = runSync(code, { frontmatter, scope: { b: 3, a: 4 } });
    const reduced = runSync(code, { frontmatter, scope: { a: 5 } });
    const expanded = runSync(code, { frontmatter, scope: { a: 6, b: 7, c: 8 } });
    expect(first.mod.values).toEqual([1, 2]);
    expect(reordered.mod.values).toEqual([3, 4]);
    expect(reduced.mod.values).toEqual([5]);
    expect(expanded.mod.values).toEqual([6, 7, 8]);
    expect(runSync(code, { frontmatter, scope: { a: 9, b: 10 } }).mod.values).toEqual([9, 10]);
  });

  test("reuses construction after sync execution errors and async rejections", async () => {
    const code = `"use strict";
      if (fail) throw new Error("execution failed");
      return { default: () => null, value };`;
    const spy = vi.spyOn(Reflect, "construct");
    try {
      const bad = { frontmatter: {}, scope: { fail: true, value: 0 } };
      const good = { frontmatter: {}, scope: { fail: false, value: 42 } };
      expect(() => runSync(code, bad)).toThrow("execution failed");
      const sync = runSync(code, good);
      expect(sync.mod).toEqual({ default: sync.Content, value: 42 });
      await expect(runAsync(code, bad)).rejects.toThrow("execution failed");
      const asyncResult = await runAsync(code, good);
      expect(asyncResult.mod).toEqual({ default: asyncResult.Content, value: 42 });
      expect(constructionsFor(spy.mock.calls, code)).toHaveLength(2);
    } finally {
      spy.mockRestore();
    }
  });
});
