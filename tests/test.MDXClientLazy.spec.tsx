import { vi, describe, expect, test } from "vitest";

import { StrictMode, type ComponentProps } from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import ReactDOMServer from "react-dom/server";

import { hydrateLazy, MDXClientLazy, type HydrateProps, type MDXComponents } from "../src/csr";
import { serialize } from "../src/csr/serialize.js";

import { ErrorBoundary } from "./ErrorBoundaryForTests.js";

// The native idle APIs may be absent in jsdom. Install test-local mocks explicitly.
function mockIdleCallbacks() {
  const callbacks: IdleRequestCallback[] = [];
  const requestIdle = vi.fn((callback: IdleRequestCallback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  const cancelIdle = vi.fn<(handle: number) => void>();
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", cancelIdle);
  return { callbacks, requestIdle, cancelIdle };
}

describe("MDXClientLazy", () => {
  const ErrorComponent = ({ error }: { error: Error }) => {
    return <div data-testid="mdx-error">{error.message}</div>;
  };

  const mdxComponents = {
    Test: ({ name }: { name: string }) => <strong>{name}</strong>,
    wrapper: (props: ComponentProps<"div"> & { components: MDXComponents }) => {
      const { components, children, ...rest } = props; // eslint-disable-line @typescript-eslint/no-unused-vars
      return (
        <div data-testid="mdx-layout" {...rest}>
          {children}
        </div>
      );
    },
  };

  test("works as expected", async () => {
    const mdxSource = await serialize({
      source: "hi <Test name={bar} />",
      options: {
        scope: {
          bar: "ipikuka",
        },
      },
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    render(
      <MDXClientLazy components={mdxComponents} {...mdxSource} onError={ErrorComponent} />,
    );

    await waitFor(() => {
      const layoutDiv = screen.queryByTestId("mdx-layout");
      expect(layoutDiv?.innerHTML).toContain("<p>hi <strong>ipikuka</strong></p>");
    });
  });

  test("works with catchable errors", async () => {
    const mdxSource = await serialize({
      source: "import x from 'y'",
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    render(
      <MDXClientLazy components={mdxComponents} {...mdxSource} onError={ErrorComponent} />,
    );

    const errorDiv = await screen.findByTestId("mdx-error", {}, { timeout: 2000 });

    expect(errorDiv).toMatchInlineSnapshot(`
      <div
        data-testid="mdx-error"
      >
        await is only valid in async functions and the top level bodies of modules
      </div>
    `);
  });

  test("uncatchable runtime error", async () => {
    const mdxSource = await serialize({
      source: "hi {bar}",
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const onError = vi.fn();

    render(
      <ErrorBoundary
        fallback={<div data-testid="mdx-error">Something went wrong</div>}
        onError={onError}
      >
        <MDXClientLazy components={mdxComponents} {...mdxSource} onError={ErrorComponent} />
      </ErrorBoundary>,
    );

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "ReferenceError",
          message: expect.stringContaining("bar is not defined"),
        }),
        expect.objectContaining({
          componentStack: expect.stringContaining("_createMdxContent"),
        }),
      ),
    );

    const errorDiv = await screen.findByTestId("mdx-error");
    expect(errorDiv).toHaveTextContent("Something went wrong");

    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});

describe("hydrateLazy execution lifecycle", () => {
  test("uses the latest execution inputs before and after idle without executing early or exposing early exports", async () => {
    const mdxSource = await serialize({
      source:
        "export const execution = trackExecution()\nexport const title = frontmatter.title\nexport const value = name\n\nMy {name} {frontmatter.title}",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn(() => 1);
    const initialProps: HydrateProps = {
      compiledSource: mdxSource.compiledSource,
      scope: { trackExecution, name: "first" },
      frontmatter: { title: "one" },
    };
    const { callbacks, requestIdle } = mockIdleCallbacks();
    const { result, rerender, unmount } = renderHook(
      (props: HydrateProps) => hydrateLazy(props),
      {
        initialProps,
      },
    );

    try {
      expect(result.current.mod).toEqual({});
      expect(result.current.error).toBeUndefined();
      expect(trackExecution).not.toHaveBeenCalled();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe("<div></div>");

      const nextProps = {
        ...initialProps,
        scope: { trackExecution, name: "second" },
        frontmatter: { title: "two" },
      };
      rerender(nextProps);
      expect(result.current.mod).toEqual({});
      expect(result.current.error).toBeUndefined();
      expect(trackExecution).not.toHaveBeenCalled();
      expect(requestIdle).toHaveBeenCalledTimes(1);
      expect(callbacks).toHaveLength(1);

      act(() => callbacks[0]({ didTimeout: false, timeRemaining: () => 50 }));

      expect(trackExecution).toHaveBeenCalledTimes(1);
      expect(result.current.mod).toEqual({
        default: expect.any(Function),
        execution: 1,
        title: "two",
        value: "second",
      });
      expect(result.current.error).toBeUndefined();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>My second two</p></div>",
      );
      const mod = result.current.mod;
      const executions = trackExecution.mock.calls.length;
      rerender({ ...nextProps, components: {} });
      expect(result.current.mod).toBe(mod);
      expect(trackExecution).toHaveBeenCalledTimes(executions);

      rerender({ ...nextProps, frontmatter: { title: "three" } });
      expect(result.current.mod).toEqual({
        default: expect.any(Function),
        execution: 1,
        title: "three",
        value: "second",
      });
      expect(trackExecution).toHaveBeenCalledTimes(executions + 1);
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>My second three</p></div>",
      );
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  });

  test("cancels pending idle hydration when unmounted before the first execution", async () => {
    const mdxSource = await serialize({
      source: "export const execution = trackExecution()\n\nMy {name}",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn(() => 1);
    const { callbacks, cancelIdle } = mockIdleCallbacks();

    const { result, unmount } = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: {
        compiledSource: mdxSource.compiledSource,
        scope: { trackExecution, name: "first" },
        frontmatter: {},
      },
    });

    try {
      expect(trackExecution).not.toHaveBeenCalled();
      expect(result.current.mod).toEqual({});
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe("<div></div>");

      unmount();
      expect(cancelIdle).toHaveBeenCalledTimes(1);
      expect(cancelIdle).toHaveBeenCalledWith(1);
      expect(trackExecution).not.toHaveBeenCalled();
      expect(callbacks).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("keeps execution errors hidden until idle and preserves the direct fallback markup", async () => {
    const { callbacks } = mockIdleCallbacks();

    const trackExecution = vi.fn();
    const initialProps: HydrateProps = {
      compiledSource: 'trackExecution(); throw new Error("direct lazy failure");',
      scope: { trackExecution },
      components: {},
    };
    const { result, rerender, unmount } = renderHook(
      (props: HydrateProps) => hydrateLazy(props),
      {
        initialProps,
      },
    );

    try {
      expect(result.current.error).toBeUndefined();
      expect(result.current.mod).toEqual({});
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe("<div></div>");

      expect(trackExecution).not.toHaveBeenCalled();
      act(() => callbacks[0]({ didTimeout: false, timeRemaining: () => 50 }));
      expect(trackExecution).toHaveBeenCalledTimes(1);
      expect(result.current.error?.message).toBe("direct lazy failure");
      expect(result.current.mod).toEqual({});
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        '<div><div class="mdx-empty"></div></div>',
      );

      const mdxSource = await serialize({ source: "recovered" });
      if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");
      rerender({ ...mdxSource, components: {} });
      expect(result.current.error).toBeUndefined();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>recovered</p></div>",
      );
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  });

  test("executes only the latest compiled source when the source changes before idle", async () => {
    const first = await serialize({
      source: 'export const execution = trackExecution("first")\n\nFirst source',
    });
    const second = await serialize({
      source: 'export const execution = trackExecution("second")\n\nSecond source',
    });
    if ("error" in first || "error" in second) {
      throw new Error("shouldn't have any MDX syntax error");
    }

    const trackExecution = vi.fn((value: string) => value);
    const initialProps: HydrateProps = {
      compiledSource: first.compiledSource,
      scope: { trackExecution },
    };
    const { callbacks, requestIdle } = mockIdleCallbacks();
    const { result, rerender, unmount } = renderHook(
      (props: HydrateProps) => hydrateLazy(props),
      {
        initialProps,
      },
    );

    try {
      expect(trackExecution).not.toHaveBeenCalled();
      rerender({ ...initialProps, compiledSource: second.compiledSource });
      expect(trackExecution).not.toHaveBeenCalled();
      expect(result.current.mod).toEqual({});
      expect(result.current.error).toBeUndefined();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe("<div></div>");
      expect(requestIdle).toHaveBeenCalledTimes(1);
      expect(callbacks).toHaveLength(1);

      act(() => callbacks[0]({ didTimeout: false, timeRemaining: () => 50 }));

      expect(trackExecution.mock.calls).toEqual([["second"]]);
      expect(result.current.mod).toEqual({
        default: expect.any(Function),
        execution: "second",
      });
      expect(result.current.error).toBeUndefined();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>Second source</p></div>",
      );
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  });

  test("keeps lazy execution and idle readiness independent for each instance", async () => {
    const mdxSource = await serialize({
      source: "export const execution = trackExecution(name)\n\nMy {name}",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn((value: string) => value);
    const firstProps: HydrateProps = {
      compiledSource: mdxSource.compiledSource,
      scope: { trackExecution, name: "first" },
    };
    const secondProps: HydrateProps = {
      compiledSource: mdxSource.compiledSource,
      scope: { trackExecution, name: "second" },
    };
    const { callbacks, requestIdle } = mockIdleCallbacks();
    const first = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: firstProps,
    });
    const second = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: secondProps,
    });

    try {
      expect(trackExecution).not.toHaveBeenCalled();
      expect(callbacks).toHaveLength(2);
      expect(first.result.current.mod).toEqual({});
      expect(second.result.current.mod).toEqual({});

      act(() => callbacks[0]({ didTimeout: false, timeRemaining: () => 50 }));

      expect(trackExecution.mock.calls).toEqual([["first"]]);
      expect(first.result.current.mod).toEqual({
        default: expect.any(Function),
        execution: "first",
      });
      expect(second.result.current.mod).toEqual({});
      expect(ReactDOMServer.renderToStaticMarkup(second.result.current.content)).toBe(
        "<div></div>",
      );

      act(() => callbacks[1]({ didTimeout: false, timeRemaining: () => 50 }));

      expect(trackExecution.mock.calls).toEqual([["first"], ["second"]]);
      expect(first.result.current.mod).toEqual({
        default: expect.any(Function),
        execution: "first",
      });
      expect(second.result.current.mod).toEqual({
        default: expect.any(Function),
        execution: "second",
      });
      expect(ReactDOMServer.renderToStaticMarkup(first.result.current.content)).toBe(
        "<div><p>My first</p></div>",
      );
      expect(ReactDOMServer.renderToStaticMarkup(second.result.current.content)).toBe(
        "<div><p>My second</p></div>",
      );
      expect(requestIdle).toHaveBeenCalledTimes(2);
    } finally {
      first.unmount();
      second.unmount();
      vi.unstubAllGlobals();
    }
  });
});

describe("lazy hydration scheduling", () => {
  test("cancels the first idle request during StrictMode effect replay", async () => {
    const mdxSource = await serialize({
      source: "export const execution = trackExecution()\n\nStrict content",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn(() => 1);
    const { callbacks, requestIdle, cancelIdle } = mockIdleCallbacks();
    const props: HydrateProps = { ...mdxSource, scope: { trackExecution } };
    const { result, unmount } = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: props,
      wrapper: StrictMode,
    });

    try {
      expect(requestIdle).toHaveBeenCalledTimes(2);
      expect(cancelIdle.mock.calls).toEqual([[1]]);
      expect(trackExecution).not.toHaveBeenCalled();
      expect(result.current.mod).toEqual({});

      act(() => callbacks[1]({ didTimeout: false, timeRemaining: () => 50 }));

      // StrictMode may invoke the memo calculation more than once in development.
      expect(trackExecution).toHaveBeenCalled();
      expect(result.current.mod).toEqual({ default: expect.any(Function), execution: 1 });
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>Strict content</p></div>",
      );
      unmount();
      expect(cancelIdle.mock.calls).toEqual([[1], [2]]);
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  });

  test("uses the timer fallback without installing global idle APIs", async () => {
    const mdxSource = await serialize({
      source: "export const execution = trackExecution()\n\nFallback content",
    });
    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const trackExecution = vi.fn(() => 1);
    const props: HydrateProps = { ...mdxSource, scope: { trackExecution } };
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.stubGlobal("cancelIdleCallback", undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const first = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: props,
    });
    const second = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: props,
    });

    try {
      expect(trackExecution).not.toHaveBeenCalled();
      expect(first.result.current.mod).toEqual({});
      expect(second.result.current.mod).toEqual({});
      first.unmount();

      act(() => {
        vi.advanceTimersByTime(1);
      });

      expect(trackExecution).toHaveBeenCalledTimes(1);
      expect(second.result.current.mod).toEqual({
        default: expect.any(Function),
        execution: 1,
      });
      expect(ReactDOMServer.renderToStaticMarkup(second.result.current.content)).toBe(
        "<div><p>Fallback content</p></div>",
      );
      expect(window.requestIdleCallback).toBeUndefined();
      expect(window.cancelIdleCallback).toBeUndefined();
    } finally {
      first.unmount();
      second.unmount();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
