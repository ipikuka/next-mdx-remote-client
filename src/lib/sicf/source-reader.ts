/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { VFile } from "vfile";

import { prepare } from "../prepare.js";
import { registerSourceId } from "../scf/source-id.js";
import type { Sources } from "../types.js";
import { instanceError } from "./plan-instances.js";

const MAX_SOURCE_INSTANCE_DEPTH = 100;
const MAX_SOURCE_COMPILATIONS = 256;

type SourceReaderOptions = {
  sources: Sources;
  /** The base URL of the article. */
  rootBase: string | URL | undefined;
  parseFrontmatter: boolean | undefined;
};

export type ReadSource = {
  file: VFile;
  frontmatter: Record<string, unknown>;
  baseUrl: string | URL;
  /** The IDs of the documents from the article to this one, to detect cycles. */
  active: readonly string[];
};

/**
 * Reads the documents of "sources" for one evaluation or serialization, and checks the limits.
 * Each read gives a new VFile, because each use of a document is compiled separately.
 */
export function createSourceReader({
  sources,
  rootBase,
  parseFrontmatter,
}: SourceReaderOptions) {
  const rawSources = new Map<string, string>();
  let compilations = 0;

  function getRawSource(sourceId: string): string {
    let raw = rawSources.get(sourceId);
    if (raw === undefined) {
      raw = sources[sourceId];
      if (typeof raw !== "string") {
        throw new TypeError(
          `${instanceError} Expected a raw MDX source string for ${JSON.stringify(sourceId)}`,
        );
      }

      rawSources.set(sourceId, raw);
    }

    return raw;
  }

  return function readSource(sourceId: string, active: readonly string[]): ReadSource {
    if (!rootBase || !URL.canParse(rootBase)) {
      throw new Error(
        `${instanceError} A valid mdxOptions.baseUrl is required to prepare MDX source ${JSON.stringify(sourceId)}`,
      );
    }

    if (active.includes(sourceId)) {
      throw new Error(
        `${instanceError} Circular MDX dependency: ${[...active.slice(active.indexOf(sourceId)), sourceId].join(" -> ")}`,
      );
    }

    if (active.length > MAX_SOURCE_INSTANCE_DEPTH) {
      throw new Error(
        `${instanceError} Maximum source instance depth (${MAX_SOURCE_INSTANCE_DEPTH}) exceeded.`,
      );
    }

    if (compilations >= MAX_SOURCE_COMPILATIONS) {
      throw new Error(
        `${instanceError} Maximum source compilations (${MAX_SOURCE_COMPILATIONS}) exceeded.`,
      );
    }

    const isUrl = URL.canParse(sourceId);
    if (isUrl && new URL(sourceId).href !== sourceId) {
      throw new Error(
        `${instanceError} Expected a canonical URL for MDX source key ${JSON.stringify(sourceId)}`,
      );
    }

    const raw = getRawSource(sourceId);
    compilations++;
    const { vfile, frontmatter } = prepare(raw, parseFrontmatter, sourceId);
    // A document that is imported but not placed has no instance to take the ID from.
    registerSourceId(vfile, sourceId);

    return {
      file: vfile,
      frontmatter,
      // Bare/alias keys have no document URL; use the configured root base.
      baseUrl: isUrl ? sourceId : rootBase,
      active: [...active, sourceId],
    };
  };
}
