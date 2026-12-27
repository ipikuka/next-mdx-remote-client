/**
 * Copyright (c) HashiCorp, Inc.
 * SPDX-License-Identifier: MPL-2.0
 *
 * reference to https://github.com/hashicorp/next-mdx-remote/blob/main/src/format-mdx-error.ts
 *
 * improved the types
 */

import { codeFrameColumns } from "@babel/code-frame";

import type { DocumentInfo } from "./prepare.js";

export type SourceLocation = Parameters<typeof codeFrameColumns>[1];

type Point = { line: number; column: number };
type Range = { start: Point; end?: Point };

/** A longer range, such as a whole document, is marked only at its start. */
const MAX_MARKED_LINES = 10;

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const isBefore = (a: Point, b: Point): boolean =>
  a.line < b.line || (a.line === b.line && a.column <= b.column);

/** Returns a point that exists in the source, because a plugin can report anything. */
function toPoint(value: unknown, lines: readonly string[]): Point | undefined {
  if (!isObject(value) || !("line" in value)) return undefined;

  const { line } = value;
  const column = "column" in value ? value.column : undefined;
  if (typeof line !== "number" || lines[line - 1] === undefined) return undefined;

  // The column after the last character is valid, for example at the end of the file.
  return {
    line,
    column:
      typeof column === "number" && column >= 1
        ? Math.min(column, lines[line - 1].length + 1)
        : 1,
  };
}

/** Accepts a range or a single point. */
function toRange(value: unknown, lines: readonly string[]): Range | undefined {
  if (!isObject(value)) return undefined;

  const start = toPoint("start" in value ? value.start : value, lines);
  const end = toPoint("end" in value ? value.end : undefined, lines);
  if (!start || (end && !isBefore(start, end))) return undefined;

  return { start, end };
}

/** Reads the last range in the message, such as `(3:1-3:16)`, the most reliable one. */
function rangeInMessage(message: string, lines: readonly string[]): Range | undefined {
  const match = [...message.matchAll(/(\d+):(\d+)-(\d+):(\d+)/g)].at(-1);
  if (!match) return undefined;

  const [line, column, endLine, endColumn] = match.slice(1).map(Number);
  return toRange({ start: { line, column }, end: { line: endLine, column: endColumn } }, lines);
}

/**
 * Finds the position that an error reports.
 *
 * MDX names a tag in the message and gives the place separately. A range inside the place is
 * more precise, such as a tag in a paragraph. Any other range is about something else, such as
 * the opening tag that a wrong closing tag does not match.
 */
function findRange(
  error: unknown,
  message: string,
  lines: readonly string[],
): Range | undefined {
  const { position, place: reported } = (isObject(error) ? error : {}) as {
    position?: unknown;
    place?: unknown;
  };
  const explicit = toRange(position, lines);
  if (explicit) return explicit;

  const place = toRange(reported, lines);
  const range = rangeInMessage(message, lines);
  if (!place || !range) return place ?? range;

  const isInside =
    place.end &&
    isBefore(place.start, range.start) &&
    isBefore(range.end ?? range.start, place.end);
  return isInside ? range : place;
}

function createCodeFrame(source: string, { start, end }: Range): string {
  const isShort = end && end.line - start.line < MAX_MARKED_LINES;
  const toLocation = ({ line, column }: Point) => ({ line, column: column - 1 });

  return codeFrameColumns(
    source,
    { start: toLocation(start), end: isShort ? toLocation(end) : undefined },
    { linesAbove: 2, linesBelow: 2 },
  );
}

function getErrorMessage(error: unknown): string {
  return isObject(error) && "message" in error ? String(error.message) : String(error);
}

/** Shortens a key of `sources`: `p.mdx`, or `/guides/p.mdx` for a document in a folder. */
export function displayName(sourceKey: string): string {
  if (!URL.canParse(sourceKey)) return sourceKey;

  // The origin is often made up, such as `https://example.com`.
  const { pathname, search } = new URL(sourceKey);
  if (!/^\/./.test(pathname)) return sourceKey;

  const path = pathname.lastIndexOf("/") === 0 ? pathname.slice(1) : pathname;
  try {
    return decodeURIComponent(path) + search;
  } catch {
    return path + search;
  }
}

