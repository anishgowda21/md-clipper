import TurndownService from "turndown";
import type { MarkdownMessage } from "./messages";

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
});

turndown.remove(["script", "style", "noscript", "iframe"]);
turndown.remove((node) => node.nodeName.toLowerCase() === "svg");

const message: MarkdownMessage = {
  type: "markdown",
  title: document.title,
  url: location.href,
  markdown: turndown.turndown(document.body),
};

void chrome.runtime.sendMessage(message);
