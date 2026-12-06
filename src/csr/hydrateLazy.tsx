/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { useEffect, useMemo, useState } from "react";

import "./idle-callback-polyfill.js";
import { executeMDXSync, renderMDXContent } from "./hydrate-shared.js";

import type { HydrateResult, HydrateProps } from "./types.js";

/**
 * "run"s the javascript code in the compiled source, and
 * returns the <Content /> component whether or not wrapped with the MDXProvider
 * in the domain of client side rendering (csr).
 *
 * the hydration process occurs lazily.
 */
export function hydrateLazy({
  compiledSource,
  frontmatter,
  scope,
  components,
  disableParentContext,
}: HydrateProps): HydrateResult {
  const [isReadyToRender, setIsReadyToRender] = useState(typeof window === "undefined");

  // console.log({ isReadyToRender });

  // since lazy, the mdx content is hydrated inside requestIdleCallback,
  // allowing the page to get to interactive quicker, but the mdx content to hydrate slower.
  useEffect(() => {
    const request = window.requestIdleCallback(() => {
      setIsReadyToRender(true);
    });
    return () => window.cancelIdleCallback(request);
  }, []);

  const { Content, mod, error } = useMemo(
    () => executeMDXSync(compiledSource, frontmatter, scope),
    [compiledSource, frontmatter, scope],
  );

  if (!isReadyToRender) {
    return {
      // If not ready to render, return an empty div to preserve SSR'd markup
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
      content: <div dangerouslySetInnerHTML={{ __html: "" }} suppressHydrationWarning />,
      mod: {},
    };
  }

  const content = renderMDXContent(Content, components, disableParentContext);

  // since lazy, need to wrap with a div to preserve the same markup structure that was SSR'd
  return { content: <div>{content}</div>, mod, error };
}
