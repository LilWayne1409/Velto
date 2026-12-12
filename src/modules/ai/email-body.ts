import { parseFragment, type DefaultTreeAdapterMap } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
const ignoredElements = new Set(["script", "style", "head", "template", "svg"]);
const blockElements = new Set(["br", "p", "div", "li", "tr", "h1", "h2", "h3"]);

export function emailBodyForAnalysis(text: string | null, html: string | null) {
  if (text?.trim()) return text;
  if (!html) return "";

  const parts: string[] = [];
  const stack: Array<{ node: Node; closing: boolean }> = [{ node: parseFragment(html), closing: false }];
  while (stack.length) {
    const { node, closing } = stack.pop()!;
    if ("tagName" in node) {
      if (closing) {
        if (blockElements.has(node.tagName)) parts.push("\n");
        continue;
      }
      if (ignoredElements.has(node.tagName) || node.attrs.some((attribute) =>
        attribute.name === "hidden" ||
        (attribute.name === "style" && /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attribute.value)),
      )) continue;
      if (blockElements.has(node.tagName)) parts.push("\n");
      stack.push({ node, closing: true });
    }
    if ("value" in node) parts.push(node.value);
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        stack.push({ node: node.childNodes[i], closing: false });
      }
    }
  }
  return parts.join("").replace(/\n{3,}/g, "\n\n").trim();
}
