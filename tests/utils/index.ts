import type { ReactElement } from "react";
import reactDom from "react-dom/server";
import { PassThrough } from "stream";

export type RenderOptions = {
  stripReactSSRComments?: boolean;
};

/**
 * Render a React element to a string using streaming SSR.
 * @param element React element to render
 * @param options If stripReactSSRComments is true, removes <!-- --> or <!--$--> inserted by React streaming SSR
 */
export async function renderToStringFromStream(
  element: ReactElement,
  options: RenderOptions = {},
) {
  const { stripReactSSRComments } = options;

  return new Promise<string>((resolve, reject) => {
    const stream = new PassThrough();
    let html = "";
    let failed = false;
    let abort: (() => void) | undefined;

    const fail = (error: unknown) => {
      if (failed) return;
      failed = true;
      reject(error);
      stream.destroy();
      // Abort outside React's error callback, including errors before the handle is assigned.
      queueMicrotask(() => abort?.());
    };

    stream.setEncoding("utf8");
    stream.on("data", (chunk) => (html += chunk));
    stream.on("end", () => {
      if (failed) return;
      if (stripReactSSRComments) {
        // Remove internal markers <!-- --> and streaming root markers <!--$--> / <!--/$-->
        html = html
          .replace(/<!--\$-->/g, "")
          .replace(/<!--\/\$-->/g, "")
          .replace(/<!--\s*-->/g, "");
      }
      resolve(html);
    });
    stream.on("error", fail);

    // Server rendering does not require act(), whose export differs across React 18 versions.
    try {
      const renderer = reactDom.renderToPipeableStream(element, {
        onAllReady() {
          if (!failed) renderer.pipe(stream);
        },
        onError: fail,
      });
      abort = renderer.abort;
    } catch (error) {
      fail(error);
    }
  });
}
