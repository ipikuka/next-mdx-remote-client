/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useMemo, useState } from "react";

import { scheduleIdle } from "./idle-scheduler.js";
import { executeMDXSync, renderMDXContent } from "./hydrate-shared.js";

import type { HydrateResult, HydrateProps } from "./types.js";

/**
 * Executes and renders compiled MDX lazily in the browser
 * while preserving immediate server-side rendering.
 */
export function hydrateLazy({
  compiledSource,
  frontmatter,
  scope,
  modules,
  components,
  disableParentContext,
  disableRuntimeCache = false,
}: HydrateProps): HydrateResult {
  const [isReadyToRender, setIsReadyToRender] = useState(typeof window === "undefined");

  useEffect(() => scheduleIdle(() => setIsReadyToRender(true)), []);

  const result = useMemo(
    () =>
      isReadyToRender
        ? executeMDXSync(compiledSource, frontmatter, scope, disableRuntimeCache, modules)
        : undefined,
    [isReadyToRender, compiledSource, frontmatter, scope, disableRuntimeCache, modules],
  );

  if (!result) {
    return {
      // If not ready to render, return an empty div to preserve SSR'd markup
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
      content: <div dangerouslySetInnerHTML={{ __html: "" }} suppressHydrationWarning />,
      mod: {},
    };
  }

  const { Content, mod, error } = result;
  const content = renderMDXContent(Content, components, disableParentContext);

  // since lazy, need to wrap with a div to preserve the same markup structure that was SSR'd
  return { content: <div>{content}</div>, mod, error };
}
