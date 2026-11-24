import type { PageInfoMessage } from "./messages";

chrome.runtime.onMessage.addListener((message: PageInfoMessage) => {
  if (message.type === "page-info") {
    console.log("Page info:", message);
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
