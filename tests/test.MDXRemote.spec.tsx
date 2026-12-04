import { MDXRemote } from "../src/rsc";

import { renderToStringFromStream } from "./utils";
import { registerMDXRemoteTests } from "./test.MDXRemote.suite";

registerMDXRemoteTests(async (props, options) => {
  const element = await MDXRemote(props);

  return renderToStringFromStream(element, options);
});
