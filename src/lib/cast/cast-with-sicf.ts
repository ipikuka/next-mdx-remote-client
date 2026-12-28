/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Root as MdastRoot, Node } from "mdast-util-compose";
import type { Root as HastRoot } from "hast-util-compose";
import type {} from "mdast-util-mdx";
import { VFile } from "vfile";
import { transform, type Transformer } from "unified-ast-transform";

import { defaultBindings, type ObserveInstance } from "../sicf/plan-instances.js";
import {
  recordedSourceInstance,
  registerSourceInstance,
  type SourceInstance,
} from "../sicf/source-instance.js";
import {
  openTreeScope,
  registerSourceDeclarations,
  shareSourceContext,
} from "../source-context.js";
import type { ComposedRegistration } from "./operate-in-cast.js";
import type { CompileMdxOptions } from "../types.js";
import { passVfileDataIntoScope, type VfileDataIntoScope } from "../util.js";
import type { Sources } from "../../rsc/types.js";

type Root = MdastRoot | HastRoot;
type SyntaxNode = Root | MdastRoot["children"][number] | HastRoot["children"][number];
type FlowSite = Extract<SyntaxNode, { type: "mdxJsxFlowElement" }>;
type MdastSite = Extract<MdastRoot["children"][number], { type: "mdxJsxFlowElement" }>;
type RehypeOptions = NonNullable<CompileMdxOptions["remarkRehypeOptions"]>;
type Handler = NonNullable<NonNullable<RehypeOptions["handlers"]>["mdxJsxFlowElement"]>;
type Snapshot<T extends Root> =
  { tree: T; error?: undefined } | { tree?: undefined; error: Error };

const prefix = "[composed ast in mdx]";

/** Pair only flow use-sites across a validated, detached snapshot; remove analysis ESM. */
function snapshotSites(original: SyntaxNode, copy: SyntaxNode) {
  const sites = new WeakMap<object, FlowSite>();
  const seen = new WeakSet<object>();
  const pending: [SyntaxNode, SyntaxNode][] = [[original, copy]];
  for (let pair = pending.pop(); pair; pair = pending.pop()) {
    const [from, to] = pair;
    if (seen.has(from)) continue;
    seen.add(from);
    if (to.type === "mdxJsxFlowElement") sites.set(from, to);
    if ("children" in to) {
      // The validated clone has exactly the original structural children.
      const children = (from as Extract<SyntaxNode, { children: SyntaxNode[] }>).children;
      for (const [index, child] of children.entries())
        pending.push([child, to.children[index]]);
      const parent: { children: SyntaxNode[] } = to;
      parent.children = parent.children.filter((child) => child.type !== "mdxjsEsm");
    }
  }

  return sites;
}

/** Whether the node is `{props.children}`, which shows the children of a tag. */
function isChildrenSlot(node: Readonly<SyntaxNode>): boolean {
  if (node.type !== "mdxFlowExpression" && node.type !== "mdxTextExpression") return false;

  const statement = node.data?.estree?.body[0];
  if (statement?.type !== "ExpressionStatement") return false;

  const { expression } = statement;
  return (
    expression.type === "MemberExpression" &&
    !expression.computed &&
    expression.object.type === "Identifier" &&
    expression.object.name === "props" &&
    expression.property.type === "Identifier" &&
    expression.property.name === "children"
  );
}

