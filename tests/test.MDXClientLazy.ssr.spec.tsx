// @vitest-environment node

import { describe, expect, test, vi } from "vitest";
import ReactDOMServer from "react-dom/server";

import { hydrateLazy, MDXClientLazy, type HydrateProps } from "../src/csr";
import { serialize } from "../src/csr/serialize.js";

describe("lazy hydration on the server", () => {
  test("executes immediately and exposes exports while preserving the SSR wrapper", async () => {
    expect(typeof window).toBe("undefined");

    const mdxSource = await serialize({
      source: "export const execution = trackExecution(name)\n\nMy {name}",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn((value: string) => value);
    const props: HydrateProps = {
      compiledSource: mdxSource.compiledSource,
      scope: { trackExecution, name: "server" },
    };

    function DirectLazy(props: HydrateProps) {
      const { content, mod, error } = hydrateLazy(props);
      expect(mod).toEqual({ default: expect.any(Function), execution: "server" });
      expect(error).toBeUndefined();
      return content;
    }

    expect(trackExecution).not.toHaveBeenCalled();
    expect(ReactDOMServer.renderToStaticMarkup(<DirectLazy {...props} />)).toBe(
      "<div><p>My server</p></div>",
    );
    expect(trackExecution.mock.calls).toEqual([["server"]]);

    expect(ReactDOMServer.renderToStaticMarkup(<MDXClientLazy {...props} />)).toBe(
      "<div><p>My server</p></div>",
    );
    expect(trackExecution.mock.calls).toEqual([["server"], ["server"]]);
  });
});
