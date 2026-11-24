import type { ExtractResult } from "./messages";
import { getUnsupportedPageReason } from "./page-guard";
import { loadSettings, saveSettings, type Settings } from "./settings";

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const pageEl = must<HTMLElement>("page");
const button = must<HTMLButtonElement>("scrape");
const statusEl = must<HTMLElement>("status");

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

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function initSettings(): Promise<void> {
  const settings = await loadSettings();
  const keys: (keyof Settings)[] = [
    "selectionFirst",
    "useReadability",
    "stripBoilerplate",
  ];

  for (const key of keys) {
    const box = must<HTMLInputElement>(key);
    box.checked = settings[key];
    box.addEventListener("change", () => {
      void saveSettings({ [key]: box.checked });
    });
  }
}

function readSettingsFromUI(): Settings {
  return {
    selectionFirst: must<HTMLInputElement>("selectionFirst").checked,
    useReadability: must<HTMLInputElement>("useReadability").checked,
    stripBoilerplate: must<HTMLInputElement>("stripBoilerplate").checked,
  };
}

async function extractFromTab(
  tabId: number,
  settings: Settings,
): Promise<ExtractResult> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });

  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (currentSettings: Settings): ExtractResult => {
      const fn = globalThis.__mdClipperExtract;
      if (typeof fn !== "function") {
        return { ok: false, error: "Extractor failed to initialize" };
      }
      return fn(currentSettings);
    },
    args: [settings],
  });

  if (!injection?.result) {
    return { ok: false, error: "No result returned from page" };
  }

  return injection.result;
}

async function init(): Promise<void> {
  const [tab] = await Promise.all([getActiveTab(), initSettings()]);
  const displayUrl = tab?.url ?? tab?.pendingUrl;

  pageEl.textContent = tab
    ? `${tab.title ?? "(no title)"}\n${displayUrl ?? "(url unavailable)"}`
    : "No active tab";

  const unsupportedReason = getUnsupportedPageReason(tab);
  if (unsupportedReason) {
    button.disabled = true;
    statusEl.textContent = unsupportedReason;
    return;
  }

  const tabId = tab!.id!;
  button.addEventListener("click", async () => {
    button.disabled = true;
    statusEl.textContent = "Working...";

    try {
      const result = await extractFromTab(tabId, readSettingsFromUI());

      if (!result.ok) {
        statusEl.textContent = `Extraction failed: ${result.error}`;
        return;
      }

      if (!result.markdown.trim()) {
        statusEl.textContent = "No content found to copy";
        return;
      }

      const copied = await copyText(result.markdown);
      statusEl.textContent = copied
        ? `Copied ${result.markdown.length} chars (${result.source})`
        : "Copy failed";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      statusEl.textContent = `Can't scrape this page: ${message}`;
    } finally {
      button.disabled = false;
    }
  });
}

void init().catch((error) => {
  button.disabled = true;
  const message = error instanceof Error ? error.message : String(error);
  statusEl.textContent = `Failed to initialize: ${message}`;
});
