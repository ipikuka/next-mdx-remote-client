/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

const version = "v1";

// Append the marker without shifting the directive prologue or source offsets.
export function appendModuleArtifact(source: string, binding: string): string {
  const newline = source.endsWith("\n") ? "" : "\n";
  return `${source}${newline}/* nmrc:experimental:modules:${version} binding=${binding} */\n`;
}

// Recognize the compiler's declaration only after leading comments and string
// directives. The same line inside an authored template literal is ordinary code.
export function readModuleBinding(compiledSource: string, scope: object): string | undefined {
  const prologue =
    /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?:"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*');/y;
  let start = 0;
  while (prologue.test(compiledSource)) start = prologue.lastIndex;

  const declaration = /^const (_nmrcModules\d*) = arguments\[0\]\.moduleResolution;/.exec(
    compiledSource.slice(start),
  );
  const trimmed = compiledSource.trimEnd();
  const trailer = /^\/\* nmrc:experimental:modules:([^\n]*) \*\/$/.exec(
    trimmed.slice(trimmed.lastIndexOf("\n") + 1),
  );
  if (declaration || trailer) {
    const binding = declaration?.[1];
    if (!binding || trailer?.[1] !== `${version} binding=${binding}`) {
      throw new Error("[experimental modules] Incompatible compiled MDX module artifact");
    }
    const conflict = [binding, "runMdxOptions"].find((key) => Object.hasOwn(scope, key));
    if (conflict) {
      throw new Error(
        `[experimental modules] Scope conflicts with a generated module resolver binding: ${JSON.stringify(conflict)}`,
      );
    }
    return binding;
  }

  // Unmarked function bodies produced by the old MDX import lowering lack the
  // registry adapter contract. Imports-free artifacts remain interoperable.
  if (
    compiledSource.includes("import(_resolveDynamicMdxSpecifier(") &&
    /^function _resolveDynamicMdxSpecifier\(d\) \{/m.test(compiledSource)
  ) {
    throw new Error("[experimental modules] Recompile MDX with the experimental serializer");
  }
  return undefined;
}
