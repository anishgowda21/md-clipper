import {
  convertDocument,
  convertElement,
  type ConversionContext,
} from "./convert";
import type { ClipMode, ExtractResult } from "./messages";
import { startElementPicker } from "./picker";
import type { Settings } from "./settings";
import {
  formatMarkdownLink,
  formatStatsSummary,
  getMarkdownStats,
} from "./stats";
import { showPageToast } from "./toast";

function createBrowserContext(): ConversionContext {
  return {
    document,
    window,
    url: window.location.href,
    baseUrl: document.baseURI,
    clippedAt: new Date().toISOString(),
    parseHtml: (html) => new DOMParser().parseFromString(html, "text/html"),
    getSelection: () => window.getSelection(),
  };
}

function extract(settings: Settings, mode: ClipMode = "auto"): ExtractResult {
  return convertDocument(createBrowserContext(), settings, mode);
}

async function copyTextInPage(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const appendTarget = document.body ?? document.documentElement;
    if (!appendTarget) return false;

    const selection = window.getSelection();
    const savedRanges: Range[] = [];
    if (selection) {
      for (let i = 0; i < selection.rangeCount; i++) {
        savedRanges.push(selection.getRangeAt(i).cloneRange());
      }
    }
    const previousFocus = document.activeElement as HTMLElement | null;

    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    appendTarget.append(area);

    let ok: boolean;
    try {
      area.select();
      ok = document.execCommand("copy");
    } finally {
      area.remove();

      if (selection) {
        selection.removeAllRanges();
        for (const range of savedRanges) {
          selection.addRange(range);
        }
      }

      if (previousFocus?.isConnected) previousFocus.focus();
    }

    return ok;
  }
}

async function copyResultAndToast(
  result: ExtractResult,
  emptyMessage: string,
): Promise<void> {
  if (!result.ok) {
    showPageToast(`Clip failed: ${result.error}`, true);
    return;
  }
  if (!result.markdown.trim()) {
    showPageToast(emptyMessage, true);
    return;
  }
  const copied = await copyTextInPage(result.markdown);
  if (!copied) {
    showPageToast("Copy failed", true);
    return;
  }
  const summary = formatStatsSummary(
    getMarkdownStats(result.markdown),
    result.source,
  );
  showPageToast(`Copied ${summary}`);
}

async function clipAndToast(
  settings: Settings,
  mode: ClipMode = "auto",
): Promise<void> {
  await copyResultAndToast(extract(settings, mode), "No content found to copy");
}

function findLinkText(url: string): string | undefined {
  for (const anchor of Array.from(document.querySelectorAll("a[href]"))) {
    const anchorEl = anchor as HTMLAnchorElement;
    if (anchorEl.href === url) {
      const text = anchorEl.textContent?.replace(/\s+/g, " ").trim();
      if (text) return text;
    }
  }
  return undefined;
}

async function copyLinkAndToast(
  url: string,
  fallbackText?: string,
): Promise<void> {
  const label = fallbackText?.trim() || findLinkText(url);
  const markdown = formatMarkdownLink(label, url);
  const copied = await copyTextInPage(markdown);
  showPageToast(
    copied ? "Copied link as Markdown" : "Copy failed",
    !copied,
  );
}

function startPickerFlow(settings: Settings): void {
  startElementPicker(async (element) => {
    const result = convertElement(element, createBrowserContext(), settings);
    await copyResultAndToast(result, "Selected element has no copyable content");
  });
}

globalThis.__mdClipperExtract = extract;
globalThis.__mdClipperClipAndToast = clipAndToast;
globalThis.__mdClipperCopyLinkAndToast = copyLinkAndToast;
globalThis.__mdClipperStartPicker = startPickerFlow;
