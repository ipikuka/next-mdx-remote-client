/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { VFile } from "vfile";

import type { CompileMdxOptions } from "../types.js";
import { getSourceId } from "./source-id.js";

const markdownExtensions = [".md", ".markdown"];

/**
 * Without a `format`, or with "detect", chooses the format of an imported document from its key in
 * "sources". MDX itself looks at the path of the file, which an imported document does not have.
 */
export function withSourceFormat(
  mdxOptions: CompileMdxOptions,
  file: VFile,
): CompileMdxOptions {
  const { format } = mdxOptions;
  const key = format === "md" || format === "mdx" ? undefined : getSourceId(file);
  if (key === undefined) return mdxOptions;

  const extension = /\.\w+(?=$|[?#])/.exec(key)?.[0] ?? "";
  const isMarkdown = (mdxOptions.mdExtensions ?? markdownExtensions).includes(extension);
  return { ...mdxOptions, format: isMarkdown ? "md" : "mdx" };
}