function createStage<T extends Root>(
  utility: {
    name: "mdast-util-compose" | "hast-util-compose";
    clone: (tree: T) => T;
    compose: (
      tree: T,
      options: {
        sources: Readonly<Record<string, T>>;
        resolve: (node: Readonly<SyntaxNode>, sourceId?: string) => string | undefined;
      },
    ) => T;
    getSourceId: (node: Node) => string | undefined;
  },
  plugins: readonly ComposedRegistration[],
) {
  const documents = new Map<string, { snapshot: Snapshot<T>; zone: SourceInstance }>();
  const links = new WeakMap<object, SourceInstance | false>();
  let root: Snapshot<T>;

  function capture(tree: T, file: VFile, zone: SourceInstance | undefined) {
    let document: Snapshot<T>;
    let sites: WeakMap<object, FlowSite> | undefined;

    try {
      const copy = utility.clone(tree);
      registerSourceDeclarations(file, copy);
      sites = snapshotSites(tree, copy);
      document = { tree: copy };
    } catch (cause) {
      const label = zone?.instanceId ?? (file.path || "the root document");
      document = {
        error: new Error(
          `${prefix} Cannot capture ${JSON.stringify(label)}: ${String(cause)}`,
          {
            cause,
          },
        ),
      };
    }

    if (zone) documents.set(zone.instanceId, { snapshot: document, zone });
    else root = document;
    return sites;
  }

  function bind(site: FlowSite | undefined, zone: SourceInstance) {
    // A shared mdast node can lower into multiple independent HAST sites.
    // Never guess which occurrence belongs to the ambiguous earlier node.
    if (site) links.set(site, links.has(site) ? false : zone);
  }

  function assemble(): T {
    if (root.error) throw root.error;
    const sources = Object.create(null) as Record<string, T>;
    const zones = Object.create(null) as Record<string, SourceInstance | null>;
    const errors = new Map<string, Error>();
    for (const [id, { snapshot, zone }] of documents) {
      if (snapshot.error) errors.set(id, snapshot.error);
      else sources[id] = snapshot.tree;
      zones[id] = zone;
    }

    // The children of a tag such as <Card>…</Card> are one more source, which replaces
    // {props.children} in the instance. Their nodes belong to the document with the tag.
    // An instance ID cannot contain a colon.
    const childrenId = (instanceId: string) => `children:${instanceId}`;
    // Which document an expression belongs to, also when it is in the children of a tag.
    const owners = Object.create(null) as Record<string, string | undefined>;

    try {
      const tree = utility.compose(root.tree, {
        sources,
        resolve(node, sourceId) {
          if (sourceId !== undefined && isChildrenSlot(node)) {
            const owner = sourceId in owners ? owners[sourceId] : sourceId;
            const id = owner && childrenId(owner);
            return id && id in sources ? id : undefined;
          }

          const zone = links.get(node);
          if (!zone) return undefined;
          const error = errors.get(zone.instanceId);
          if (error) throw error;

          const { children } = node as FlowSite;
          if (children.length) {
            const id = childrenId(zone.instanceId);
            sources[id] = { type: "root", children } as Root as T;
            owners[id] = zone.parent?.instanceId;
            zones[id] = zone.parent ?? null;
          }

          return zone.instanceId;
        },
      });
      const pending: SyntaxNode[] = [tree];
      for (let node = pending.pop(); node; node = pending.pop()) {
        const id = utility.getSourceId(node);
        if (id !== undefined) registerSourceInstance(node, zones[id]);
        if ("children" in node) for (const child of node.children) pending.push(child);
      }

      return tree;
    } catch (cause) {
      if (cause instanceof Error && cause.message.startsWith(`[${utility.name}]`))
        throw new Error(`${prefix} ${cause.message}`, { cause });
      throw cause;
    }
  }

  async function run(analysis: VFile, observe: Transformer<T, T>): Promise<VFile> {
    const tree = assemble();
    documents.clear();
    const transformers: Transformer<T, T>[] = [observe];
    for (const [plugin, ...options] of plugins) {
      const initialize = plugin as (...options: unknown[]) => Transformer<T, T> | void;
      const transformer = initialize(...options);
      if (typeof transformer === "function") transformers.push(transformer);
    }

    const { file } = await transform(tree, analysis, transformers);
    return file;
  }

  return { capture, bind, run };
}

type Observation = {
  remarkRehypeOptions: CompileMdxOptions["remarkRehypeOptions"];
  captureRemark?: (tree: MdastRoot) => void;
  captureRehype?: (tree: HastRoot) => void;
  recordSite: ObserveInstance;
  bind: (key: string, child: SourceInstance) => void;
};

export type InstanceComposition = {
  observe: (
    file: VFile,
    zone: SourceInstance | undefined,
    baseUrl: string | URL | undefined,
    sources: Sources,
    options: CompileMdxOptions["remarkRehypeOptions"],
  ) => Observation;
  finish: (
    file: VFile,
    scope: Record<string, unknown>,
    selection: VfileDataIntoScope | undefined,
  ) => Promise<void>;
};

