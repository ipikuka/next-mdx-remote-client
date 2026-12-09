/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Schedules a callback during browser idle time, or via a timer fallback.
 * Returns a function that cancels the scheduled callback.
 */
export function scheduleIdle(callback: () => void): () => void {
  if (
    typeof window.requestIdleCallback === "function" &&
    typeof window.cancelIdleCallback === "function"
  ) {
    const cancel = window.cancelIdleCallback.bind(window);
    const request = window.requestIdleCallback(callback);

    return () => cancel(request);
  }

  const timeout = window.setTimeout(callback, 1);

  return () => window.clearTimeout(timeout);
}
