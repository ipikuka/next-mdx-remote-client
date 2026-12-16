/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

let documentIds: WeakMap<object, string> | undefined;

/** Returns the document identity registered for this AST node. */
export function getNodeDocumentId(node: object): string | undefined {
  return documentIds?.get(node);
}

export function registerNodeDocumentId(node: object, id: string): void {
  const ids = (documentIds ??= new WeakMap());
  if (!ids.has(node)) ids.set(node, id);
}
