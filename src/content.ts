import type TurndownService from "turndown";
import { Readability } from "@mozilla/readability";
import { formatArticleMarkdown } from "./article-title";
import {
  resolveUrlsAndImages,
  stripBoilerplate,
  stripHiddenElements,
} from "./dom-prep";
import type { ContentSource, ExtractResult } from "./messages";
import type { Settings } from "./settings";
import { createTurndown } from "./turndown";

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

function convert(
  turndown: TurndownService,
  settings: Settings,
): {
  markdown: string;
  source: ContentSource;
} {
  // 1. Selection wins (if enabled)
  const selection = window.getSelection();

  if (
    settings.selectionFirst &&
    selection &&
    !selection.isCollapsed &&
    selection.rangeCount > 0
  ) {
    const holder = document.createElement("div");
    for (let i = 0; i < selection.rangeCount; i++) {
      holder.append(selection.getRangeAt(i).cloneContents());
    }
    stripHiddenElements(holder);
    resolveUrlsAndImages(holder, document.baseURI);
    return { markdown: turndown.turndown(holder), source: "selection" };
  }

  // 2. Main article (if enabled and Readability finds one)
  if (settings.useReadability) {
    const article = new Readability(cloneForReadability()).parse();
    if (article?.content) {
      const parsed = new DOMParser().parseFromString(
        article.content,
        "text/html",
      );
      resolveUrlsAndImages(parsed.body, document.baseURI);
      const firstH1Text =
        Array.from(parsed.body.querySelectorAll("h1"))
          .map((el) => el.textContent?.trim() ?? "")
          .find((text) => text.length > 0) ?? null;
      const bodyMarkdown = turndown.turndown(parsed.body);

      return {
        markdown: formatArticleMarkdown(
          bodyMarkdown,
          article.title,
          firstH1Text,
        ),
        source: "article",
      };
    }
  }

  // 3. Whole page
  if (!document.body) {
    throw new Error("Page has no readable HTML body");
  }
  const clone = document.body.cloneNode(true) as HTMLElement;
  stripHiddenElements(clone, document.body, window);
  if (settings.stripBoilerplate) {
    stripBoilerplate(clone);
  }
  resolveUrlsAndImages(clone, document.baseURI);
  return { markdown: turndown.turndown(clone), source: "page" };
}

function extract(settings: Settings): ExtractResult {
  try {
    const { markdown, source } = convert(createTurndown(), settings);
    return { ok: true, markdown, source };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

globalThis.__mdClipperExtract = extract;
