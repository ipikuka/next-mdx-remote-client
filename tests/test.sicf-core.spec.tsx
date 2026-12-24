/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import { createRequire } from "node:module";
import type { Root as HastRoot } from "hast";
import type { Root } from "mdast";
import type { Program } from "estree-jsx";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  evaluate,
  getSourceInstance,
  getSourceId,
  MDXRemote,
  operateOnlyInComposedAst,
  type EvaluateOptions,
  type EvaluateProps,
  type SourceInstance,
  type Sources,
  type Modules,
} from "../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ sicf: 0, scf: 0, prepare: 0, cast: 0 }));
vi.mock("../src/rsc/evaluate-with-sicf.js", async (original) => {
  loaded.sicf++;
  return original();
});
vi.mock("../src/rsc/evaluate-with-scf.js", async (original) => {
  loaded.scf++;
  return original();
});
vi.mock("../src/rsc/prepare-raw-mdx-modules.js", async (original) => {
  loaded.prepare++;
  return original();
});
vi.mock("../src/lib/cast/cast-with-scf.js", async (original) => {
  loaded.cast++;
  return original();
});
vi.mock("../src/lib/function-cache.js", async (original) => {
  const module = await original<typeof import("../src/lib/function-cache.js")>();
  const { importFromHost } = createRequire(import.meta.url)(
    "./context/hybrid-host-loader.mjs",
  ) as {
    importFromHost: (key: string) => Promise<unknown>;
  };

  return {
    ...module,
    getConstructedFunction(...args: Parameters<typeof module.getConstructedFunction>) {
      if (args[2] === "return import(specifier);")
        return (key: unknown) => importFromHost(String(key));
      return module.getConstructedFunction(...args);
    },
  };
});

const baseUrl = "https://content.example/article.mdx";
const url = (path: string) => new URL(path, baseUrl).href;
const note = url("Note.mdx");
const importNote = 'import Note from "./Note.mdx";\n\n';
const twice = importNote + "<Note />\n\n<Note />";
const raw = { [note]: "## Note" };

// A normal rehype plugin using only the public node accessor, as a dynamic
// prefix callback would. No test-only AST modification by SICF.
const headingIds: Plugin<[], HastRoot> = () => (tree) => {
  for (const node of tree.children) {
    if (node.type === "element" && /^h[1-6]$/.test(node.tagName) && !node.properties.id) {
      const zone = getSourceInstance(node);
      const text = node.children.map((n) => (n.type === "text" ? n.value : "")).join("");
      node.properties.id = (zone ? zone.instanceId + "-" : "") + text.toLowerCase();
    }
  }
};

function sicf(source: string | VFile, options: EvaluateOptions = {}) {
  return evaluate({
    source,
    options: {
      sourcesCompilation: "compile-per-occurrence",
      sources: raw,
      ...options,
      mdxOptions: { baseUrl, rehypePlugins: [headingIds], ...options.mdxOptions },
    },
  });
}

function html(result: Awaited<ReturnType<typeof evaluate>>) {
  expect(result.error?.message).toBeUndefined();
  return renderToStaticMarkup(result.content);
}

