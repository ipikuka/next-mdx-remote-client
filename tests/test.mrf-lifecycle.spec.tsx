/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { expect, it, vi } from "vitest";

import * as heading from "./context/module-namespace.js";
import { hydrate, MDXClient, MDXClientLazy } from "../src/csr/index.js";
import type { ModuleNamespace } from "../src/csr/index.js";
import { serialize } from "../src/csr/serialize.js";
import { evaluate } from "../src/rsc/index.js";

it("reuses one async construction across overlapping RSC registries and honors cache opt-out", async () => {
  const source = `
import * as before from "pkg";
export const ticket = await pauseRegistry();
import * as after from "pkg";
export { before, after };
`;
  const left = Promise.withResolvers<string>();
  const right = Promise.withResolvers<string>();
  const pauseLeft = vi.fn(() => left.promise);
  const pauseRight = vi.fn(() => right.promise);
  const spy = vi.spyOn(Reflect, "construct");
  const constructions = () =>
    spy.mock.calls.filter(([, args]) => {
      const code = Array.from(args).at(-1);
      return typeof code === "string" && code.includes("await pauseRegistry()");
    });

  try {
    const first = evaluate({
      source,
      options: {
        enableModuleResolution: true,
        modules: { pkg: heading },
        scope: { pauseRegistry: pauseLeft },
      },
    });
    const second = evaluate({
      source,
      options: {
        enableModuleResolution: true,
        modules: { pkg: jsxRuntime },
        scope: { pauseRegistry: pauseRight },
      },
    });
    await vi.waitFor(() => {
      expect(pauseLeft).toHaveBeenCalledOnce();
      expect(pauseRight).toHaveBeenCalledOnce();
    });
    expect(constructions()).toHaveLength(1);

    right.resolve("right");
    const rightResult = await second;
    expect(rightResult.error).toBeUndefined();
    expect(rightResult.mod.before).toBe(jsxRuntime);
    expect(rightResult.mod.after).toBe(jsxRuntime);
    expect(rightResult.mod.ticket).toBe("right");

    left.resolve("left");
    const leftResult = await first;
    expect(leftResult.error).toBeUndefined();
    expect(leftResult.mod.before).toBe(heading);
    expect(leftResult.mod.after).toBe(heading);
    expect(leftResult.mod.ticket).toBe("left");

    const bypassed = await evaluate({
      source,
      options: {
        enableModuleResolution: true,
        modules: { pkg: heading },
        scope: { pauseRegistry: pauseLeft },
        disableRuntimeCache: true,
      },
    });
    expect(bypassed.error).toBeUndefined();
    expect(bypassed.mod.after).toBe(heading);
    expect(constructions()).toHaveLength(2);
  } finally {
    left.resolve("left");
    right.resolve("right");
    spy.mockRestore();
  }
});

it("reuses a sync construction after a registry getter throws and evaluates each lookup afresh", async () => {
  const artifact = await serialize({
    source: 'import * as pkg from "cached-registry";\nexport const marker = { pkg };',
    options: { enableModuleResolution: true },
  });
  if ("error" in artifact) throw artifact.error;
  const failure = new Error("registry getter failed");
  const lookup = vi
    .fn<() => ModuleNamespace>()
    .mockImplementationOnce(() => {
      throw failure;
    })
    .mockReturnValueOnce(heading)
    .mockReturnValueOnce(jsxRuntime);
  const modules = {
    get ["cached-registry"]() {
      return lookup();
    },
  };
  const spy = vi.spyOn(Reflect, "construct");

  try {
    const failed = hydrate({ ...artifact, modules });
    expect(failed.error).toBe(failure);
    expect(failed.mod).toEqual({});
    const first = hydrate({ ...artifact, modules });
    const second = hydrate({ ...artifact, modules });
    expect(first.error).toBeUndefined();
    expect(second.error).toBeUndefined();
    expect(first.mod.marker).not.toBe(second.mod.marker);
    expect((first.mod.marker as { pkg: ModuleNamespace }).pkg).toBe(heading);
    expect((second.mod.marker as { pkg: ModuleNamespace }).pkg).toBe(jsxRuntime);
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(
      spy.mock.calls.filter(([, args]) => Array.from(args).at(-1) === artifact.compiledSource),
    ).toHaveLength(1);
  } finally {
    spy.mockRestore();
  }
});

