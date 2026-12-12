import { describe, expect, test } from "vitest";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { VFile } from "vfile";

import { compile } from "../src/lib/compile.js";
import { runAsync } from "../src/lib/run.js";

// Run with the existing ESM / vmThreads suite, not the forks suite.
describe("cached MDX ESM execution", () => {
  test("uses the current baseUrl for imports and import.meta.url on every invocation", async () => {
    const { compiledSource } = await compile(
      new VFile(
        'import { number } from "./data.js"\n' +
          "export const answer = number\n" +
          "export const location = import.meta.url\n\n" +
          "My {name}",
      ),
    );
    const code = String(compiledSource);
    // Resolve local fixtures to file URLs, independently of Vite's asset URL transform.
    const firstBase = pathToFileURL(resolve("tests/context/first.mdx")).href;
    const secondBase = pathToFileURL(resolve("tests/context/second.mdx")).href;
    const options = { frontmatter: {}, scope: { name: "Alice" } };
    const first = await runAsync(code, { ...options, mdxOptions: { baseUrl: firstBase } });
    // A failed invocation must not cache the error or reuse an earlier baseUrl.
    await expect(runAsync(code, options)).rejects.toThrow("Unexpected missing");
    const second = await runAsync(code, {
      ...options,
      scope: { name: "Bob" },
      mdxOptions: { baseUrl: secondBase },
    });
    expect(first.mod).toEqual({ default: first.Content, answer: 3.14, location: firstBase });
    expect(second.mod).toEqual({ default: second.Content, answer: 3.14, location: secondBase });
    expect(first.Content).not.toBe(second.Content);
    expect(first.mod).not.toBe(second.mod);
  });
});
