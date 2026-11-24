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
import type { Settings } from "./settings";
import { createTurndown } from "./turndown";

export interface ConversionContext {
  document: Document;
  window?: Window;
  url: string;
  baseUrl?: string;
  clippedAt?: string;
  parseHtml?: (html: string) => Document;
  getSelection?: () => Selection | null;
  cloneDocument?: (doc: Document) => Document;
}

function getBaseUrl(ctx: ConversionContext): string {
  if (ctx.baseUrl) return ctx.baseUrl;
  try {
    if (ctx.document.baseURI) return ctx.document.baseURI;
  } catch {
    // Some lightweight DOM implementations throw on baseURI
  }
  return ctx.url;
}

function defaultParseHtml(html: string, doc: Document): Document {
  if (typeof DOMParser !== "undefined") {
    return new DOMParser().parseFromString(html, "text/html");
  }
  const parsed = doc.implementation.createHTMLDocument("");
  parsed.body.innerHTML = html;
  return parsed;
}

function getMetaContent(
  doc: Document,
  selectors: string[],
): string | undefined {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    const value =
      el?.getAttribute("content")?.trim() ||
      el?.getAttribute("datetime")?.trim();
    if (value) return value;
  }
  return undefined;
}

export function buildMetadata(
  doc: Document,
  url: string,
  clippedAt: string,
  article?: {
    title?: string | null;
    byline?: string | null;
    siteName?: string | null;
    publishedTime?: string | null;
    excerpt?: string | null;
  },
): PageMetadata {
  return {
    title:
      article?.title ||
      getMetaContent(doc, [
        'meta[property="og:title"]',
        'meta[name="twitter:title"]',
      ]) ||
      doc.title ||
      undefined,
    url,
    byline:
      article?.byline ||
      getMetaContent(doc, [
        'meta[name="author"]',
        'meta[property="article:author"]',
      ]),
    siteName:
      article?.siteName ||
      getMetaContent(doc, ['meta[property="og:site_name"]']),
    publishedTime:
      article?.publishedTime ||
      getMetaContent(doc, [
        'meta[property="article:published_time"]',
        'meta[name="publish-date"]',
        "time[datetime]",
      ]),
    excerpt:
      article?.excerpt ||
      getMetaContent(doc, [
        'meta[name="description"]',
        'meta[property="og:description"]',
      ]),
    clippedAt,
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

function cloneForReadability(
  doc: Document,
  baseUrl: string,
  cloneDocument?: (doc: Document) => Document,
): Document {
  const clone = cloneDocument
    ? cloneDocument(doc)
    : (doc.cloneNode(true) as Document);
  try {
    if (!clone.baseURI) {
      Object.defineProperty(clone, "baseURI", {
        value: baseUrl,
        configurable: true,
      });
    }
  } catch {
    Object.defineProperty(clone, "baseURI", {
      value: baseUrl,
      configurable: true,
    });
  }

  for (const script of Array.from(clone.querySelectorAll("script"))) {
    script.remove();
  }
  for (const el of Array.from(clone.querySelectorAll("*"))) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith("on")) {
        el.removeAttribute(attr.name);
      }
    }
  }
  resolveUrlsAndImages(clone, baseUrl);
  return clone;
}

function extractSelection(
  ctx: ConversionContext,
  turndown: TurndownService,
  baseUrl: string,
): string | null {
  const selection = ctx.getSelection?.() ?? ctx.window?.getSelection() ?? null;
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  const holder = ctx.document.createElement("div");
  for (let i = 0; i < selection.rangeCount; i++) {
    holder.appendChild(selection.getRangeAt(i).cloneContents());
  }
  stripHiddenElements(holder);
  resolveUrlsAndImages(holder, baseUrl);
  return turndown.turndown(holder);
}

