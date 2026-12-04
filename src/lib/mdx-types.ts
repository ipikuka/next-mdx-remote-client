/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import * as React from "react";

// use React's scoped JSX namespace for MDX types,
// ensuring compatibility with both React 18 and React 19.
declare module "mdx/types.js" {
  export import JSX = React.JSX;
}

export type { MDXComponents, MDXContent, MDXProps, MDXModule } from "mdx/types.js";
