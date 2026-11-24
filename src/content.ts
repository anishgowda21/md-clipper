import type TurndownService from "turndown";
import { Readability } from "@mozilla/readability";
import { formatArticleMarkdown } from "./article-title";
import {
  resolveUrlsAndImages,
  stripBoilerplate,
  stripHiddenElements,
} from "./dom-prep";
import { prependFrontmatter, type PageMetadata } from "./frontmatter";
import type { ClipMode, ContentSource, ExtractResult } from "./messages";
import { startElementPicker } from "./picker";
import type { Settings } from "./settings";
import {
  formatMarkdownLink,
  formatStatsSummary,
  getMarkdownStats,
} from "./stats";
import { showPageToast } from "./toast";
import { createTurndown } from "./turndown";

function getMetaContent(selectors: string[]): string | undefined {
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    const value =
      el?.getAttribute("content")?.trim() ||
      el?.getAttribute("datetime")?.trim();
    if (value) return value;
  }
  return undefined;
}

function buildMetadata(article?: {
  title?: string | null;
  byline?: string | null;
  siteName?: string | null;
  publishedTime?: string | null;
  excerpt?: string | null;
}): PageMetadata {
  return {
    title:
      article?.title ||
      getMetaContent([
        'meta[property="og:title"]',
        'meta[name="twitter:title"]',
      ]) ||
      document.title ||
      undefined,
    url: window.location.href,
    byline:
      article?.byline ||
      getMetaContent(['meta[name="author"]', 'meta[property="article:author"]']),
    siteName:
      article?.siteName || getMetaContent(['meta[property="og:site_name"]']),
    publishedTime:
      article?.publishedTime ||
      getMetaContent([
        'meta[property="article:published_time"]',
        'meta[name="publish-date"]',
        "time[datetime]",
      ]),
    excerpt:
      article?.excerpt ||
      getMetaContent([
        'meta[name="description"]',
        'meta[property="og:description"]',
      ]),
    clippedAt: new Date().toISOString(),
  };
}

function finalizeMarkdown(
  markdown: string,
  settings: Settings,
  meta: PageMetadata,
): string {
  return settings.includeFrontmatter
    ? prependFrontmatter(markdown, meta)
    : markdown;
}

function cloneForReadability(): Document {
  const clone = document.cloneNode(true) as Document;
  for (const script of clone.querySelectorAll("script")) script.remove();
  for (const el of clone.querySelectorAll("*")) {
    for (const name of el.getAttributeNames()) {
      if (name.startsWith("on")) el.removeAttribute(name);
    }
  }
  resolveUrlsAndImages(clone, document.baseURI);
  return clone;
}

function extractSelection(turndown: TurndownService): string | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  const holder = document.createElement("div");
  for (let i = 0; i < selection.rangeCount; i++) {
    holder.append(selection.getRangeAt(i).cloneContents());
  }
  stripHiddenElements(holder);
  resolveUrlsAndImages(holder, document.baseURI);
  return turndown.turndown(holder);
}

function extractArticle(turndown: TurndownService): {
  markdown: string;
  meta: PageMetadata;
} | null {
  const article = new Readability(cloneForReadability()).parse();
  if (!article?.content) return null;

  const parsed = new DOMParser().parseFromString(article.content, "text/html");
  resolveUrlsAndImages(parsed.body, document.baseURI);
  const firstH1Text =
    Array.from(parsed.body.querySelectorAll("h1"))
      .map((el) => el.textContent?.trim() ?? "")
      .find((text) => text.length > 0) ?? null;
  const bodyMarkdown = turndown.turndown(parsed.body);

  return {
    markdown: formatArticleMarkdown(bodyMarkdown, article.title, firstH1Text),
    meta: buildMetadata(article),
  };
}

