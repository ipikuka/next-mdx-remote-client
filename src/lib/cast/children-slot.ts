/**
 * Copyright (c) @talatkuyuk AKA @ipikuka
 * SPDX-License-Identifier: MPL-2.0
 */

import type { Root as HastRoot } from "hast-util-compose";
import type { Root as MdastRoot } from "mdast-util-compose";
import type {} from "mdast-util-mdx";

type SyntaxNode =
  MdastRoot | MdastRoot["children"][number] | HastRoot | HastRoot["children"][number];

/** Whether the node is `{props.children}`, which shows the children of a tag. */
export function isChildrenSlot(node: Readonly<SyntaxNode>): boolean {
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
