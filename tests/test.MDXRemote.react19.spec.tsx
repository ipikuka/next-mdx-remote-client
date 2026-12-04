import { MDXRemote } from "../src/rsc";

import { renderToStringFromStream } from "./utils";
import { registerMDXRemoteTests } from "./test.MDXRemote.suite";

registerMDXRemoteTests((props, options) => {
  return renderToStringFromStream(<MDXRemote {...props} />, options);
});
