import type { CopyResultMessage } from "./messages";

async function flashBadge(tabId: number, ok: boolean): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: ok ? "#2e7d32" : "#c62828",
  });
  await chrome.action.setBadgeText({ tabId, text: ok ? "OK" : "ERR" });
  setTimeout(() => {
    void chrome.action.setBadgeText({ tabId, text: "" });
  }, 2000);
}

chrome.runtime.onMessage.addListener((message: CopyResultMessage, sender) => {
  if (message.type !== "copy-result") return;

  console.log(
    `Copy ${message.ok ? "succeeded" : "failed"}: ${message.chars} chars (${message.source})`,
  );

  if (sender.tab?.id !== undefined) void flashBadge(sender.tab.id, message.ok);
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
