import { describe, expect, test, vi } from "vitest";

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import ReactDOMServer from "react-dom/server";

import { MDXClient, MDXClientLazy, MDXProvider } from "../src/csr";
import { serialize } from "../src/csr/serialize.js";

import { ErrorBoundary } from "./ErrorBoundaryForTests.js";

describe("MDXClient", () => {
  test("works", async () => {
    const mdxSource = await serialize({
      source: "hi <Test name={bar} />",
      options: {
        scope: {
          bar: "ipikuka",
        },
      },
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const components = {
      Test: ({ name }: { name: string }) => <strong>{name}</strong>,
    };

    expect(
      ReactDOMServer.renderToStaticMarkup(<MDXClient components={components} {...mdxSource} />),
    ).toMatchInlineSnapshot(`"<p>hi <strong>ipikuka</strong></p>"`);
  });

  test("works with catchable errors", async () => {
    const mdxSource = await serialize({
      source: "import x from 'y'",
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const onError = ({ error }: { error: Error }) => {
      return <div>{error.message}</div>;
    };

    expect(() =>
      ReactDOMServer.renderToStaticMarkup(<MDXClient {...mdxSource} />),
    ).toThrowErrorMatchingInlineSnapshot(
      `[SyntaxError: await is only valid in async functions and the top level bodies of modules]`,
    );

    expect(
      ReactDOMServer.renderToStaticMarkup(<MDXClient {...mdxSource} onError={onError} />),
    ).toMatchInlineSnapshot(
      `"<div>await is only valid in async functions and the top level bodies of modules</div>"`,
    );
  });

  test("has problem working with uncatchable errors", async () => {
    const mdxSource = await serialize({
      source: "hi {bar}",
    });

    if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");

    const onError = ({ error }: { error: Error }) => {
      return <div>{error.message}</div>;
    };

    // throws error only during render
    expect(() =>
      ReactDOMServer.renderToStaticMarkup(<MDXClient {...mdxSource} />),
    ).toThrowErrorMatchingInlineSnapshot(`[ReferenceError: bar is not defined]`);

    // even the ErrorBoundary couldn't catch the error, don't know why?
    expect(() =>
      ReactDOMServer.renderToStaticMarkup(
        <ErrorBoundary
          fallback={<div data-testid="mdx-error">Something went wrong</div>}
          onError={(error) => {
            console.log(error);
          }}
        >
          <MDXClient {...mdxSource} onError={onError} />
        </ErrorBoundary>,
      ),
    ).toThrowErrorMatchingInlineSnapshot(`[ReferenceError: bar is not defined]`);
  });
});

async function compileSource(source: string): Promise<string> {
  const mdxSource = await serialize({ source });
  if ("error" in mdxSource) throw new Error("shouldn't have any MDX syntax error");
  return mdxSource.compiledSource;
}

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      Count: {count}
    </button>
  );
}

function PanelA() {
  return <span>panel A</span>;
}

function PanelB() {
  return <span>panel B</span>;
}

function ContextA() {
  return <span>context A</span>;
}

function ContextB() {
  return <span>context B</span>;
}

function ExecutionError({ error }: { error: Error }) {
  return <div data-testid="execution-error">{error.message}</div>;
}

function AlternateError({ error }: { error: Error }) {
  return <div data-testid="alternate-error">{error.message}</div>;
}

describe.each([
  { name: "MDXClient", Client: MDXClient },
  { name: "MDXClientLazy", Client: MDXClientLazy },
])("$name execution lifecycle", ({ Client }) => {
  test.each([undefined, false, true])(
    "preserves execution and child state across unrelated parent updates (disableRuntimeCache=%s)",
    async (disableRuntimeCache) => {
      const compiledSource = await compileSource(
        "export const execution = trackExecution()\n\n<Counter />",
      );
      const trackExecution = vi.fn(() => 1);
      const scope = { trackExecution };
      const frontmatter = { title: "stable" };
      const components = { Counter };
      const props = { compiledSource, scope, frontmatter, components, disableRuntimeCache };

      const { rerender } = render(
        <div data-testid="parent" data-revision="0">
          <Client {...props} />
        </div>,
      );

      const button = await screen.findByRole("button", { name: "Count: 0" });
      expect(trackExecution).toHaveBeenCalledTimes(1);
      fireEvent.click(button);
      expect(button).toHaveTextContent("Count: 1");
      expect(trackExecution).toHaveBeenCalledTimes(1);

      rerender(
        <div data-testid="parent" data-revision="1">
          <Client {...props} />
        </div>,
      );

      expect(screen.getByTestId("parent")).toHaveAttribute("data-revision", "1");
      expect(screen.getByRole("button", { name: "Count: 1" })).toBe(button);
      expect(trackExecution).toHaveBeenCalledTimes(1);
      fireEvent.click(button);
      expect(button).toHaveTextContent("Count: 2");
      expect(trackExecution).toHaveBeenCalledTimes(1);
    },
  );

  test("keeps working when a wrapper is added and removed", async () => {
    const result = await serialize({ source: "# Hi" });
    if ("error" in result) throw result.error;
    const wrapper = ({ children }: React.PropsWithChildren) => <main>{children}</main>;

    const { rerender } = render(<Client {...result} components={{}} />);
    expect(await screen.findByRole("heading")).toHaveTextContent("Hi");

    rerender(<Client {...result} components={{ wrapper }} />);
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("heading"));

    rerender(<Client {...result} components={{}} />);
    expect(screen.queryByRole("main")).toBeNull();
    expect(screen.getByRole("heading")).toHaveTextContent("Hi");
  });

  test("preserves child state when scope and frontmatter are omitted", async () => {
    const compiledSource = await compileSource("<Counter />");
    const components = { Counter };
    const { rerender } = render(
      <Client compiledSource={compiledSource} components={components} />,
    );
    const button = await screen.findByRole("button", { name: "Count: 0" });
    fireEvent.click(button);

    rerender(<Client compiledSource={compiledSource} components={components} />);

    expect(screen.getByRole("button", { name: "Count: 1" })).toBe(button);
  });

  test("re-executes for new scope references and reflects updated bindings", async () => {
    const compiledSource = await compileSource(
      'export const execution = trackExecution()\n\n<span data-testid="scope-value">{value}|{record.label}|{format()}|{typeof extra === "undefined" ? "-" : extra}</span>',
    );
    const trackExecution = vi.fn(() => 1);
    const scope = { trackExecution, value: 1, record: { label: "one" }, format: () => "first" };
    const { rerender } = render(<Client compiledSource={compiledSource} scope={scope} />);
    const output = await screen.findByTestId("scope-value");
    expect(output).toHaveTextContent("1|one|first|-");
    expect(trackExecution).toHaveBeenCalledTimes(1);

    const equivalent = { ...scope };
    rerender(<Client compiledSource={compiledSource} scope={equivalent} />);
    expect(trackExecution).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("1|one|first|-");

    const changedValue = { ...equivalent, value: 2 };
    rerender(<Client compiledSource={compiledSource} scope={changedValue} />);
    expect(trackExecution).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("2|one|first|-");

    const changedRecord = { ...changedValue, record: { label: "two" } };
    rerender(<Client compiledSource={compiledSource} scope={changedRecord} />);
    expect(trackExecution).toHaveBeenCalledTimes(4);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("2|two|first|-");

    const changedFunction = { ...changedRecord, format: () => "second" };
    rerender(<Client compiledSource={compiledSource} scope={changedFunction} />);
    expect(trackExecution).toHaveBeenCalledTimes(5);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("2|two|second|-");

    rerender(
      <Client compiledSource={compiledSource} scope={{ ...changedFunction, extra: "added" }} />,
    );
    expect(trackExecution).toHaveBeenCalledTimes(6);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("2|two|second|added");

    rerender(<Client compiledSource={compiledSource} scope={changedFunction} />);
    expect(trackExecution).toHaveBeenCalledTimes(7);
    expect(screen.getByTestId("scope-value")).toHaveTextContent("2|two|second|-");
  });

  test("re-executes for new frontmatter references including equivalent values", async () => {
    const compiledSource = await compileSource(
      'export const execution = trackExecution(frontmatter)\n\n<span data-testid="front-value">{frontmatter.title}|{frontmatter.nested.value}</span>',
    );
    const trackExecution = vi.fn((value: Record<string, unknown>) => value);
    const scope = { trackExecution };
    const frontmatter = { title: "one", nested: { value: 1 } };
    const { rerender } = render(
      <Client compiledSource={compiledSource} scope={scope} frontmatter={frontmatter} />,
    );
    expect(await screen.findByTestId("front-value")).toHaveTextContent("one|1");
    expect(trackExecution).toHaveBeenCalledTimes(1);
    expect(trackExecution.mock.calls[0]?.[0]).toBe(frontmatter);

    const equivalent = { ...frontmatter };
    rerender(<Client compiledSource={compiledSource} scope={scope} frontmatter={equivalent} />);
    expect(trackExecution).toHaveBeenCalledTimes(2);
    expect(trackExecution.mock.calls[1]?.[0]).toBe(equivalent);
    expect(screen.getByTestId("front-value")).toHaveTextContent("one|1");

    const changedTitle = { ...equivalent, title: "two" };
    rerender(
      <Client compiledSource={compiledSource} scope={scope} frontmatter={changedTitle} />,
    );
    expect(trackExecution).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("front-value")).toHaveTextContent("two|1");

    const changedNested = { ...changedTitle, nested: { value: 2 } };
    rerender(
      <Client compiledSource={compiledSource} scope={scope} frontmatter={changedNested} />,
    );
    expect(trackExecution).toHaveBeenCalledTimes(4);
    expect(screen.getByTestId("front-value")).toHaveTextContent("two|2");
  });

  test("updates component mappings and parent context without re-execution", async () => {
    const compiledSource = await compileSource(
      "export const execution = trackExecution()\n\n*context*\n\n<Panel />",
    );
    const trackExecution = vi.fn(() => 1);
    const scope = { trackExecution };
    const componentsA = { Panel: PanelA };
    const componentsB = { Panel: PanelB };
    const contextA = { em: ContextA };
    const contextB = { em: ContextB };
    const props = { compiledSource, scope };
    const { rerender } = render(
      <MDXProvider components={contextA}>
        <Client {...props} components={componentsA} onError={ExecutionError} />
      </MDXProvider>,
    );

    expect(await screen.findByText("panel A")).toBeInTheDocument();
    expect(screen.getByText("context A")).toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(1);

    rerender(
      <MDXProvider components={contextA}>
        <Client {...props} components={componentsB} onError={ExecutionError} />
      </MDXProvider>,
    );
    expect(screen.getByText("panel B")).toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(1);

    rerender(
      <MDXProvider components={contextB}>
        <Client {...props} components={componentsB} onError={ExecutionError} />
      </MDXProvider>,
    );
    expect(screen.getByText("context B")).toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(1);

    rerender(
      <MDXProvider components={contextB}>
        <Client
          {...props}
          components={componentsB}
          disableParentContext
          onError={ExecutionError}
        />
      </MDXProvider>,
    );
    expect(screen.getByText("context").tagName).toBe("EM");
    expect(screen.getByText("panel B")).toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(1);

    rerender(
      <MDXProvider components={contextB}>
        <Client
          {...props}
          components={componentsB}
          disableParentContext
          onError={AlternateError}
        />
      </MDXProvider>,
    );
    expect(trackExecution).toHaveBeenCalledTimes(1);
  });

  test("replaces the compiled source and recovers from execution errors", async () => {
    const firstSource = await compileSource(
      "export const execution = trackExecution()\n\nfirst",
    );
    const secondSource = await compileSource(
      "export const execution = trackExecution()\n\nsecond",
    );
    const trackExecution = vi.fn(() => 1);
    const scope = { trackExecution };
    const { rerender } = render(
      <Client compiledSource={firstSource} scope={scope} onError={ExecutionError} />,
    );
    expect(await screen.findByText("first")).toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(1);

    rerender(<Client compiledSource={secondSource} scope={scope} onError={ExecutionError} />);
    expect(screen.getByText("second")).toBeInTheDocument();
    expect(screen.queryByText("first")).not.toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(2);

    const invalidSource = 'trackExecution(); throw new Error("expected execution error");';
    rerender(<Client compiledSource={invalidSource} scope={scope} onError={ExecutionError} />);
    expect(screen.getByTestId("execution-error")).toHaveTextContent("expected execution error");
    expect(trackExecution).toHaveBeenCalledTimes(3);

    rerender(<Client compiledSource={invalidSource} scope={scope} onError={AlternateError} />);
    expect(screen.getByTestId("alternate-error")).toHaveTextContent("expected execution error");
    expect(trackExecution).toHaveBeenCalledTimes(3);

    rerender(<Client compiledSource={firstSource} scope={scope} onError={ExecutionError} />);
    expect(screen.getByText("first")).toBeInTheDocument();
    expect(screen.queryByTestId("execution-error")).not.toBeInTheDocument();
    expect(screen.queryByTestId("alternate-error")).not.toBeInTheDocument();
    expect(trackExecution).toHaveBeenCalledTimes(4);
  });
});

test("MDXClient preserves the empty fallback for a falsy thrown value", () => {
  expect(
    ReactDOMServer.renderToStaticMarkup(<MDXClient compiledSource="throw undefined;" />),
  ).toBe('<div class="mdx-empty"></div>');
});
