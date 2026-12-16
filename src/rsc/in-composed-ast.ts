/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Pluggable, PluggableList, Processor } from "unified";

type Attacher = Extract<Pluggable, (...parameters: never[]) => unknown>;

export type ComposedAstOptions = {
  target?: "only-composed-ast";
};

let registrations: WeakMap<object, { plugin: Attacher; onlyComposed: boolean }> | undefined;

function isTuple(entry: Pluggable): entry is [Attacher, ...unknown[]] {
  return Array.isArray(entry);
}

/** Registers a remark plugin for composed AST processing. */
export function inComposedAst<
  Parameters extends unknown[],
  Result extends ReturnType<Attacher>,
>(
  plugin: (this: Processor, ...parameters: Parameters) => Result,
  options?: ComposedAstOptions,
): (this: Processor, ...parameters: Parameters) => Result {
  if (typeof plugin !== "function" || registrations?.has(plugin)) {
    throw new TypeError("[composed ast in mdx] Expected an unwrapped remark plugin.");
  }
  if (
    options !== undefined &&
    (options === null || typeof options !== "object" || Array.isArray(options))
  ) {
    throw new TypeError("[composed ast in mdx] Expected an options object.");
  }
  const target = options?.target;
  if (target !== undefined && target !== "only-composed-ast") {
    throw new TypeError(
      '[composed ast in mdx] Expected target "only-composed-ast" or undefined.',
    );
  }
  function marker(): never {
    throw new Error("[composed ast in mdx] Configure inComposedAst() in RSC remarkPlugins.");
  }
  (registrations ??= new WeakMap()).set(marker, {
    plugin,
    onlyComposed: target === "only-composed-ast",
  });
  return marker;
}

export function routeComposedPlugins(
  plugins: PluggableList | null | undefined,
  enabled: boolean | undefined,
) {
  if (!registrations || !plugins) return;
  const markers = registrations;
  if (!plugins.some(containsMarker)) return;
  const active = new Map<Attacher, boolean>();

  function containsMarker(entry: Pluggable): boolean {
    if (typeof entry === "function") return markers.has(entry);
    return isTuple(entry)
      ? markers.has(entry[0])
      : "plugins" in entry && !!entry.plugins?.some(containsMarker);
  }

  function ordinary(entries: PluggableList, composed: PluggableList): PluggableList {
    return entries.flatMap<Pluggable>((entry) => {
      const tuple = isTuple(entry);
      const marker = markers.get(tuple ? entry[0] : entry);
      if (marker) {
        const { plugin, onlyComposed } = marker;
        const routed: Pluggable = tuple ? [plugin, ...entry.slice(1)] : plugin;
        composed.push(routed);
        // A bare repeat retains the previous registration's parameters in Unified.
        if (!active.has(plugin) || (tuple && entry.length > 1)) {
          active.set(plugin, !tuple || entry[1] !== false);
        }
        return onlyComposed ? [] : [routed];
      }
      if (typeof entry === "object" && "plugins" in entry && entry.plugins) {
        const nested: PluggableList = [];
        const plugins = ordinary(entry.plugins, nested);
        if (nested.length) composed.push({ ...entry, plugins: nested });
        return [{ ...entry, plugins }];
      }
      return [entry];
    });
  }

  const composed: PluggableList = [];
  const remarkPlugins = ordinary(plugins, composed);
  if (![...active.values()].some(Boolean)) return { remarkPlugins };
  if (enabled !== true) {
    throw new Error(
      "[composed ast in mdx] Using inComposedAst() requires enableComposedAst to be set to true.",
    );
  }
  return { remarkPlugins, composed };
}