function extractWholePage(
  turndown: TurndownService,
  settings: Settings,
): string {
  if (!document.body) {
    throw new Error("Page has no readable HTML body");
  }
  const clone = document.body.cloneNode(true) as HTMLElement;
  stripHiddenElements(clone, document.body, window);
  if (settings.stripBoilerplate) {
    stripBoilerplate(clone);
  }
  resolveUrlsAndImages(clone, document.baseURI);
  return turndown.turndown(clone);
}

function convert(
  turndown: TurndownService,
  settings: Settings,
  mode: ClipMode = "auto",
): {
  markdown: string;
  source: ContentSource;
  meta: PageMetadata;
} {
  if (mode === "selection") {
    const selectionMarkdown = extractSelection(turndown);
    if (selectionMarkdown === null) {
      throw new Error("No text selected on this page");
    }
    const meta = buildMetadata();
    return {
      markdown: finalizeMarkdown(selectionMarkdown, settings, meta),
      source: "selection",
      meta,
    };
  }

  if (mode === "article") {
    const articleResult = extractArticle(turndown);
    if (!articleResult) {
      throw new Error("Could not detect a main article on this page");
    }
    return {
      markdown: finalizeMarkdown(
        articleResult.markdown,
        settings,
        articleResult.meta,
      ),
      source: "article",
      meta: articleResult.meta,
    };
  }

  if (mode === "page") {
    const meta = buildMetadata();
    return {
      markdown: finalizeMarkdown(
        extractWholePage(turndown, settings),
        settings,
        meta,
      ),
      source: "page",
      meta,
    };
  }

  // Auto mode: 1. Selection -> 2. Main article -> 3. Whole page
  if (settings.selectionFirst) {
    const selectionMarkdown = extractSelection(turndown);
    if (selectionMarkdown !== null) {
      const meta = buildMetadata();
      return {
        markdown: finalizeMarkdown(selectionMarkdown, settings, meta),
        source: "selection",
        meta,
      };
    }
  }

  if (settings.useReadability) {
    const articleResult = extractArticle(turndown);
    if (articleResult) {
      return {
        markdown: finalizeMarkdown(
          articleResult.markdown,
          settings,
          articleResult.meta,
        ),
        source: "article",
        meta: articleResult.meta,
      };
    }
  }

  const meta = buildMetadata();
  return {
    markdown: finalizeMarkdown(
      extractWholePage(turndown, settings),
      settings,
      meta,
    ),
    source: "page",
    meta,
  };
}

function extract(settings: Settings, mode: ClipMode = "auto"): ExtractResult {
  try {
    const turndown = createTurndown({
      includeImages: settings.includeImages,
      includeLinks: settings.includeLinks,
    });
    const { markdown, source, meta } = convert(turndown, settings, mode);
    return {
      ok: true,
      markdown,
      source,
      title: meta.title,
      url: meta.url,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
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
    try {
      const clone = element.cloneNode(true) as HTMLElement;
      stripHiddenElements(clone, element, window);
      resolveUrlsAndImages(clone, document.baseURI);
      const turndown = createTurndown({
        includeImages: settings.includeImages,
        includeLinks: settings.includeLinks,
      });
      const rawMarkdown = turndown.turndown(clone);
      const markdown = finalizeMarkdown(rawMarkdown, settings, buildMetadata());

      if (!markdown.trim()) {
        showPageToast("Selected element has no copyable content", true);
        return;
      }

      const copied = await copyTextInPage(markdown);
      if (!copied) {
        showPageToast("Copy failed", true);
        return;
      }
      const summary = formatStatsSummary(
        getMarkdownStats(markdown),
        "element",
      );
      showPageToast(`Copied ${summary}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showPageToast(`Clip failed: ${message}`, true);
    }
  });
}

globalThis.__mdClipperExtract = extract;
globalThis.__mdClipperClipAndToast = clipAndToast;
globalThis.__mdClipperCopyLinkAndToast = copyLinkAndToast;
globalThis.__mdClipperStartPicker = startPickerFlow;
