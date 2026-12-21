/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

// @vitest-environment node
import type { Root, RootContent } from "mdast";
import type { Root as HastRoot, RootContent as HastContent } from "hast";
import type { Plugin } from "unified";
import { VFile } from "vfile";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  evaluate,
  getSourceId,
  getSourceInstance,
  operateInComposedAst,
  operateOnlyInComposedAst,
  type EvaluateOptions,
  type SourceInstance,
} from "../src/rsc/index.js";

const loaded = vi.hoisted(() => ({ composition: 0, mdast: 0, hast: 0 }));
vi.mock("../src/lib/sicf/composed-ast.js", async (original) => {
  loaded.composition++;
  return original();
});
vi.mock("mdast-util-compose", async (original) => {
  loaded.mdast++;
  return original();
});
vi.mock("hast-util-compose", async (original) => {
  loaded.hast++;
  return original();
});

const baseUrl = "https://content.example/article.mdx";
const key = (path: string) => new URL(path, baseUrl).href;
const note = key("Note.mdx");
const intro = key("Intro.mdx");
const disclaimer = key("Disclaimer.mdx");
const importNote = 'import Note from "./Note.mdx"\n\n';
const twice = importNote + "<Note />\n\n<Note />";
const raw = { [note]: "## Note" };
const only = operateOnlyInComposedAst;

function sicf(source: string | VFile, options: EvaluateOptions = {}) {
  return evaluate({
    source,
    options: {
      enableSourceInstanceComposition: true,
      enableComposedAst: true,
      sources: raw,
      ...options,
      mdxOptions: { baseUrl, ...options.mdxOptions },
    },
  });
}

function html(result: Awaited<ReturnType<typeof evaluate>>) {
  expect(result.error?.message).toBeUndefined();
  return renderToStaticMarkup(result.content);
}

function collect<T extends Root | HastRoot>(trees: T[]) {
  return () => (tree: T) => {
    trees.push(tree);
  };
}

function summarize(tree: Root | HastRoot) {
  return tree.children
    .filter((node) => node.type !== "text")
    .map((node) => ({
      type: node.type,
      zone: getSourceInstance(node)?.instanceId,
      ...(node.type === "mdxJsxFlowElement" && { name: node.name }),
    }));
}

const headingIds: Plugin<[], HastRoot> = () => (tree) => {
  for (const node of tree.children) {
    if (node.type !== "element" || !/^h[1-6]$/.test(node.tagName)) continue;
    const zone = getSourceInstance(node);
    const title = node.children
      .map((child) => (child.type === "text" ? child.value : ""))
      .join("");
    node.properties.id = (zone ? zone.instanceId + "-" : "") + title.toLowerCase();
  }
};