it("preserves eager client state on unrelated renders and reexecutes on a registry change", async () => {
  const observe = vi.fn((pkg: ModuleNamespace) => (pkg === heading ? "first" : "second"));
  const source =
    'import * as pkg from "pkg";\nexport const label = observe(pkg);\n\n<Counter label={label} />';
  const serialized = await serialize({
    source,
    options: { enableModuleResolution: true, scope: { observe } },
  });
  if ("error" in serialized) throw serialized.error;

  function Counter({ label }: { label: string }) {
    const [count, setCount] = useState(0);
    return (
      <button onClick={() => setCount(count + 1)}>
        {label} {count}
      </button>
    );
  }

  const components = { Counter };
  const first = { pkg: heading };
  const second = { pkg: jsxRuntime };
  const view = render(
    <section data-revision="1">
      <MDXClient {...serialized} components={components} modules={first} />
    </section>,
  );
  const button = screen.getByRole("button", { name: "first 0" });
  fireEvent.click(button);
  view.rerender(
    <section data-revision="2">
      <MDXClient {...serialized} components={components} modules={first} />
    </section>,
  );
  expect(screen.getByRole("button", { name: "first 1" })).toBe(button);
  expect(observe).toHaveBeenCalledOnce();

  view.rerender(
    <section data-revision="3">
      <MDXClient {...serialized} components={components} modules={second} />
    </section>,
  );
  expect(screen.getByRole("button", { name: "second 0" })).toBeInTheDocument();
  expect(observe).toHaveBeenCalledTimes(2);
  expect(observe.mock.calls[0][0]).toBe(heading);
  expect(observe.mock.calls[1][0]).toBe(jsxRuntime);
});

it("uses the latest lazy registry at idle and handles registry errors and recovery after idle", async () => {
  const observe = vi.fn((pkg: ModuleNamespace) =>
    pkg === heading ? "heading" : "jsx-runtime",
  );
  const source =
    'import * as pkg from "pkg";\nexport const label = observe(pkg);\n\n<p>{label}</p>';
  const serialized = await serialize({
    source,
    options: { enableModuleResolution: true, scope: { observe } },
  });
  if ("error" in serialized) throw serialized.error;

  const requestIdle = vi.fn<(callback: IdleRequestCallback) => number>(() => 1);
  const firstLookup = vi.fn(() => heading);
  const latestLookup = vi.fn(() => jsxRuntime);
  const first = {
    get pkg() {
      return firstLookup();
    },
  };
  const latest = {
    get pkg() {
      return latestLookup();
    },
  };
  vi.stubGlobal("requestIdleCallback", requestIdle);
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  function ErrorMessage({ error }: { error: Error }) {
    return <div role="alert">{error.message}</div>;
  }

  try {
    const view = render(
      <MDXClientLazy {...serialized} modules={first} onError={ErrorMessage} />,
    );
    view.rerender(<MDXClientLazy {...serialized} modules={latest} onError={ErrorMessage} />);
    expect(firstLookup).not.toHaveBeenCalled();
    expect(latestLookup).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
    expect(screen.queryByText("jsx-runtime")).not.toBeInTheDocument();
    expect(requestIdle).toHaveBeenCalledOnce();

    const [[idle]] = requestIdle.mock.calls;
    act(() => idle({ didTimeout: false, timeRemaining: () => 10 }));
    expect(screen.getByText("jsx-runtime")).toBeInTheDocument();
    expect(observe).toHaveBeenCalledOnce();
    expect(observe.mock.calls[0][0]).toBe(jsxRuntime);
    expect(firstLookup).not.toHaveBeenCalled();
    view.rerender(<MDXClientLazy {...serialized} modules={latest} onError={ErrorMessage} />);
    expect(latestLookup).toHaveBeenCalledOnce();

    view.rerender(<MDXClientLazy {...serialized} modules={{}} onError={ErrorMessage} />);
    expect(screen.getByRole("alert")).toHaveTextContent('Module "pkg" is not registered');
    expect(observe).toHaveBeenCalledOnce();

    view.rerender(<MDXClientLazy {...serialized} modules={first} onError={ErrorMessage} />);
    expect(screen.getByText("heading")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(observe).toHaveBeenCalledTimes(2);
    expect(observe.mock.calls[1][0]).toBe(heading);
    expect(requestIdle).toHaveBeenCalledOnce();
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
