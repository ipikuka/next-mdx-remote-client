import { createElement } from "react";
import process from "node:process";

const note = Symbol.for("nmrc.tests.hybrid.note");
process[note]?.("native:start");
await Promise.resolve();
process[note]?.("native:end");

export const token = {};
export const then = undefined;

export function double(value) {
  return value * 2;
}

export default function Layout({ children }) {
  return createElement("main", null, children);
}
