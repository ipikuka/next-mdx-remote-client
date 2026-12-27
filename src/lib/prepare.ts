/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { type Compatible, VFile } from "vfile";
import { matter } from "vfile-matter";

import type { PrepareResult } from "./types.js";
import { displayName } from "./util.js";

/** What an error message says about a document. */
export type DocumentInfo = {
  /** The key of the document in `sources`; the article itself has none. */
  sourceKey?: string;
  /** The lines of the frontmatter, which the compiler does not see. */
  frontmatterLines: number;
};

const documents = new WeakMap<VFile, DocumentInfo>();

/** Returns what an error message says about a prepared document. */
export const getDocumentInfo = (vfile: VFile): DocumentInfo | undefined => documents.get(vfile);

/** Tells that the frontmatter of a document is not valid YAML; the YAML error is the `cause`. */
export class FrontmatterError extends Error {
  constructor(cause: unknown, sourceKey: string | undefined) {
    const { message, linePos } = cause as Error & { linePos?: [{ line: number }] };
    const name = sourceKey === undefined ? "" : ` in ${displayName(sourceKey)}`;
    // The YAML parser starts to count after the opening "---".
    const note = linePos
      ? `\n\nLine numbers do not count the opening "---": this is line ${linePos[0].line + 1} of the file.`
      : "";

    super(
      `[next-mdx-remote-client] error parsing the frontmatter${name}:\n${message.trimEnd()}${note}`,
      { cause },
    );
  }
}

/**
 * turns the source into vfile, gets the fronmatter, strips it out from the vfile
 *
 * @param source markdown or MDX source
 * @param parseFrontmatter indicates whether or not the frontmatter should be parsed out of the source
 * @param sourceKey the key of an imported document in `sources`, for error messages
 * @returns the frontmatter and stripped vfile
 * @throws FrontmatterError if the frontmatter is not valid YAML
 */
export function prepare<TFrontmatter extends Record<string, unknown> = Record<string, unknown>>(
  source: Compatible,
  parseFrontmatter?: boolean,
  sourceKey?: string,
): PrepareResult<TFrontmatter> {
  const vfile = looksLikeAVFile(source) ? source : new VFile(source);

  // makes frontmatter available via vfile.data.matter
  let frontmatterLines = 0;
  if (parseFrontmatter) {
    const original = String(vfile);
    try {
      matter(vfile, { strip: true });
    } catch (error) {
      throw new FrontmatterError(error, sourceKey);
    }
    const removed = original.slice(0, original.length - String(vfile).length);
    frontmatterLines = removed.split(/\r\n|[\n\r]/).length - 1;
  }
  documents.set(vfile, { sourceKey, frontmatterLines });

  const frontmatter = (vfile.data.matter ?? {}) as TFrontmatter;

  return {
    vfile,
    frontmatter,
  };
}

/**
 * taken from @mdx-js/mdx/lib/util/resolve-file-and-options.js
 */
function looksLikeAVFile(value?: Compatible): value is VFile {
  return Boolean(
    value && typeof value === "object" && "message" in value && "messages" in value,
  );
}