describe("SICF core activation", () => {
  it("loads only SICF and does not load SCF or CAST", async () => {
    expect(html(await evaluate({ source: "# Root" }))).toBe("<h1>Root</h1>");
    expect(loaded).toEqual({ sicf: 0, scf: 0, prepare: 0, cast: 0 });
    expect(html(await sicf("# Root", { sources: {} }))).toBe('<h1 id="root">Root</h1>');
    expect(loaded).toEqual({ sicf: 1, scf: 0, prepare: 0, cast: 0 });
    expect(html(await sicf(twice))).toContain('id="note-1-note"');
    expect(loaded).toEqual({ sicf: 1, scf: 0, prepare: 0, cast: 0 });
    const scf = await evaluate({
      source: twice,
      options: {
        sources: raw,
        mdxOptions: { baseUrl, rehypePlugins: [headingIds] },
      },
    });
    expect(html(scf)).toBe('<h2 id="note">Note</h2>\n<h2 id="note">Note</h2>');
    expect(loaded).toEqual({ sicf: 1, scf: 1, prepare: 1, cast: 0 });
  });

  it.each([
    { sources: undefined },
    { sourcesCompilation: "compile-per-occurence" as never },
  ] satisfies EvaluateOptions[])(
    "rejects invalid activation before compilation (%j)",
    async (options) => {
      const inspect = vi.fn();
      const input = {
        source: "# Root",
        options: {
          sources: {},
          sourcesCompilation: "compile-per-occurrence",
          ...options,
          mdxOptions: { remarkPlugins: [inspect] },
        },
      } satisfies EvaluateProps;
      const result = await evaluate(input);
      expect(result.error?.message).toContain('"sourcesCompilation" option');
      expect(result.mod).toEqual({});
      await expect(MDXRemote(input)).rejects.toThrow(result.error?.message);
      expect(inspect).not.toHaveBeenCalled();
    },
  );

  it("accepts nonconflicting proxy registries without reading values", async () => {
    const read = vi.fn(() => {
      throw Error("unused");
    });
    const sources = new Proxy(Object.defineProperty({}, "unused", { get: read }), {});
    expect(html(await sicf("# Root", { sources, modules: {} }))).toBe(
      '<h1 id="root">Root</h1>',
    );
    expect(read).not.toHaveBeenCalled();
  });

  it("activates CAST with a wrapper alone and applies the fallback setting without modules", async () => {
    const inspect = vi.fn();
    html(
      await sicf("# Root", {
        mdxOptions: { remarkPlugins: [operateOnlyInComposedAst(() => inspect)] },
      }),
    );
    expect(inspect).toHaveBeenCalledTimes(1);

    const source = importNote + 'import { basename } from "node:path"\n\n<Note />';
    html(await sicf(source));
    expect(
      (await sicf(source, { disableNativeImportFallback: true })).error?.message,
    ).toContain('"node:path" is not registered');
  });

  it("validates registries without reading conflicting or unused values", async () => {
    const read = vi.fn(() => {
      throw Error("must not read");
    });
    const sources = Object.defineProperty({}, "shared", { get: read });
    const modules = Object.defineProperty({}, "shared", { get: read });
    expect(
      (await sicf("# Root", { sources: null as unknown as Sources })).error?.message,
    ).toContain("registry of raw MDX");
    expect(
      (
        await sicf("# Root", {
          modules: [] as unknown as Modules,
        })
      ).error?.message,
    ).toContain("registry of preloaded");
    for (const registry of [sources, new Proxy(sources, {})]) {
      expect((await sicf("# Root", { sources: registry, modules })).error?.message).toContain(
        'both "modules" and "sources"',
      );
    }

    expect(html(await sicf("# Root", { modules: {}, sources }))).toBe(
      '<h1 id="root">Root</h1>',
    );
    expect(read).not.toHaveBeenCalled();
  });
});

