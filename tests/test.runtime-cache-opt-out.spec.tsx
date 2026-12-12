import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ReactDOMServer from "react-dom/server";

import {
  hydrate,
  hydrateLazy,
  hydrateAsync,
  MDXClient,
  MDXClientLazy,
  MDXClientAsync,
  type HydrateProps,
} from "../src/csr";
import { serialize } from "../src/csr/serialize.js";
import { evaluate, MDXRemote } from "../src/rsc";

// Distinct sources keep the assertions independent of other tests' cache entries.
// Count actual function constructions, not execution time.
function countConstructions(
  calls: Array<Parameters<typeof Reflect.construct>>,
  marker: string,
) {
  return calls.filter(([, args]) => {
    const code: unknown = Array.from(args).at(-1);
    return typeof code === "string" && args[0] === "runMdxOptions" && code.includes(marker);
  }).length;
}

const cacheSettings = [
  { options: {}, constructions: 1 },
  { options: { disableRuntimeCache: false }, constructions: 1 },
  { options: { disableRuntimeCache: true }, constructions: 2 },
  { options: { disableRuntimeCache: true }, constructions: 3 },
  { options: { disableRuntimeCache: undefined }, constructions: 3 },
];

function fixture(marker: string) {
  return `---\ntitle: example\n---\n\nexport const payload = { value, title: frontmatter.title }\n\n# My ${marker} {value} {frontmatter.title}`;
}

const scope = { value: "Alice" };

describe.each([{ disableImports: false }, { disableImports: true }])(
  "RSC runtime cache opt-out (disableImports=$disableImports)",
  ({ disableImports }) => {
    test("evaluate preserves content, exports and data while bypassing construction reuse", async () => {
      const marker = `evaluate-cache-opt-out-${disableImports}`;
      const source = fixture(marker);
      const spy = vi.spyOn(Reflect, "construct");
      try {
        for (const setting of cacheSettings) {
          const result = await evaluate({
            source,
            options: { parseFrontmatter: true, scope, disableImports, ...setting.options },
          });
          expect(result.error).toBeUndefined();
          expect(result.mod).toEqual({
            default: result.content.type,
            payload: { value: "Alice", title: "example" },
          });
          expect(result.frontmatter).toEqual({ title: "example" });
          expect(result.scope).toEqual(scope);
          expect(ReactDOMServer.renderToStaticMarkup(result.content)).toBe(
            `<h1>My ${marker} Alice example</h1>`,
          );
          expect(countConstructions(spy.mock.calls, marker)).toBe(setting.constructions);
        }
      } finally {
        spy.mockRestore();
      }
    });

    test("MDXRemote accepts the option and preserves rendered content", async () => {
      const marker = `remote-cache-opt-out-${disableImports}`;
      const source = fixture(marker);
      const spy = vi.spyOn(Reflect, "construct");
      try {
        for (const setting of cacheSettings) {
          const content = await MDXRemote({
            source,
            options: { parseFrontmatter: true, scope, disableImports, ...setting.options },
          });
          expect(ReactDOMServer.renderToStaticMarkup(content)).toBe(
            `<h1>My ${marker} Alice example</h1>`,
          );
          expect(countConstructions(spy.mock.calls, marker)).toBe(setting.constructions);
        }
      } finally {
        spy.mockRestore();
      }
    });
  },
);

function Hydrated(props: HydrateProps) {
  const { content, error } = hydrate(props);
  if (error) throw error;
  return content;
}

function LazyHydrated(props: HydrateProps) {
  const { content, error } = hydrateLazy(props);
  if (error) throw error;
  return content;
}

function AsyncHydrated(props: HydrateProps) {
  const { content, error } = hydrateAsync(props);
  if (error) throw error;
  return content;
}

describe.each([
  { name: "hydrate", Client: Hydrated },
  { name: "hydrateLazy", Client: LazyHydrated },
  { name: "hydrateAsync", Client: AsyncHydrated },
  { name: "MDXClient", Client: MDXClient },
  { name: "MDXClientLazy", Client: MDXClientLazy },
  { name: "MDXClientAsync", Client: MDXClientAsync },
])("$name runtime cache opt-out", ({ name, Client }) => {
  test("accepts omitted, false and true values without changing content", async () => {
    const marker = `${name}-cache-opt-out`;
    const mdxSource = await serialize({
      source: fixture(marker),
      options: { parseFrontmatter: true, scope },
    });
    if ("error" in mdxSource) throw mdxSource.error;

    const spy = vi.spyOn(Reflect, "construct");
    try {
      for (const setting of cacheSettings) {
        const { unmount } = render(<Client {...mdxSource} {...setting.options} />);
        expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
          `My ${marker} Alice example`,
        );
        expect(countConstructions(spy.mock.calls, marker)).toBe(setting.constructions);
        unmount();
      }
    } finally {
      spy.mockRestore();
    }
  });
});

test.each([
  { disableRuntimeCache: false, constructions: 1 },
  { disableRuntimeCache: true, constructions: 2 },
])(
  "keeps sibling MDXClient scopes independent (disableRuntimeCache=$disableRuntimeCache)",
  async ({ disableRuntimeCache, constructions }) => {
    const marker = `composition-cache-opt-out-${disableRuntimeCache}`;
    const mdxSource = await serialize({ source: `# My ${marker} {value}` });
    if ("error" in mdxSource) throw mdxSource.error;

    const spy = vi.spyOn(Reflect, "construct");
    try {
      render(
        <>
          <MDXClient
            {...mdxSource}
            scope={{ value: "Alice" }}
            disableRuntimeCache={disableRuntimeCache}
          />
          <MDXClient
            {...mdxSource}
            scope={{ value: "Bob" }}
            disableRuntimeCache={disableRuntimeCache}
          />
        </>,
      );
      expect(screen.getByRole("heading", { name: `My ${marker} Alice` })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: `My ${marker} Bob` })).toBeInTheDocument();
      expect(countConstructions(spy.mock.calls, marker)).toBe(constructions);
    } finally {
      spy.mockRestore();
    }
  },
);
