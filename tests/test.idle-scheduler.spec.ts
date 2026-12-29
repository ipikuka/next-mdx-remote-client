import { afterEach, describe, expect, test, vi } from "vitest";

import { scheduleIdle } from "../src/csr/idle-scheduler.js";

const deadline: IdleDeadline = { didTimeout: false, timeRemaining: () => 50 };

function mockNativeIdle() {
  const pending = new Map<number, IdleRequestCallback>();
  let nextId = 0;
  const request = vi.fn((callback: IdleRequestCallback) => {
    const id = ++nextId;
    pending.set(id, callback);
    return id;
  });
  const cancel = vi.fn((id: number) => {
    pending.delete(id);
  });
  return { pending, request, cancel };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("internal idle scheduler", () => {
  test("uses the native idle pair and cancels only the corresponding request", () => {
    const { pending, request, cancel } = mockNativeIdle();
    vi.stubGlobal("requestIdleCallback", request);
    vi.stubGlobal("cancelIdleCallback", cancel);
    const timer = vi.spyOn(window, "setTimeout");
    const first = vi.fn();
    const second = vi.fn();

    const cancelFirst = scheduleIdle(first);
    const cancelSecond = scheduleIdle(second);

    expect(request.mock.calls).toEqual([
      [first, { timeout: 5000 }],
      [second, { timeout: 5000 }],
    ]);
    expect(request.mock.contexts).toEqual([window, window]);
    expect(timer).not.toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    cancelFirst();
    expect(cancel.mock.calls).toEqual([[1]]);
    expect(cancel.mock.contexts).toEqual([window]);
    expect(pending.has(1)).toBe(false);
    expect(pending.has(2)).toBe(true);

    const callback = pending.get(2)!;
    pending.delete(2);
    callback(deadline);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    cancelSecond();
    expect(cancel.mock.calls).toEqual([[1], [2]]);
    expect(window.requestIdleCallback).toBe(request);
    expect(window.cancelIdleCallback).toBe(cancel);
  });

  test("retains the native cancellation function selected when scheduling", () => {
    const { request, cancel } = mockNativeIdle();
    vi.stubGlobal("requestIdleCallback", request);
    vi.stubGlobal("cancelIdleCallback", cancel);
    const cleanup = scheduleIdle(vi.fn());
    const replacement = vi.fn();
    vi.stubGlobal("cancelIdleCallback", replacement);

    cleanup();

    expect(cancel).toHaveBeenCalledWith(1);
    expect(replacement).not.toHaveBeenCalled();
  });

  test.each([
    { hasRequest: false, hasCancel: false },
    { hasRequest: true, hasCancel: false },
    { hasRequest: false, hasCancel: true },
  ])(
    "uses a timer when the native pair is incomplete ($hasRequest, $hasCancel)",
    ({ hasRequest, hasCancel }) => {
      const { request, cancel } = mockNativeIdle();
      vi.stubGlobal("requestIdleCallback", hasRequest ? request : undefined);
      vi.stubGlobal("cancelIdleCallback", hasCancel ? cancel : undefined);
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const first = vi.fn();
      const second = vi.fn();

      const cancelFirst = scheduleIdle(first);
      const cancelSecond = scheduleIdle(second);

      expect(request).not.toHaveBeenCalled();
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(2);
      cancelFirst();
      expect(vi.getTimerCount()).toBe(1);
      vi.advanceTimersByTime(1);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
      cancelSecond();
      expect(vi.getTimerCount()).toBe(0);
      expect(cancel).not.toHaveBeenCalled();
      expect(window.requestIdleCallback).toBe(hasRequest ? request : undefined);
      expect(window.cancelIdleCallback).toBe(hasCancel ? cancel : undefined);
    },
  );

  test("does not install idle APIs when importing the CSR entry point", async () => {
    // Stub first so Vitest restores the original descriptors after deleting them.
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.stubGlobal("cancelIdleCallback", undefined);
    expect(Reflect.deleteProperty(window, "requestIdleCallback")).toBe(true);
    expect(Reflect.deleteProperty(window, "cancelIdleCallback")).toBe(true);
    expect(window.requestIdleCallback).toBeUndefined();
    expect(window.cancelIdleCallback).toBeUndefined();
    vi.resetModules();

    const csr = await import("../src/csr");

    expect(csr.MDXProvider).toBeDefined();
    expect(csr).not.toHaveProperty("scheduleIdle");
    expect("requestIdleCallback" in window).toBe(false);
    expect("cancelIdleCallback" in window).toBe(false);
  });

  test("does not replace native idle APIs when importing the CSR entry point", async () => {
    const { request, cancel } = mockNativeIdle();
    vi.stubGlobal("requestIdleCallback", request);
    vi.stubGlobal("cancelIdleCallback", cancel);
    vi.resetModules();

    const csr = await import("../src/csr");

    expect(csr.MDXProvider).toBeDefined();
    expect(window.requestIdleCallback).toBe(request);
    expect(window.cancelIdleCallback).toBe(cancel);
    expect(request).not.toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });
});
