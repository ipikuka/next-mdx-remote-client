import { vi, describe, expect, test } from "vitest";

import type { ComponentProps } from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import ReactDOMServer from "react-dom/server";

import { hydrateLazy, MDXClientLazy, type HydrateProps, type MDXComponents } from "../src/csr";
import { serialize } from "../src/csr/serialize.js";

import { ErrorBoundary } from "./ErrorBoundaryForTests.js";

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
  test("uses the latest execution inputs before and after idle without exposing early exports", async () => {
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
    const callbacks: IdleRequestCallback[] = [];
    const requestIdle = vi
      .spyOn(window, "requestIdleCallback")
      .mockImplementation((callback) => {
        callbacks.push(callback);
        return callbacks.length;
      });
    const cancelIdle = vi.spyOn(window, "cancelIdleCallback").mockImplementation(() => {});
    const { result, rerender, unmount } = renderHook(
      (props: HydrateProps) => hydrateLazy(props),
      {
        initialProps,
      },
    );

    try {
      expect(result.current.mod).toEqual({});
      expect(result.current.error).toBeUndefined();
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe("<div></div>");

      const nextProps = {
        ...initialProps,
        scope: { trackExecution, name: "second" },
        frontmatter: { title: "two" },
      };
      rerender(nextProps);
      expect(result.current.mod).toEqual({});
      expect(requestIdle).toHaveBeenCalledTimes(1);
      expect(callbacks).toHaveLength(1);

      act(() => callbacks[0]({ didTimeout: false, timeRemaining: () => 50 }));

      expect(result.current.mod).toEqual({ execution: 1, title: "two", value: "second" });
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
      expect(result.current.mod).toEqual({ execution: 1, title: "three", value: "second" });
      expect(trackExecution).toHaveBeenCalledTimes(executions + 1);
      expect(ReactDOMServer.renderToStaticMarkup(result.current.content)).toBe(
        "<div><p>My second three</p></div>",
      );
    } finally {
      unmount();
      requestIdle.mockRestore();
      cancelIdle.mockRestore();
    }
  });

  test("keeps execution errors hidden until idle and preserves the direct fallback markup", async () => {
    const { result, rerender } = renderHook((props: HydrateProps) => hydrateLazy(props), {
      initialProps: {
        compiledSource: 'throw new Error("direct lazy failure");',
        components: {},
      },
    });

    expect(result.current.error).toBeUndefined();
    expect(result.current.mod).toEqual({});

    await waitFor(() => expect(result.current.error?.message).toBe("direct lazy failure"));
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
  });
});
