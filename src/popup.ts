import type { ClipMode, ExtractResult } from "./messages";
import { getUnsupportedPageReason } from "./page-guard";
import { loadSettings, saveSettings, type Settings } from "./settings";
import {
  buildMarkdownFilename,
  formatStatsSummary,
  getMarkdownStats,
} from "./stats";

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const pageEl = must<HTMLElement>("page");
const copyButton = must<HTMLButtonElement>("scrape");
const downloadButton = must<HTMLButtonElement>("download");
const pickButton = must<HTMLButtonElement>("pick");
const statusEl = must<HTMLElement>("status");
const previewPanel = must<HTMLDetailsElement>("previewPanel");
const previewEl = must<HTMLTextAreaElement>("preview");
const modeButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-mode]"),
);

const SETTING_KEYS: (keyof Settings)[] = [
  "selectionFirst",
  "useReadability",
  "stripBoilerplate",
  "includeFrontmatter",
  "includeImages",
  "includeLinks",
];

let activeMode: ClipMode = "auto";

function setControlsDisabled(disabled: boolean): void {
  copyButton.disabled = disabled;
  downloadButton.disabled = disabled;
  pickButton.disabled = disabled;
  for (const btn of modeButtons) {
    btn.disabled = disabled;
  }
}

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

function downloadMarkdown(markdown: string, filename: string): void {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function initSettings(onChange: () => void): Promise<void> {
  const settings = await loadSettings();

  for (const key of SETTING_KEYS) {
    const box = must<HTMLInputElement>(key);
    box.checked = settings[key];
    box.addEventListener("change", () => {
      void saveSettings({ [key]: box.checked });
      onChange();
    });
  }
}

function readSettingsFromUI(): Settings {
  return {
    selectionFirst: must<HTMLInputElement>("selectionFirst").checked,
    useReadability: must<HTMLInputElement>("useReadability").checked,
    stripBoilerplate: must<HTMLInputElement>("stripBoilerplate").checked,
    includeFrontmatter: must<HTMLInputElement>("includeFrontmatter").checked,
    includeImages: must<HTMLInputElement>("includeImages").checked,
    includeLinks: must<HTMLInputElement>("includeLinks").checked,
  };
}

async function extractFromTab(
  tabId: number,
  settings: Settings,
  mode: ClipMode,
): Promise<ExtractResult> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });

  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (currentSettings: Settings, clipMode: ClipMode): ExtractResult => {
      const fn = globalThis.__mdClipperExtract;
      if (typeof fn !== "function") {
        return { ok: false, error: "Extractor failed to initialize" };
      }
      return fn(currentSettings, clipMode);
    },
    args: [settings, mode],
  });

  if (!injection?.result) {
    return { ok: false, error: "No result returned from page" };
  }

  return injection.result;
}

async function launchPickerInTab(
  tabId: number,
  settings: Settings,
): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });

  await chrome.scripting.executeScript({
    target: { tabId },
    func: (currentSettings: Settings) => {
      globalThis.__mdClipperStartPicker?.(currentSettings);
    },
    args: [settings],
  });
}

async function init(): Promise<void> {
  let refreshPreview = (): void => {};

  const [tab] = await Promise.all([
    getActiveTab(),
    initSettings(() => refreshPreview()),
  ]);
  const displayUrl = tab?.url ?? tab?.pendingUrl;

  pageEl.textContent = tab
    ? `${tab.title ?? "(no title)"}\n${displayUrl ?? "(url unavailable)"}`
    : "No active tab";

  const unsupportedReason = getUnsupportedPageReason(tab);
  if (unsupportedReason) {
    setControlsDisabled(true);
    statusEl.textContent = unsupportedReason;
    return;
  }

  const tabId = tab!.id!;
  let extractionSeq = 0;

  async function runExtraction(): Promise<ExtractResult | null> {
    const seq = ++extractionSeq;
    setControlsDisabled(true);
    statusEl.textContent = "Working...";

    try {
      const result = await extractFromTab(
        tabId,
        readSettingsFromUI(),
        activeMode,
      );
      if (seq !== extractionSeq) return null;

      if (!result.ok) {
        previewEl.value = "";
        statusEl.textContent = `Extraction failed: ${result.error}`;
        return null;
      }

      if (!result.markdown.trim()) {
        previewEl.value = "";
        statusEl.textContent = "No content found to copy";
        return null;
      }

      previewEl.value = result.markdown;
      return result;
    } catch (error) {
      if (seq !== extractionSeq) return null;
      previewEl.value = "";
      const message = error instanceof Error ? error.message : String(error);
      statusEl.textContent = `Can't scrape this page: ${message}`;
      return null;
    } finally {
      if (seq === extractionSeq) {
        setControlsDisabled(false);
      }
    }
  }

  refreshPreview = () => {
    if (!previewPanel.open) return;
    void runExtraction().then((result) => {
      if (!result || !result.ok) return;
      const summary = formatStatsSummary(
        getMarkdownStats(result.markdown),
        result.source,
      );
      statusEl.textContent = `Preview: ${summary}`;
    });
  };

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.mode as ClipMode | undefined;
      if (!mode) return;
      activeMode = mode;
      for (const other of modeButtons) {
        other.setAttribute("aria-pressed", String(other === btn));
      }
      refreshPreview();
    });
  }

  previewPanel.addEventListener("toggle", () => {
    if (previewPanel.open) {
      refreshPreview();
    }
  });

  copyButton.addEventListener("click", async () => {
    const result = await runExtraction();
    if (!result || !result.ok) return;

    const copied = await copyText(result.markdown);
    if (!copied) {
      statusEl.textContent = "Copy failed";
      return;
    }
    const summary = formatStatsSummary(
      getMarkdownStats(result.markdown),
      result.source,
    );
    statusEl.textContent = `Copied ${summary}`;
  });

  downloadButton.addEventListener("click", async () => {
    const result = await runExtraction();
    if (!result || !result.ok) return;

    const filename = buildMarkdownFilename(
      result.title ?? tab?.title,
      result.url ?? displayUrl,
    );
    downloadMarkdown(result.markdown, filename);
    const summary = formatStatsSummary(
      getMarkdownStats(result.markdown),
      result.source,
    );
    statusEl.textContent = `Saved ${filename} · ${summary}`;
  });

  pickButton.addEventListener("click", async () => {
    setControlsDisabled(true);
    statusEl.textContent = "Starting element picker...";
    try {
      await launchPickerInTab(tabId, readSettingsFromUI());
      window.close();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      statusEl.textContent = `Can't start picker: ${message}`;
      setControlsDisabled(false);
    }
  });
}

void init().catch((error) => {
  setControlsDisabled(true);
  const message = error instanceof Error ? error.message : String(error);
  statusEl.textContent = `Failed to initialize: ${message}`;
});
