import type { MarkdownMessage } from "./messages";

chrome.runtime.onMessage.addListener((message: MarkdownMessage) => {
  if (message.type === "markdown") {
    console.log(`${message.title} (${message.url})`);
    console.log("Markdown length:", message.markdown.length);
    console.log(message.markdown.slice(0, 500));
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return;

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
  } catch (err) {
    console.error("Injection failed:", err);
  }
});