describe("ordinary composition zones", () => {
  it("provides one immutable descriptor per occurrence through ordinary nodes and files, without metadata leakage", async () => {
    expectTypeOf<ReturnType<typeof getSourceInstance>>().toEqualTypeOf<
      SourceInstance | undefined
    >();
    const seen: (SourceInstance | undefined)[] = [];
    const inspect: Plugin<[], Root> = () => (tree, file) => {
      const zone = getSourceInstance(file);
      expect(getSourceInstance(tree)).toBe(zone);
      for (const child of tree.children) expect(getSourceInstance(child)).toBe(zone);
      expect(getSourceId(tree)).toBe(zone?.sourceId);
      seen.push(zone);
      file.data.custom = "ordinary";
    };

    const inspectHast: Plugin<[], HastRoot> = () => (tree, file) => {
      expect(getSourceInstance(tree)).toBe(seen.at(-1));
      expect(getSourceInstance(file)).toBe(seen.at(-1));
    };

    const read = vi.fn(() => "## Note");
    const unused = vi.fn(() => {
      throw Error("unused");
    });
    const sources = Object.defineProperties(
      {},
      { [note]: { get: read }, unused: { get: unused } },
    );
    const result = await sicf(importNote + "# Article\n\n<Note />\n\n<Note />", {
      sources,
      vfileDataIntoScope: true,
      mdxOptions: { remarkPlugins: [inspect], rehypePlugins: [inspectHast, headingIds] },
    });
    expect(html(result)).toBe(
      '<h1 id="article">Article</h1>\n<h2 id="note-note">Note</h2>\n<h2 id="note-1-note">Note</h2>',
    );
    expect(seen).toEqual([
      undefined,
      { sourceId: note, instanceId: "note" },
      { sourceId: note, instanceId: "note-1" },
    ]);
    expect(Object.isFrozen(seen[1])).toBe(true);
    expect(seen[1]).not.toBe(seen[2]);
    expect(result.scope).toEqual({ custom: "ordinary" });
    expect(read).toHaveBeenCalledTimes(1);
    expect(unused).not.toHaveBeenCalled();
  });

  it("keeps concurrent evaluations and reused constructed functions independent", async () => {
    const zones: SourceInstance[] = [];
    const capture: Plugin<[], Root> = () => (_tree, file) => {
      const zone = getSourceInstance(file);
      if (zone) zones.push(zone);
    };

    const options = { mdxOptions: { remarkPlugins: [capture] } };
    const results = await Promise.all([sicf(twice, options), sicf(twice, options)]);
    expect(html(results[0])).toBe(html(results[1]));
    expect(zones.map((z) => z.instanceId).sort()).toEqual(["note", "note", "note-1", "note-1"]);
    expect(new Set(zones).size).toBe(4);
  });

  it("provides nested zones in actual JSX order, not import order", async () => {
    const intro = url("intro.mdx");
    const disclaimer = url("disclaimer.mdx");
    const zones: SourceInstance[] = [];
    const inspect: Plugin<[], Root> = () => (_tree, file) => {
      const zone = getSourceInstance(file);
      if (zone) zones.push(zone);
    };

    const result = await sicf(
      'import Disclaimer from "./disclaimer.mdx"\nimport Intro from "./intro.mdx"\n\n<Intro />\n\n<Disclaimer />',
      {
        sources: {
          ...raw,
          [intro]: importNote + "<Note />",
          [disclaimer]: importNote + "<Note />",
        },
        mdxOptions: { remarkPlugins: [inspect] },
      },
    );
    expect(html(result)).toBe('<h2 id="note-note">Note</h2>\n<h2 id="note-1-note">Note</h2>');
    expect(zones.map((z) => z.instanceId)).toEqual(["intro", "note", "disclaimer", "note-1"]);
    expect(zones[1].parent).toBe(zones[0]);
    expect(zones[3].parent).toBe(zones[2]);
    expect(zones[1].sourceId).toBe(note);
    expect(zones[3].sourceId).toBe(note);
  });

  it("numbers nested and root occurrences in document order while preserving module execution order", async () => {
    const executed: string[] = [];
    const zones: SourceInstance[] = [];
    const inspect: Plugin<[], Root> = () => (_tree, file) => {
      const zone = getSourceInstance(file);
      if (zone) zones.push(zone);
    };

    const record = (name: string) => executed.push(name);
    const result = await sicf(
      'import Note from "./Note.mdx"\nimport Disclaimer from "./disclaimer.mdx"\nimport Intro from "./intro.mdx"\n\n<Intro />\n\n<Disclaimer />\n\n<Note />\n\n<Disclaimer />',
      {
        scope: { record },
        sources: {
          [note]: 'export const n = record("note")\n\n## Note',
          [url("intro.mdx")]: importNote + 'export const n = record("intro")\n\n<Note />',
          [url("disclaimer.mdx")]:
            importNote + 'export const n = record("disclaimer")\n\n<Note />',
        },
        mdxOptions: { remarkPlugins: [inspect] },
      },
    );
    expect(html(result)).toBe(
      '<h2 id="note-note">Note</h2>\n<h2 id="note-1-note">Note</h2>\n<h2 id="note-2-note">Note</h2>\n<h2 id="note-3-note">Note</h2>',
    );
    expect(zones.map((zone) => zone.instanceId)).toEqual([
      "intro",
      "note",
      "disclaimer",
      "note-1",
      "note-2",
      "disclaimer-1",
      "note-3",
    ]);
    expect(zones[4].parent).toBeUndefined();
    expect(zones[6].parent).toBe(zones[5]);
    expect(executed).toEqual([
      "note",
      "note",
      "disclaimer",
      "note",
      "intro",
      "note",
      "disclaimer",
    ]);
  });

  it("allocates readable unique zones across basename and numbered-name collisions", async () => {
    const sources = [
      note,
      url("nested/Note-1.mdx"),
      url("nested/Note.mdx"),
      "bare/Note.md",
      url("N%C3%B6te%20One.mdx?raw#content"),
      "bad%escape",
      url("/"),
      url("other/Note-1.mdx"),
    ];
    const seen: SourceInstance[] = [];
    const inspect: Plugin<[], Root> = () => (_tree, file) => {
      const zone = getSourceInstance(file);
      if (zone) seen.push(zone);
    };

    const imports = sources.map(
      (key, index) => `import Part${index} from ${JSON.stringify(key)}`,
    );
    const order = [0, 1, 2, 0, 3, 4, 5, 6, 7, 1];
    const result = await sicf(
      imports.join("\n") + "\n\n" + order.map((i) => `<Part${i} />`).join("\n\n"),
      {
        sources: Object.fromEntries(sources.map((key) => [key, "## Heading"])),
        mdxOptions: { remarkPlugins: [inspect] },
      },
    );
    const expected = [
      "note",
      "note-1",
      "note-2",
      "note-3",
      "note-4",
      "nöte-one",
      "bad-escape",
      "source",
      "note-1-1",
      "note-1-2",
    ];
    expect(seen.map((zone) => zone.instanceId)).toEqual(expected);
    expect(seen.map((zone) => zone.sourceId)).toEqual(order.map((i) => sources[i]));
    expect(html(result)).toBe(
      expected.map((id) => `<h2 id="${id}-heading">Heading</h2>`).join("\n"),
    );
  });

  it("uses file context for nodes created by a plugin, then registers them at the next stage", async () => {
    const plugin: Plugin<[], Root> = () => (tree, file) => {
      const zone = getSourceInstance(file);
      if (!zone) return;
      const generated: Root["children"][number] = {
        type: "heading",
        depth: 3,
        children: [{ type: "text", value: "New" }],
      };
      expect(getSourceInstance(generated)).toBeUndefined();
      tree.children.push(generated);
    };

    expect(html(await sicf(twice, { mdxOptions: { remarkPlugins: [plugin] } }))).toBe(
      '<h2 id="note-note">Note</h2>\n<h3 id="note-new">New</h3>\n<h2 id="note-1-note">Note</h2>\n<h3 id="note-1-new">New</h3>',
    );
  });

  it("clears a reused VFile's previous zone when it becomes the root", async () => {
    let childFile: VFile | undefined;
    const capture: Plugin<[], Root> = () => (_tree, file) => {
      if (getSourceInstance(file)) childFile = file;
    };

    expect(
      html(await sicf(importNote + "<Note />", { mdxOptions: { remarkPlugins: [capture] } })),
    ).toContain('id="note-note"');
    if (!childFile) throw new Error("Child file missing");
    expect(getSourceInstance(childFile)?.sourceId).toBe(note);
    childFile.value = "# Root";
    const inspect: Plugin<[], Root> = () => (tree, file) => {
      expect(getSourceInstance(file)).toBeUndefined();
      expect(getSourceInstance(tree)).toBeUndefined();
    };

    expect(html(await sicf(childFile, { mdxOptions: { remarkPlugins: [inspect] } }))).toBe(
      '<h1 id="root">Root</h1>',
    );
  });

  it("uses final HAST sites and rejects a shared eligible node rather than misbinding it", async () => {
    const duplicate =
      (clone: boolean): Plugin<[], HastRoot> =>
      () =>
      (tree, file) => {
        if (getSourceInstance(file)) return;
        const node = tree.children.find((n) => n.type === "mdxJsxFlowElement");
        if (!node) throw new Error("Missing site");
        expect(node.name).toBe("Note");
        tree.children.push(clone ? structuredClone(node) : node);
      };

    expect(
      html(
        await sicf(importNote + "<Note />", {
          mdxOptions: { rehypePlugins: [duplicate(true), headingIds] },
        }),
      ),
    ).toContain('id="note-1-note"');
    expect(
      (
        await sicf(importNote + "<Note />", {
          mdxOptions: { rehypePlugins: [duplicate(false)] },
        })
      ).error?.message,
    ).toContain("Shared JSX use-site");
  });
});