function extractArticle(
  ctx: ConversionContext,
  turndown: TurndownService,
  baseUrl: string,
  clippedAt: string,
): {
  markdown: string;
  meta: PageMetadata;
} | null {
  const article = new Readability(
    cloneForReadability(ctx.document, baseUrl, ctx.cloneDocument),
  ).parse();
  if (!article?.content) return null;

  const parsed = ctx.parseHtml
    ? ctx.parseHtml(article.content)
    : defaultParseHtml(article.content, ctx.document);

  resolveUrlsAndImages(parsed.body, baseUrl);
  const firstH1Text =
    Array.from(parsed.body.querySelectorAll("h1"))
      .map((el) => el.textContent?.trim() ?? "")
      .find((text) => text.length > 0) ?? null;
  const bodyMarkdown = turndown.turndown(parsed.body);

  return {
    markdown: formatArticleMarkdown(bodyMarkdown, article.title, firstH1Text),
    meta: buildMetadata(ctx.document, ctx.url, clippedAt, article),
  };
}

function extractWholePage(
  ctx: ConversionContext,
  turndown: TurndownService,
  settings: Settings,
  baseUrl: string,
): string {
  if (!ctx.document.body) {
    throw new Error("Page has no readable HTML body");
  }
  const clone = ctx.document.body.cloneNode(true) as HTMLElement;
  stripHiddenElements(clone, ctx.document.body, ctx.window);
  if (settings.stripBoilerplate) {
    stripBoilerplate(clone);
  }
  resolveUrlsAndImages(clone, baseUrl);
  return turndown.turndown(clone);
}

function runConversion(
  ctx: ConversionContext,
  turndown: TurndownService,
  settings: Settings,
  mode: ClipMode,
): {
  markdown: string;
  source: ContentSource;
  meta: PageMetadata;
} {
  const baseUrl = getBaseUrl(ctx);
  const clippedAt = ctx.clippedAt ?? new Date().toISOString();

  if (mode === "selection") {
    const selectionMarkdown = extractSelection(ctx, turndown, baseUrl);
    if (selectionMarkdown === null) {
      throw new Error("No text selected on this page");
    }
    const meta = buildMetadata(ctx.document, ctx.url, clippedAt);
    return {
      markdown: finalizeMarkdown(selectionMarkdown, settings, meta),
      source: "selection",
      meta,
    };
  }

  if (mode === "article") {
    const articleResult = extractArticle(ctx, turndown, baseUrl, clippedAt);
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
    const meta = buildMetadata(ctx.document, ctx.url, clippedAt);
    return {
      markdown: finalizeMarkdown(
        extractWholePage(ctx, turndown, settings, baseUrl),
        settings,
        meta,
      ),
      source: "page",
      meta,
    };
  }

  // Auto mode: 1. Selection -> 2. Main article -> 3. Whole page
  if (settings.selectionFirst) {
    const selectionMarkdown = extractSelection(ctx, turndown, baseUrl);
    if (selectionMarkdown !== null) {
      const meta = buildMetadata(ctx.document, ctx.url, clippedAt);
      return {
        markdown: finalizeMarkdown(selectionMarkdown, settings, meta),
        source: "selection",
        meta,
      };
    }
  }

  if (settings.useReadability) {
    const articleResult = extractArticle(ctx, turndown, baseUrl, clippedAt);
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

  const meta = buildMetadata(ctx.document, ctx.url, clippedAt);
  return {
    markdown: finalizeMarkdown(
      extractWholePage(ctx, turndown, settings, baseUrl),
      settings,
      meta,
    ),
    source: "page",
    meta,
  };
}

export function convertDocument(
  ctx: ConversionContext,
  settings: Settings,
  mode: ClipMode = "auto",
): ExtractResult {
  try {
    const turndown = createTurndown({
      includeImages: settings.includeImages,
      includeLinks: settings.includeLinks,
    });
    const { markdown, source, meta } = runConversion(
      ctx,
      turndown,
      settings,
      mode,
    );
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

export function convertElement(
  element: Element,
  ctx: ConversionContext,
  settings: Settings,
): ExtractResult {
  try {
    const baseUrl = getBaseUrl(ctx);
    const clippedAt = ctx.clippedAt ?? new Date().toISOString();
    const clone = element.cloneNode(true) as HTMLElement;
    stripHiddenElements(clone, element, ctx.window);
    resolveUrlsAndImages(clone, baseUrl);

    const turndown = createTurndown({
      includeImages: settings.includeImages,
      includeLinks: settings.includeLinks,
    });
    const meta = buildMetadata(ctx.document, ctx.url, clippedAt);
    const markdown = finalizeMarkdown(turndown.turndown(clone), settings, meta);

    return {
      ok: true,
      markdown,
      source: "element",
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
