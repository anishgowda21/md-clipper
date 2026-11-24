import type { CopyResultMessage } from "./messages";
import { loadSettings, saveSettings, type Settings } from "./settings";

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const pageEl = must<HTMLElement>("page");
const button = must<HTMLButtonElement>("scrape");
const statusEl = must<HTMLElement>("status");

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function initSettings(): Promise<void> {
  const settings = await loadSettings();
  const keys: (keyof Settings)[] = ["selectionFirst", "useReadability"];

  for (const key of keys) {
    const box = must<HTMLInputElement>(key);
    box.checked = settings[key];
    box.addEventListener("change", () => {
      void saveSettings({ [key]: box.checked });
    });
  }
}

async function init(): Promise<void> {
  const tab = await getActiveTab();
  pageEl.textContent = tab
    ? `${tab.title ?? "(no title)"}\n${tab.url ?? "(url unavailable)"}`
    : "No active tab";

  button.addEventListener("click", async () => {
    if (tab?.id === undefined) return;
    statusEl.textContent = "Working...";

    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
    } catch (error) {
      statusEl.textContent = `Can't scrape this page: ${String(error)}`;
    }
  });
}

chrome.runtime.onMessage.addListener((message: CopyResultMessage) => {
  if (message.type !== "copy-result") return;
  statusEl.textContent = message.ok
    ? `Copied ${message.chars} chars (${message.source})`
    : "Copy failed";
});

void init();
void initSettings();
