/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Pluggable, PluggableList, Transformer } from "unified-ast-transform";

type Attacher = Extract<Pluggable, (...parameters: never[]) => unknown>;

export type ComposedRegistration = [Attacher, ...unknown[]];

let registrations: WeakMap<object, { plugin: Attacher; onlyComposed: boolean }> | undefined;

function isTuple(entry: Pluggable): entry is [Attacher, ...unknown[]] {
  return Array.isArray(entry);
}

// Check each returned transformer against its declared input, including callback outputs.
// Void-only attachers and functions without a declared tree parameter have no input type to check.
type SameTreeResult<Result> = Result extends (...parameters: infer Args) => unknown
  ? Args extends []
    ? Result
    : NonNullable<Args[0]> extends Parameters<Transformer>[0]
      ? Result extends Transformer<NonNullable<Args[0]>, NonNullable<Args[0]>>
        ? Result
        : never
      : never
  : Result;

type SameTreeAttacher<P extends Attacher> = P &
  ([ReturnType<NoInfer<P>>] extends [SameTreeResult<ReturnType<NoInfer<P>>>] ? unknown : never);

function wrap<P extends Attacher>(
  plugin: P,
  onlyComposed: boolean,
): (this: ThisParameterType<P>, ...parameters: Parameters<P>) => ReturnType<P> {
  if (typeof plugin !== "function" || registrations?.has(plugin)) {
    throw new TypeError("[composed ast in mdx] Expected an unwrapped remark or rehype plugin.");
  }

  function marker(): never {
    throw new Error(
      "[composed ast in mdx] Configure CAST wrappers in remarkPlugins or rehypePlugins.",
    );
  }

  (registrations ??= new WeakMap()).set(marker, { plugin, onlyComposed });
  return marker;
}

/** Runs a remark or rehype plugin in ordinary documents and in the composed analysis tree. */
export function operateInComposedAst<P extends Attacher>(plugin: SameTreeAttacher<P>) {
  return wrap<P>(plugin, false);
}

/** Runs a remark or rehype plugin only in the composed analysis tree. */
export function operateOnlyInComposedAst<P extends Attacher>(plugin: SameTreeAttacher<P>) {
  return wrap<P>(plugin, true);
}

export function routeComposedPlugins(
  plugins: PluggableList | null | undefined,
  hasSources: boolean,
):
  | { ordinaryPlugins: PluggableList; composed?: undefined }
  | { ordinaryPlugins: PluggableList; composed: ComposedRegistration[] }
  | undefined {
  if (!registrations || !plugins) return;
  const markers = registrations;
  if (!plugins.some(containsMarker)) return;

  function containsMarker(entry: Pluggable): boolean {
    if (typeof entry === "function") return markers.has(entry);
    return isTuple(entry)
      ? markers.has(entry[0])
      : "plugins" in entry && !!entry.plugins?.some(containsMarker);
  }

  function ordinary(entries: PluggableList, composed: ComposedRegistration[]): PluggableList {
    return entries.flatMap<Pluggable>((entry) => {
      const tuple = isTuple(entry);
      const marker = markers.get(tuple ? entry[0] : entry);
      if (marker) {
        const { plugin, onlyComposed } = marker;
        const routed: Pluggable = tuple ? [plugin, ...entry.slice(1)] : plugin;
        if (!tuple || entry[1] !== false) {
          const options = tuple ? entry.slice(1) : [];
          if (options[0] === true) options[0] = undefined;
          composed.push([plugin, ...options]);
        }

        return onlyComposed ? [] : [routed];
      }

      if (typeof entry === "object" && "plugins" in entry && entry.plugins) {
        const plugins = ordinary(entry.plugins, composed);
        return [{ ...entry, plugins }];
      }

      return [entry];
    });
  }

  const composed: ComposedRegistration[] = [];
  const ordinaryPlugins = ordinary(plugins, composed);
  if (!composed.length) return { ordinaryPlugins };
  if (!hasSources) {
    throw new Error(
      '[composed ast in mdx] Using "operateInComposedAst" or "operateOnlyInComposedAst" requires the "sources" option.',
    );
  }

  return { ordinaryPlugins, composed };
}