describe("SICF CAST", () => {
  it("routes disabled registrations and loads only active analysis stages", async () => {
    const inspect = vi.fn<() => void>();
    const wrapped = only(inspect);
    expect(html(await sicf("# Root"))).toBe("<h1>Root</h1>");
    expect(
      html(
        await evaluate({
          source: "# Root",
          options: { enableSourceInstanceComposition: true, enableComposedAst: true },
        }),
      ),
    ).toBe("<h1>Root</h1>");
    expect(
      html(
        await sicf("# Root", {
          enableComposedAst: false,
          mdxOptions: { remarkPlugins: [[wrapped, false]] },
        }),
      ),
    ).toBe("<h1>Root</h1>");
    expect(inspect).not.toHaveBeenCalled();
    expect(loaded).toEqual({ composition: 0, mdast: 0, hast: 0 });
    const hast: HastRoot[] = [];
    expect(
      html(await sicf(twice, { mdxOptions: { rehypePlugins: [only(collect(hast))] } })),
    ).toBe("<h2>Note</h2>\n<h2>Note</h2>");
    expect(hast).toHaveLength(1);
    expect(loaded).toEqual({ composition: 1, mdast: 0, hast: 1 });
    const mdast: Root[] = [];
    await sicf(twice, { mdxOptions: { remarkPlugins: [only(collect(mdast))] } });
    expect(mdast).toHaveLength(1);
    expect(loaded).toEqual({ composition: 1, mdast: 1, hast: 1 });
    expect(
      (
        await sicf("# Root", {
          enableComposedAst: false,
          mdxOptions: { rehypePlugins: [only(collect(hast))] },
        })
      ).error?.message,
    ).toContain("requires enableComposedAst");
  });

  it("shares actual readable zones with ordinary plugins, preserves root identity and uses final heading IDs", async () => {
    // Warm the SCF utility accessors first: a SICF occurrence must never become an SCF source ID.
    const scfTrees: Root[] = [];
    const scfHast: HastRoot[] = [];
    const scfResult = await evaluate({
      source: twice,
      options: {
        enableSourceComposition: true,
        enableComposedAst: true,
        sources: raw,
        mdxOptions: {
          baseUrl,
          remarkPlugins: [only(collect(scfTrees))],
          rehypePlugins: [only(collect(scfHast))],
        },
      },
    });
    html(scfResult);
    expect(scfTrees[0].children.map(getSourceId)).toEqual([note, note]);
    expect(
      scfHast[0].children.filter((node) => node.type === "element").map(getSourceId),
    ).toEqual([note, note]);

    const zones = new Map<string, SourceInstance>();
    const ordinary: Root[] = [];
    const md: Root[] = [];
    const hs: HastRoot[] = [];
    const inspect: Plugin<[], Root> = () => (tree, file) => {
      ordinary.push(tree);
      const z = getSourceInstance(file);
      if (z) zones.set(z.instanceId, z);
    };

    const mutate: Plugin<[], Root> = () => (tree, file) => {
      md.push(tree);
      for (const node of tree.children) {
        const zone = getSourceInstance(node);
        expect(getSourceId(node)).toBe(zone?.sourceId);
        if (zone) expect(zone).toBe(zones.get(zone.instanceId));
      }

      expect(getSourceInstance(tree)).toBeUndefined();
      expect(getSourceInstance(file)).toBeUndefined();
      file.data.remarkDone = true;
      tree.children.push({
        type: "heading",
        depth: 2,
        children: [{ type: "text", value: "Analysis only" }],
      });
    };

    const toc: Plugin<[], HastRoot> = () => (tree, file) => {
      hs.push(tree);
      expect(file.data.remarkDone).toBe(true);
      const headings = tree.children.filter(
        (node): node is Extract<HastContent, { type: "element" }> =>
          node.type === "element" && /^h[1-6]$/.test(node.tagName),
      );
      const ids = headings.map((node) => node.properties.id);
      for (const node of headings) {
        const zone = getSourceInstance(node);
        if (zone) expect(zone).toBe(zones.get(zone.instanceId));
        expect(getSourceId(node)).toBe(zone?.sourceId);
      }

      file.data.ids = ids;
    };

    const source =
      'import Note from "./Note.mdx"\nimport Disclaimer from "./Disclaimer.mdx"\nimport Intro from "./Intro.mdx"\n\n# Root\n\n<Intro />\n\n<Disclaimer />\n\n<Note />\n\n<Disclaimer />';
    const result = await sicf(source, {
      sources: {
        ...raw,
        [intro]: importNote + "## Intro\n\n<Note />",
        [disclaimer]: importNote + "## Disclaimer\n\n<Note />",
      },
      vfileDataIntoScope: true,
      mdxOptions: {
        remarkPlugins: [inspect, only(mutate)],
        rehypePlugins: [headingIds, only(toc)],
      },
    });
    const ids = [
      "root",
      "intro-intro",
      "note-note",
      "disclaimer-disclaimer",
      "note-1-note",
      "note-2-note",
      "disclaimer-1-disclaimer",
      "note-3-note",
    ];
    expect([...html(result).matchAll(/id="([^"]+)"/g)].map((match) => match[1])).toEqual(ids);
    expect(result.scope).toEqual({ remarkDone: true, ids });
    expect(ordinary).toHaveLength(8);
    expect(md).toHaveLength(1);
    expect(hs).toHaveLength(1);
    expect(md[0].children.map((node) => getSourceInstance(node)?.instanceId)).toEqual([
      undefined,
      "intro",
      "note",
      "disclaimer",
      "note-1",
      "note-2",
      "disclaimer-1",
      "note-3",
      undefined,
    ]);
    expect(zones.get("note-1")?.parent).toBe(zones.get("disclaimer"));
    expect(ordinary.some((tree) => tree.children.includes(md[0].children[2]))).toBe(false);
    expect(scfTrees[0].children.map(getSourceId)).toEqual([note, note]);
  });

  it("passes replacement VFiles and trees in registration order, committing only final analysis data", async () => {
    const source = new VFile({ value: "# Root\n\n{summary}", path: "article.mdx" });
    const replacement = new VFile();
    const calls: (string | undefined)[] = [];
    const both: Plugin<[], Root> = () => (tree, file) => {
      calls.push(getSourceInstance(tree)?.instanceId);
      file.data.ordinary = true;
    };

    const replace: Plugin<[], Root> = () => (_tree, file, next) => {
      expect(String(file)).toBe("# Root\n\n{summary}");
      expect(file.path).toBe("article.mdx");
      file.data.discard = true;
      next(undefined, { type: "root", children: [] }, replacement);
    };

    const read: Plugin<[string], Root> = (text) => async (tree, file) => {
      expect(file).toBe(replacement);
      tree.children.push({ type: "paragraph", children: [{ type: "text", value: text }] });
      file.data.summary = tree.children.length;
    };

    const readHast: Plugin<[], HastRoot> = () => (_tree, file) => {
      expect(file).toBe(replacement);
      expect(file.data.summary).toBe(2);
      file.data.summary = "Done";
      file.message("analysis message");
    };

    const wrapped = only(read);
    const noTransform: Plugin = () => {};
    const result = await sicf(source, {
      vfileDataIntoScope: ["summary", "ordinary", "discard"],
      mdxOptions: {
        remarkPlugins: [
          operateInComposedAst(both),
          only(replace),
          [wrapped, "A"],
          { plugins: [[wrapped, "B"], only(noTransform)] },
        ],
        rehypePlugins: [only(readHast)],
      },
    });
    expect(html(result)).toBe("<h1>Root</h1>\nDone");
    expect(calls).toEqual([undefined, undefined]);
    expect(result.scope).toEqual({ summary: "Done", ordinary: true });
    expect(source.messages.map((message) => message.reason)).toContain("analysis message");
  });

  it("injects only selected composed fields, including a single field and an alias, after child execution", async () => {
    const ordinaryData: Plugin<[], HastRoot> = () => (_tree, file) => {
      file.data.summary = "inherited";
    };

    const collectData: Plugin<[], HastRoot> = () => (_tree, file) => {
      file.data.summary = "composed";
      file.data.unselected = "discard from scope";
    };

    for (const selection of ["summary", { name: "summary", as: "alias" }] as const) {
      const name = typeof selection === "string" ? selection : selection.as;
      const result = await sicf(importNote + `<Note />\n\n{${name}}`, {
        scope: { [name]: "inherited" },
        sources: { [note]: `{${name}}` },
        vfileDataIntoScope: selection,
        mdxOptions: { rehypePlugins: [ordinaryData, only(collectData)] },
      });
      expect(html(result)).toBe("inherited\ncomposed");
      expect(result.scope).toEqual({ [name]: "composed" });
    }
  });

  it.each(["remove", "reverse", "clone", "add", "rebind"] as const)(
    "maps surviving occurrences by identity when ordinary rehype transforms sites (%s)",
    async (action) => {
      const md: Root[] = [];
      const hs: HastRoot[] = [];
      const edit: Plugin<[], HastRoot> = () => (tree, file) => {
        if (getSourceInstance(file)) return;
        const sites = tree.children.filter((node) => node.type === "mdxJsxFlowElement");
        if (action === "remove")
          tree.children = tree.children.filter((node) => node !== sites[0]);
        if (action === "reverse") tree.children.reverse();
        if (action === "clone")
          tree.children = tree.children.map((node) =>
            node === sites[0] ? structuredClone(node) : node,
          );
        if (action === "add")
          tree.children.push({
            type: "mdxJsxFlowElement",
            name: "Note",
            attributes: [],
            children: [],
          });
        if (action === "rebind") sites[0].name = "Other";
      };

      const result = await sicf('import Other from "./Other.mdx"\n' + twice, {
        sources: { ...raw, [key("Other.mdx")]: "## Other" },
        mdxOptions: {
          remarkPlugins: [only(collect(md))],
          rehypePlugins: [edit, headingIds, only(collect(hs))],
        },
      });
      const h = html(result);
      const heading = (zone: string) => ({ type: "heading", zone });
      const opaque = { type: "mdxJsxFlowElement", zone: undefined, name: "Note" };
      const expected = {
        remove: [opaque, heading("note")],
        reverse: [heading("note-1"), heading("note")],
        clone: [opaque, heading("note-1")],
        add: [heading("note"), heading("note-1")],
        rebind: [opaque, heading("note")],
      };
      expect(summarize(md[0])).toEqual(expected[action]);
      const hastZones = {
        remove: ["note"],
        reverse: ["note", "note-1"],
        clone: ["note", "note-1"],
        add: ["note", "note-1", "note-2"],
        rebind: ["other", "note"],
      };
      expect(summarize(hs[0])).toEqual(
        hastZones[action].map((zone) => ({ type: "element", zone })),
      );
      expect(h).toContain('id="note-note"');
      expect(h).not.toContain("SicfSourceInstance");
    },
  );

  it("supports frozen and positionless remark use-sites without internal AST metadata", async () => {
    const md: Root[] = [];
    const add: Plugin<[], Root> = () => (tree, file) => {
      if (getSourceInstance(file)) return;
      const site: RootContent = {
        type: "mdxJsxFlowElement",
        name: "Note",
        attributes: [],
        children: [],
      };
      tree.children.push(Object.freeze(site));
    };

    const check: Plugin<[], HastRoot> = () => (tree, file) => {
      if (getSourceInstance(file)) return;
      for (const node of tree.children) {
        if (node.type === "mdxJsxFlowElement")
          expect(Object.keys(node).sort()).toEqual(["attributes", "children", "name", "type"]);
      }
    };

    const result = await sicf(importNote + "# Root", {
      mdxOptions: { remarkPlugins: [add, only(collect(md))], rehypePlugins: [check] },
    });
    expect(html(result)).toBe("<h1>Root</h1>\n<h2>Note</h2>");
    expect(summarize(md[0])).toEqual([
      { type: "heading", zone: undefined },
      { type: "heading", zone: "note" },
    ]);
  });

  it("does not assign one zone to shared earlier mdast sites that lower twice", async () => {
    const md: Root[] = [];
    const hs: HastRoot[] = [];
    const share: Plugin<[], Root> = () => (tree, file) => {
      if (getSourceInstance(file)) return;
      const site = tree.children.find((node) => node.type === "mdxJsxFlowElement");
      if (!site) throw Error("Expected site");
      tree.children.push(site);
    };

    const result = await sicf(importNote + "<Note />", {
      mdxOptions: {
        remarkPlugins: [share, only(collect(md))],
        rehypePlugins: [only(collect(hs))],
      },
    });
    expect(html(result)).toBe("<h2>Note</h2>\n<h2>Note</h2>");
    expect(summarize(md[0])).toEqual(
      Array(2).fill({ type: "mdxJsxFlowElement", zone: undefined, name: "Note" }),
    );
    expect(summarize(hs[0])).toEqual([
      { type: "element", zone: "note" },
      { type: "element", zone: "note-1" },
    ]);
  });

  it.each(["single", "array", "omit", "replace"] as const)(
    "delegates custom MDX lowering handlers (%s)",
    async (kind) => {
      const md: Root[] = [];
      const hs: HastRoot[] = [];
      const result = await sicf(importNote + "<Note />", {
        mdxOptions: {
          remarkRehypeOptions: {
            handlers: {
              mdxJsxFlowElement(
                state,
                node: Extract<RootContent, { type: "mdxJsxFlowElement" }>,
              ) {
                const lowered = {
                  ...structuredClone({ ...node, children: [] }),
                  children: state.all(node),
                };
                if (kind === "omit") return undefined;
                if (kind === "replace")
                  return {
                    type: "element",
                    tagName: "p",
                    properties: {},
                    children: [{ type: "text", value: "Replacement" }],
                  };
                return kind === "array" ? [lowered] : lowered;
              },
            },
          },
          remarkPlugins: [only(collect(md))],
          rehypePlugins: [only(collect(hs))],
        },
      });
      expect(html(result)).toBe(
        kind === "omit" ? "" : kind === "replace" ? "<p>Replacement</p>" : "<h2>Note</h2>",
      );
      expect(summarize(md[0])).toEqual(
        kind === "single"
          ? [{ type: "heading", zone: "note" }]
          : [{ type: "mdxJsxFlowElement", name: "Note", zone: undefined }],
      );
      expect(summarize(hs[0])).toEqual(
        kind === "omit"
          ? []
          : [{ type: "element", zone: kind === "replace" ? undefined : "note" }],
      );
    },
  );

  it("leaves ineligible and module-only source usage opaque", async () => {
    const md: Root[] = [];
    const hs: HastRoot[] = [];
    const source =
      'import Note from "./Note.mdx"\nimport {value} from "./module.mdx"\n\n<Note>\n\nBody\n\n</Note>\n\n<div />\n\n<>\n\nFragment\n\n</>\n\n<External />\n\n{value}';
    const result = await evaluate({
      source,
      components: { External: () => null },
      options: {
        enableSourceInstanceComposition: true,
        enableComposedAst: true,
        sources: {
          ...raw,
          [key("module.mdx")]: importNote + "export const value = 42\n\n<Note />",
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [only(collect(md))],
          rehypePlugins: [only(collect(hs))],
        },
      },
    });
    expect(html(result)).toContain("42");
    expect(summarize(md[0]).map((node) => node.zone)).toEqual(
      Array(summarize(md[0]).length).fill(undefined),
    );
    expect(summarize(hs[0]).map((node) => node.zone)).toEqual(
      Array(summarize(hs[0]).length).fill(undefined),
    );
    expect(
      summarize(md[0])
        .filter((node) => node.type === "mdxJsxFlowElement")
        .map((node) => node.name),
    ).toEqual(["Note", "div", null, "External"]);
  });

  it.each(["md", "detect"] as const)(
    "keeps Markdown analysis root-only (%s)",
    async (format) => {
      const md: Root[] = [];
      const hs: HastRoot[] = [];
      const read = vi.fn(() => "## Note");
      const sources = Object.defineProperty({}, note, { get: read });
      const result = await sicf(new VFile({ value: twice, path: "article.md" }), {
        sources,
        mdxOptions: {
          format,
          remarkPlugins: [only(collect(md))],
          rehypePlugins: [only(collect(hs))],
        },
      });
      expect(html(result)).toContain("import Note");
      expect(
        [...md[0].children, ...hs[0].children].every(
          (node) => getSourceInstance(node) === undefined,
        ),
      ).toBe(true);
      expect(read).not.toHaveBeenCalled();
    },
  );

  it("defers capture failures until the stage uses a snapshot and preserves child execution error precedence", async () => {
    const md: Root[] = [];
    const unsafe: Plugin<[], Root> = () => (tree) => {
      if (getSourceInstance(tree)) Object.assign(tree, { data: { unsafe: () => {} } });
    };

    const opaque: Plugin<[], HastRoot> = () => (tree, file) => {
      if (getSourceInstance(file)) return;
      tree.children = tree.children.map((node) =>
        node.type === "mdxJsxFlowElement" ? structuredClone(node) : node,
      );
    };

    const plugins = [unsafe, only(collect(md))];
    const failed = await sicf(twice, { mdxOptions: { remarkPlugins: plugins } });
    expect(failed.error?.message).toContain('Cannot capture "note"');
    expect(failed.error?.message).toContain("[mdast-util-compose]");
    expect(
      html(
        await sicf(twice, { mdxOptions: { remarkPlugins: plugins, rehypePlugins: [opaque] } }),
      ),
    ).toBe("<h2>Note</h2>\n<h2>Note</h2>");
    expect(summarize(md[0]).map((node) => node.name)).toEqual(["Note", "Note"]);
    const order = await sicf(twice, {
      sources: { [note]: "export const value = fail()\n\n## Note" },
      scope: {
        fail() {
          throw Error("child execution");
        },
      },
      mdxOptions: { remarkPlugins: plugins },
    });
    expect(order.error?.message).toBe("child execution");
  });

  it("reports unsafe root metadata, including a named VFile", async () => {
    const unsafe: Plugin<[], Root> = () => (tree) => {
      Object.assign(tree, { data: { unsafe: () => {} } });
    };

    for (const [source, label] of [
      ["# Root", "the root document"],
      [new VFile({ value: twice, path: "article.mdx" }), "article.mdx"],
    ] as const) {
      const result = await sicf(source, {
        mdxOptions: { remarkPlugins: [unsafe, only(collect([] as Root[]))] },
      });
      expect(result.error?.message).toContain(`Cannot capture "${label}"`);
    }
  });

  it("wraps composition utility expansion errors", async () => {
    const wide: Plugin<[], Root> = () => (tree) => {
      if (getSourceInstance(tree))
        Object.assign((tree.children[0].data ??= {}), {
          custom: Array<string>(180_000).fill("data"),
        });
    };

    const repeats = importNote + Array<string>(30).fill("<Note />").join("\n\n");
    const result = await sicf(repeats, {
      mdxOptions: { remarkPlugins: [wide, only(collect([] as Root[]))] },
    });
    expect(result.error?.message).toContain("[composed ast in mdx] [mdast-util-compose]");
    expect(result.error?.message).toMatch(/aggregate|total|budget|limit/i);
  }, 20000);

  it("rejects composed scope collisions with private bindings and does not commit failed analysis", async () => {
    const collision: Plugin<[], HastRoot> = () => (_tree, file) => {
      file.data.SicfSourceInstance1 = "collision";
    };

    const result = await sicf(twice, {
      vfileDataIntoScope: true,
      mdxOptions: { rehypePlugins: [only(collision)] },
    });
    expect(result.error?.message).toContain("Scope conflicts with generated instance binding");
    const fail: Plugin<[], HastRoot> = () => () => {
      throw Error("analysis failed");
    };

    const data: Plugin<[], Root> = () => (_tree, file) => {
      file.data.summary = "not committed";
    };

    const file = new VFile(twice);
    const failed = await sicf(file, {
      vfileDataIntoScope: true,
      mdxOptions: { remarkPlugins: [only(data)], rehypePlugins: [only(fail)] },
    });
    expect(failed.error?.message).toBe("analysis failed");
    expect(file.data.summary).toBeUndefined();
    expect(failed.scope.summary).toBeUndefined();
  });
});
