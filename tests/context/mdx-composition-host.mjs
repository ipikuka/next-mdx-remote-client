/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export function constructAsyncFromHost(keys, source) {
  const AsyncFunction = async function () {}.constructor;
  return Reflect.construct(AsyncFunction, keys.concat(source));
}