describe("SICF module semantics", () => {
  it("executes each static occurrence independently and uses original default/named/dynamic bindings for the first", async () => {
    const increment = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(2);
    const result = await sicf(
      'import First, {n} from "./Note.mdx"\nimport {default as Second} from "./Note.mdx"\nexport const same = (await import("./Note.mdx")).n === n\n\n<First label="A" />\n\n<Second label="B" />',
      {
        scope: { increment },
        sources: { [note]: "export const n = increment()\n\n## Note\n\n{props.label}:{n}" },
      },
    );
    expect(html(result)).toBe(
      '<h2 id="note-note">Note</h2>\n<p>A:1</p>\n<h2 id="note-1-note">Note</h2>\n<p>B:2</p>',
    );
    expect(increment).toHaveBeenCalledTimes(2);
    expect(result.mod.same).toBe(true);
  });

  it("preserves root debug and ESM-removal options without changing child exports", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const result = await sicf(importNote + "export const root = 1\n\n<Note />", {
        disableExports: true,
        debug: { compiledSource: true },
        sources: { [note]: "export const value = 2\n\n## Note\n\n{value}" },
        disableRuntimeCache: true,
      });
      expect(html(result)).toContain("2");
      expect(result.mod.root).toBeUndefined();
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      log.mockRestore();
    }
  });

  it("keeps module-only namespaces parent-local and does not share execution across parents", async () => {
    const increment = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(2);
    const result = await sicf('import Child from "./Child.mdx"\n\n<Child />\n\n<Child />', {
      scope: { increment },
      sources: {
        [url("Child.mdx")]: 'import { number } from "./module.mdx"\n\n{number}',
        [url("module.mdx")]: "export const number = increment()",
      },
    });
    expect(html(result)).toBe("1\n2");
    expect(increment).toHaveBeenCalledTimes(2);
  });

  it("keeps module-only subtrees unzoned and prepares ordinary raw dependencies", async () => {
    const observed: (SourceInstance | undefined)[] = [];
    const inspect: Plugin<[], Root> = () => (_tree, file) => {
      observed.push(getSourceInstance(file));
    };

    const result = await sicf('import {value} from "./middle.mdx"\n\n{value}', {
      sources: {
        ...raw,
        [url("middle.mdx")]: importNote + "export const value=3\n\n<Note />\n\n<Note />",
      },
      mdxOptions: { remarkPlugins: [inspect] },
    });
    expect(html(result)).toBe("3");
    expect(observed).toEqual([undefined, undefined, undefined]);
  });

  it("does not expand dynamic, inline, nonempty, namespace or lowercase JSX sites", async () => {
    const result = await sicf(importNote + "{[1,2].map(n => <Note key={n} />)}", {});
    expect(html(result)).toContain('<h2 id="note">Note</h2><h2 id="note">Note</h2>');
    const layout = await sicf('export {default} from "./Layout.mdx"\n\n# Article', {
      sources: { [url("Layout.mdx")]: "## Layout\n\n{props.children}" },
    });
    expect(html(layout)).toBe('<h2 id="layout">Layout</h2>\n<h1 id="article">Article</h1>');
    const opaque = await sicf(
      'import Note from "./Note.mdx"\nimport * as NS from "./Note.mdx"\nimport note from "./Note.mdx"\n\nInline <Note /> text\n\n<Note>body</Note>\n\n<NS.default />\n\n<note />',
    );
    expect(html(opaque)).not.toMatch(/id="note(?:-\d+)?-note"/);
    expect(html(opaque)).toContain("<note></note>");
  });

  it.each([false, true])(
    "never exposes aliases or another parent's raw module to authored dynamic import (fallback=%s)",
    async (fallback) => {
      const options = { modules: {}, disableNativeImportFallback: !fallback };
      const hidden = await sicf(
        importNote +
          'export const exposed = await import("nmrc-instance:" + 1)\n\n<Note />\n\n<Note />',
        options,
      );
      expect(hidden.error?.message).toContain("not importable");
      const result = await sicf(
        'import A from "./A.mdx"\nimport B from "./B.mdx"\n\n<A />\n\n<B />',
        {
          ...options,
          sources: {
            ...raw,
            [url("A.mdx")]: importNote + "<Note />",
            [url("B.mdx")]: 'export const missing = await import("./Note.mdx")\n\n## B',
          },
        },
      );
      expect(result.error?.message).toContain("not registered in this document instance");
    },
  );

  it("preserves real user keys, authored bindings, scope names and late VFile-selected names", async () => {
    const unused = vi.fn(() => {
      throw Error("unused");
    });
    const sources = Object.defineProperty({ ...raw }, "nmrc-instance:2", { get: unused });
    const result = await sicf(
      importNote +
        'export const value = (await import("nmrc-instance:" + 1)).value\nexport const SicfSourceInstance3 = () => <span>authored</span>\n\n<SicfSourceInstance3 />\n\n<Note />\n\n<Note />\n\n{SicfSourceInstance4}',
      {
        sources,
        disableNativeImportFallback: true,
        modules: { "nmrc-instance:1": { value: 42 } },
        scope: { SicfSourceInstance4: "scope" },
        vfileDataIntoScope: { name: "custom", as: "SicfSourceInstance5" },
        mdxOptions: {
          remarkPlugins: [
            () => (_tree, file) => {
              file.data.custom = 5;
            },
          ],
        },
      },
    );
    // The authored component is independent of the generated binding.
    expect(html(result)).toContain("<span>authored</span>");
    expect(html(result)).toContain('id="note-1-note"');
    expect(result.mod.value).toBe(42);
    expect(result.scope.SicfSourceInstance5).toBe(5);
    expect(unused).not.toHaveBeenCalled();
    const late: Plugin<[], Program> = () => (_tree, file) => {
      file.data.SicfSourceInstance1 = 1;
    };

    expect(
      (await sicf(twice, { vfileDataIntoScope: true, mdxOptions: { recmaPlugins: [late] } }))
        .error?.message,
    ).toContain("Scope conflicts with generated instance binding");
  });

  it("avoids authored static literal keys and rejects a late recma import claiming an actual alias", async () => {
    const source =
      importNote + 'export const unused = "nmrc-instance:1"\n\n<Note />\n\n<Note />';
    const late: Plugin<[], Program> = () => (tree) => {
      tree.body.unshift({
        type: "ImportDeclaration",
        specifiers: [],
        attributes: [],
        source: { type: "Literal", value: "nmrc-instance:2" },
      });
    };

    expect(
      (await sicf(source, { mdxOptions: { recmaPlugins: [late] } })).error?.message,
    ).toContain("late import conflicts");
    expect(html(await sicf(source))).toContain('id="note-1-note"');
  });

  it("preserves preloaded and native imports, own binding validation and fallback settings", async () => {
    const source =
      'import {basename} from "node:path"\nimport {value} from "custom"\nexport const name=(await import("node:path")).basename("/foo/bar")\n\n' +
      twice +
      '\n\n{basename("/hello/world")}:{value}';
    const read = vi.fn(() => ({ value: 7 }));
    const modules = Object.defineProperty({}, "custom", { get: read });
    const result = await sicf(source, { modules });
    expect(html(result)).toContain("world:7");
    expect(result.mod.name).toBe("bar");
    expect(read).toHaveBeenCalledTimes(1);
    expect(
      (
        await sicf(source, {
          disableNativeImportFallback: true,
          modules,
        })
      ).error?.message,
    ).toContain('"node:path" is not registered');
    expect(
      (
        await sicf('import {missing} from "custom"\n\n# Root', {
          modules,
        })
      ).error?.message,
    ).toContain('"missing" is not registered');
    expect(
      (
        await sicf('export const missing = await import("./Note.mdx")', {
          modules: {},
        })
      ).error?.message,
    ).toContain("not registered in this document instance");
    expect(
      (
        await sicf('export const key = await import("./relative")', {
          mdxOptions: { baseUrl: undefined },
        })
      ).error?.message,
    ).toContain("baseUrl");
  });

  it("preserves root metadata, inherited scope, child frontmatter and original nested baseUrl", async () => {
    const child = url("nested/child.mdx");
    const nestedNote = url("nested/Note.mdx");
    const plugin: Plugin<[], Root> = () => (_tree, file) => {
      file.data.local = getSourceInstance(file)?.instanceId ?? "root";
    };

    const result = await sicf(
      '---\ntitle: Parent\n---\nimport Child from "./nested/child.mdx"\n\n<Child />\n\n<Child />\n\n{frontmatter.title}:{local}',
      {
        sources: {
          [child]:
            "---\ntitle: Child\n---\n" +
            importNote +
            "{frontmatter.title}:{local}:{shared}\n\n<Note />",
          [nestedNote]: "## Nested",
        },
        parseFrontmatter: true,
        scope: { shared: "inherited" },
        vfileDataIntoScope: "local",
        mdxOptions: { remarkPlugins: [plugin] },
      },
    );
    const output = html(result);
    expect(output).toContain("Child:root:inherited");
    expect(output).toContain('id="note-nested"');
    expect(output).toContain('id="note-1-nested"');
    expect(output).toContain("Parent:root");
    expect(result.scope).toEqual({ shared: "inherited", local: "root" });
    expect(result.frontmatter).toEqual({ title: "Parent" });
  });

  it("defers invalid relative imports to MRF and accepts empty plugin-generated ESM", async () => {
    expect(
      (await sicf(importNote + "<Note />", { mdxOptions: { baseUrl: undefined } })).error
        ?.message,
    ).toContain("baseUrl");
    const emptyEsm: Plugin<[], HastRoot> = () => (tree) => {
      tree.children.unshift({ type: "mdxjsEsm", value: "" });
    };

    expect(
      html(await sicf(twice, { mdxOptions: { rehypePlugins: [emptyEsm, headingIds] } })),
    ).toContain('id="note-1-note"');
    const selected = await sicf(twice, {
      vfileDataIntoScope: [
        "SicfSourceInstance1",
        { name: "custom", as: "SicfSourceInstance2" },
      ],
    });
    expect(html(selected)).toContain('id="note-1-note"');
  });

  it("validates raw keys and values, supports bare keys, and handles format policy", async () => {
    expect(
      (await sicf(importNote + "<Note />", { sources: { [note]: 1 } as unknown as Sources }))
        .error?.message,
    ).toContain("raw MDX source string");
    expect(
      (
        await sicf('import Note from "note"\n\n<Note />', {
          sources: { note: "## Note" },
          mdxOptions: { baseUrl: undefined },
        })
      ).error?.message,
    ).toContain("valid mdxOptions.baseUrl");
    const nonCanonical = "https://CONTENT.example/Note.mdx";
    expect(
      (
        await sicf(`import Note from "${nonCanonical}"\n\n<Note />`, {
          sources: { [nonCanonical]: "## Note" },
        })
      ).error?.message,
    ).toContain("canonical URL");
    expect(
      html(await sicf('import Note from "note"\n\n<Note />', { sources: { note: "## Note" } })),
    ).toContain('id="note-note"');
    const read = vi.fn(() => "## Note");
    const sources = Object.defineProperty({}, note, { get: read });
    const result = await sicf(twice, { sources, mdxOptions: { format: "md" } });
    expect(html(result)).toContain("import Note from &quot;./Note.mdx&quot;;");
    expect(read).not.toHaveBeenCalled();
    expect(
      html(await sicf(twice, { sources, disableImports: true, mdxOptions: { format: "md" } })),
    ).toContain("import Note from &quot;./Note.mdx&quot;;");
    expect(
      html(
        await sicf(new VFile({ path: "article.md", value: twice }), {
          sources,
          mdxOptions: { format: "detect" },
        }),
      ),
    ).toContain("import Note from &quot;./Note.mdx&quot;;");
    expect(read).not.toHaveBeenCalled();
    expect(
      html(
        await sicf(new VFile({ path: "article.mdx", value: twice }), {
          sources,
          mdxOptions: { format: "detect" },
        }),
      ),
    ).toContain('id="note-1-note"');
    expect(read).toHaveBeenCalledTimes(1);
    for (const specifier of ["./raw.md", "raw"]) {
      const source = `import Note from "${specifier}"\n\n<Note />\n\n<Note />`;
      const key = specifier.startsWith(".") ? url(specifier) : specifier;
      expect(
        html(
          await sicf(source, {
            sources: { [key]: "## Raw" },
            mdxOptions: { format: "detect" },
          }),
        ),
      ).toContain('id="raw-1-raw"');
    }

    expect(
      html(await sicf('import Note from "./Note.mdx"\n\n# Root', { disableImports: true })),
    ).toBe('<h1 id="root">Root</h1>');
  });

  it("counts independent compilations including unzoned dependencies and stops before reading the rejected source", async () => {
    const repeated = Array.from({ length: 256 }, () => "<Note />").join("\n\n");
    const exact = await sicf(importNote + repeated);
    expect(html(exact)).toContain('id="note-255-note"');

    // Count module-only compilations too. The 257th distinct key must not be read.
    const reads = vi.fn(() => "## Unread");
    const sources: Record<string, string> = {};
    const imports = Array.from({ length: 256 }, (_, i) => {
      sources[url(`module${i}.mdx`)] = "export const value = 1";
      return `import "./module${i}.mdx"`;
    });
    Object.defineProperty(sources, url("limit.mdx"), { get: reads });
    const rejected = await sicf(imports.join("\n") + '\nimport "./limit.mdx"\n\n# Root', {
      sources,
    });
    expect(rejected.error?.message).toContain("Maximum source compilations (256)");
    expect(reads).not.toHaveBeenCalled();
    const nested: Record<string, string> = {};
    for (let i = 1; i <= 100; i++)
      nested[url(`d${i}.mdx`)] = `import Next from "./d${i + 1}.mdx"\n\n<Next />`;
    const leaf = nested[url("d100.mdx")];
    nested[url("d100.mdx")] = "## End";
    expect(
      html(await sicf('import Next from "./d1.mdx"\n\n<Next />', { sources: nested })),
    ).toContain("End</h2>");
    nested[url("d100.mdx")] = leaf;
    const readDepth = vi.fn(() => "## Unread");
    Object.defineProperty(nested, url("d101.mdx"), { get: readDepth });
    expect(
      (await sicf('import Next from "./d1.mdx"\n\n<Next />', { sources: nested })).error
        ?.message,
    ).toContain("Maximum source instance depth (100)");
    expect(readDepth).not.toHaveBeenCalled();
  }, 20000);

  it("checks cycles by canonical key, including module-only branches and the root", async () => {
    expect(
      (await sicf(importNote + "<Note />", { sources: { [note]: importNote + "<Note />" } }))
        .error?.message,
    ).toContain(`${note} -> ${note}`);
    expect(
      (
        await sicf(importNote + "<Note />", {
          sources: { [note]: 'import "./article.mdx"\n\n## Note', [baseUrl]: "# Root" },
        })
      ).error?.message,
    ).toContain(`${baseUrl} -> ${note} -> ${baseUrl}`);
  });
});
