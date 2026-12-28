/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import { suggestSource } from "../scf/suggest-source.js";

// Node.js could not find or read the module. Errors thrown by a loaded module are not included.
const loadErrorCodes = [
  "ERR_MODULE_NOT_FOUND",
  "ERR_UNSUPPORTED_ESM_URL_SCHEME",
  "ERR_UNKNOWN_FILE_EXTENSION",
];

/** Names an import that is missing from "sources" when Node.js cannot load it either. */
export function explainNativeImportError(
  prefix: string,
  key: string,
  cause: unknown,
  sources: object,
): unknown {
  // The loader's error can come from another realm, so it is not tested with instanceof.
  const { code, message } = Object(cause) as { code?: unknown; message?: unknown };
  if (!loadErrorCodes.includes(code as string)) return cause;
  return Object.assign(
    new Error(
      `${prefix} Module ${JSON.stringify(key)} is not registered in "sources", and its native import failed: ${String(message)}${suggestSource(key, sources)}`,
      { cause },
    ),
    { code },
  );
}