/**
 * prints a nicely formatted error message from an error caught during MDX compilation.
 *
 * @param error Value caught from the mdx compiler; a plugin can throw anything, also a string
 * @param source Raw MDX string
 * @param document Names the document, and counts the lines that the source does not contain
 * @returns Error, with the caught value as its `cause`
 */
export function createFormattedMDXError(
  error: unknown,
  source: string,
  { sourceKey, frontmatterLines = 0 }: Partial<DocumentInfo> = {},
): Error {
  const message = getErrorMessage(error);

  // The same line ends as in the code frame.
  const range = findRange(error, message, source.split(/\r\n|[\n\r\u2028\u2029]/));
  const codeFrames = range ? createCodeFrame(source, range) : "";

  const name = sourceKey === undefined ? "" : ` in ${displayName(sourceKey)}`;
  const note =
    range && frontmatterLines
      ? `\nLine numbers do not count the frontmatter: this is line ${range.start.line + frontmatterLines} of the file.\n`
      : "";

  const formattedError = new Error(
    `[next-mdx-remote-client] error compiling MDX${name}:
${message}
${codeFrames ? "\n" + codeFrames + "\n" : ""}${note}
More information: https://mdxjs.com/docs/troubleshooting-mdx`,
    { cause: error },
  );

  // commented since React Flight throws an error if error stack is mutated
  // when the error object is a prop in a rsc
  // formattedError.stack = "";

  return formattedError;
}

/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

export type VfileDataIntoScope =
  | true // all fields
  | string // one specific field
  | { name: string; as: string } // one specific field but change the key as
  | Array<string | { name: string; as: string }>; // more than one field

/**
 * Copies the scope of the caller, so that the values of "vfileDataIntoScope" are not written
 * into an object that other calls may share. Getters and setters are kept, not read, and
 * the properties of a frozen scope become writable.
 */
export function copyScope<TScope extends Record<string, unknown>>(
  scope: TScope | undefined,
): TScope {
  const descriptors = Object.getOwnPropertyDescriptors(scope ?? {});

  for (const descriptor of Object.values<PropertyDescriptor>(descriptors)) {
    descriptor.configurable = true;
    if ("value" in descriptor) descriptor.writable = true;
  }

  return Object.defineProperties({}, descriptors) as TScope;
}

/**
 * copies some fields of vfile.data into scope by mutating the scope
 * pay attention that it provides reference copy for objects (including arrays)
 *
 * @param data vfile.data from copied
 * @param vfileDataIntoScope refers the fields of vfile.data, some or all (if true)
 * @param scope an object to copied in a mutable way
 */
export function passVfileDataIntoScope(
  data: Record<string, unknown>,
  vfileDataIntoScope: VfileDataIntoScope,
  scope: Record<string, unknown>,
): undefined {
  if (typeof vfileDataIntoScope === "boolean") {
    Object.entries(data).forEach(([key, value]) => {
      scope[key] = value;
    });
  } else if (typeof vfileDataIntoScope === "string") {
    scope[vfileDataIntoScope] = data[vfileDataIntoScope];
  } else if (Array.isArray(vfileDataIntoScope)) {
    vfileDataIntoScope.forEach((field) => {
      if (typeof field === "string") {
        scope[field] = data[field];
      } else if (
        // type-coverage:ignore-next-line
        Object.prototype.hasOwnProperty.call(field, "name") &&
        // type-coverage:ignore-next-line
        Object.prototype.hasOwnProperty.call(field, "as")
      ) {
        scope[field.as] = data[field.name];
      }
    });
  } else if (
    // type-coverage:ignore-next-line
    Object.prototype.hasOwnProperty.call(vfileDataIntoScope, "name") &&
    // type-coverage:ignore-next-line
    Object.prototype.hasOwnProperty.call(vfileDataIntoScope, "as")
  ) {
    scope[vfileDataIntoScope.as] = data[vfileDataIntoScope.name];
  }
}
