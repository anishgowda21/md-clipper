import TurndownService from "turndown";
import type { ContentSource, CopyResultMessage } from "./messages";
import { Readability } from "@mozilla/readability";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function createTurndown(): TurndownService {
  const service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });
  service.remove(["script", "style", "noscript", "iframe"]);
  service.remove((node) => node.nodeName.toLowerCase() === "svg");
  return service;
}

function cloneForReadability(): Document {
  const clone = document.cloneNode(true) as Document;
  for (const script of clone.querySelectorAll("script")) script.remove();
  for (const el of clone.querySelectorAll("*")) {
    for (const name of el.getAttributeNames()) {
      if (name.startsWith("on")) el.removeAttribute(name);
    }
  }
  return clone;
}

function convert(turndown: TurndownService): {
  markdown: string;
  source: ContentSource;
} {
  // 1. Selection wins
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
    const holder = document.createElement("div");
    for (let i = 0; i < selection.rangeCount; i++) {
      holder.append(selection.getRangeAt(i).cloneContents());
    }
    return { markdown: turndown.turndown(holder), source: "selection" };
  }

  // 2. Main article, if Readability can find one.
  // Readability mutates the document it gets, so give it a clone.
  const article = new Readability(cloneForReadability()).parse();
  if (article?.content) {
    const heading = article.title ? `# ${article.title}\n\n` : "";
    return {
      markdown: heading + turndown.turndown(article.content),
      source: "article",
    };
  }

  // 3. Whole page
  return { markdown: turndown.turndown(document.body), source: "page" };
}

async function main(): Promise<void> {
  const { markdown, source } = convert(createTurndown());
  const ok = await copyText(markdown);

  const message: CopyResultMessage = {
    type: "copy-result",
    ok,
    chars: markdown.length,
    source,
  };
  void chrome.runtime.sendMessage(message);
}

void main();
