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
    const selection = window.getSelection();
    const savedRanges: Range[] = [];
    if (selection) {
      for (let i = 0; i < selection.rangeCount; i++) {
        savedRanges.push(selection.getRangeAt(i).cloneRange());
      }
    }

    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();

    if (selection) {
      selection.removeAllRanges();
      for (const range of savedRanges) {
        selection.addRange(range);
      }
    }
    return ok;
  }
}

async function clipAndToast(
  settings: Settings,
  mode: ClipMode = "auto",
): Promise<void> {
  const result = extract(settings, mode);
  if (!result.ok) {
    showPageToast(`Clip failed: ${result.error}`, true);
    return;
  }
  if (!result.markdown.trim()) {
    showPageToast("No content found to copy", true);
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
    if (!result.ok) {
      showPageToast(`Clip failed: ${result.error}`, true);
      return;
    }
    if (!result.markdown.trim()) {
      showPageToast("Selected element has no copyable content", true);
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
  });
}

globalThis.__mdClipperExtract = extract;
globalThis.__mdClipperClipAndToast = clipAndToast;
globalThis.__mdClipperCopyLinkAndToast = copyLinkAndToast;
globalThis.__mdClipperStartPicker = startPickerFlow;
