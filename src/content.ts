import TurndownService from "turndown";
import type { CopyResultMessage } from "./messages";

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

async function main(): Promise<void> {
  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });
  turndown.remove(["script", "style", "noscript", "iframe"]);
  turndown.remove((node) => node.nodeName.toLowerCase() === "svg");

  const markdown = turndown.turndown(document.body);
  const ok = await copyText(markdown);

  const message: CopyResultMessage = {
    type: "copy-result",
    ok,
    chars: markdown.length,
  };
  void chrome.runtime.sendMessage(message);
}

void main();