export async function createInstanceComposition(
  remarkPlugins: readonly ComposedRegistration[] | undefined,
  rehypePlugins: readonly ComposedRegistration[] | undefined,
  rootSource: string,
): Promise<InstanceComposition> {
  const remark = remarkPlugins
    ? await import("mdast-util-compose").then(({ cloneMdast, composeMdast, getSourceId }) =>
        createStage<MdastRoot>(
          { name: "mdast-util-compose", clone: cloneMdast, compose: composeMdast, getSourceId },
          remarkPlugins,
        ),
      )
    : undefined;
  const rehype = rehypePlugins
    ? await import("hast-util-compose").then(({ cloneHast, composeHast, getSourceId }) =>
        createStage<HastRoot>(
          { name: "hast-util-compose", clone: cloneHast, compose: composeHast, getSourceId },
          rehypePlugins,
        ),
      )
    : undefined;
  const files = new WeakMap<SourceInstance, VFile>();

  function observe(
    file: VFile,
    zone: SourceInstance | undefined,
    baseUrl: string | URL | undefined,
    sources: Sources,
    options: CompileMdxOptions["remarkRehypeOptions"],
  ): Observation {
    if (zone) files.set(zone, file);

    let mdastSites: WeakMap<object, FlowSite> | undefined;
    let hastSites: WeakMap<object, FlowSite> | undefined;
    let defaults = new Map<string, string>();
    const lowered = new WeakMap<object, { site: FlowSite; sourceId: string }>();
    const instances = Object.create(null) as Record<
      string,
      { mdast?: FlowSite; hast?: FlowSite }
    >;

    // MDX normally structured-clones a flow node in its passThrough handler.
    // Wrap just that lowering boundary to record the actual relationship
    // without markers, AST mutation, source positions or ordinal matching.
    const original = options?.handlers?.mdxJsxFlowElement;
    const handleFlow: Handler = (state, node: MdastSite, parent) => {
      const output = original
        ? original(state, node, parent)
        : { ...structuredClone({ ...node, children: [] }), children: state.all(node) };
      const site = mdastSites?.get(node);
      const sourceId =
        site?.name && !/^[a-z]/.test(site.name) ? defaults.get(site.name) : undefined;
      if (
        site &&
        sourceId !== undefined &&
        output &&
        !Array.isArray(output) &&
        output.type === "mdxJsxFlowElement"
      )
        lowered.set(output, { site, sourceId });
      return output;
    };

    const remarkRehypeOptions = remark
      ? { ...options, handlers: { ...options?.handlers, mdxJsxFlowElement: handleFlow } }
      : options;

    const captureRemark =
      remark &&
      ((tree: MdastRoot) => {
        mdastSites = remark.capture(tree, file, zone);
        if (mdastSites) defaults = defaultBindings(tree, baseUrl, sources);
      });

    const captureRehype =
      rehype &&
      ((tree: HastRoot) => {
        hastSites = rehype.capture(tree, file, zone);
      });

    const recordSite: ObserveInstance = (node, key, sourceId) => {
      const earlier = lowered.get(node);
      instances[key] = {
        mdast: earlier?.sourceId === sourceId ? earlier.site : undefined,
        hast: hastSites?.get(node),
      };
    };

    function bind(key: string, child: SourceInstance) {
      const sites = instances[key];
      remark?.bind(sites.mdast, child);
      rehype?.bind(sites.hast, child);
      delete instances[key];
    }

    return {
      remarkRehypeOptions,
      captureRemark,
      captureRehype,
      recordSite,
      bind,
    };
  }

  async function finish(
    file: VFile,
    scope: Record<string, unknown>,
    selection: VfileDataIntoScope | undefined,
  ): Promise<void> {
    // Composed nodes carry their zone; root-origin nodes belong to the root.
    const trees = openTreeScope((node) => {
      const zone = recordedSourceInstance(node);
      return zone ? files.get(zone) : file;
    });

    let output = new VFile({ value: rootSource, cwd: file.cwd, path: file.path });
    try {
      shareSourceContext(output, file);
      if (remark) output = await remark.run(output, trees.observe);
      shareSourceContext(output, file);
      if (rehype) output = await rehype.run(output, trees.observe);
    } finally {
      trees.close();
    }

    const keys = Object.keys(output.data);
    for (const key of keys) file.data[key] = output.data[key];
    for (const message of output.messages) file.messages.push(message);
    if (selection && keys.length) {
      const fields =
        selection === true ? keys : Array.isArray(selection) ? selection : [selection];
      passVfileDataIntoScope(
        file.data,
        fields.filter((field) => keys.includes(typeof field === "string" ? field : field.name)),
        scope,
      );
    }
  }

  return { observe, finish };
}
