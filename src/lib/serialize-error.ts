/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { serializeError } from "serialize-error";

/**
 * Returns a plain copy of the error, with its causes, that Next.js accepts as a page prop.
 * It has no `undefined` field, and no `ancestors`, by which an error of a unified plugin
 * can hold the whole tree of the document.
 */
export function toSerializableError(error: unknown): Error {
  const json = JSON.stringify(serializeError(error), (key, value: unknown) =>
    key === "ancestors" ? undefined : value,
  );

  return JSON.parse(json) as Error;
}
