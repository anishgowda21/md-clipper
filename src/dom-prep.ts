const SKIP_URL_SCHEME_RE = /^(?:javascript|mailto|tel|data|blob|about):/i;
const INLINE_HIDDEN_RE =
  /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!important)?\s*(?:;|$)/i;

const LAZY_SRC_ATTRS = [
  "data-src",
  "data-lazy-src",
  "data-original",
  "data-url",
  "data-actualsrc",
  "data-hi-res-src",
];

export function resolveUrl(raw: string, baseUrl: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "#") return null;
  if (SKIP_URL_SCHEME_RE.test(trimmed)) return null;

  try {
    return new URL(trimmed, baseUrl).href;
  } catch {
    return null;
  }
}

export function isPlaceholderImageSrc(src: string | null | undefined): boolean {
  const trimmed = src?.trim() ?? "";
  if (!trimmed) return true;
  if (/^data:image\//i.test(trimmed)) return true;
  if (/^(?:about|javascript):/i.test(trimmed)) return true;
  return false;
}

interface SrcsetCandidate {
  url: string;
  weight: number;
  kind: "w" | "x";
}

export function pickBestSrcFromSrcset(srcset: string): string | null {
  const candidates: SrcsetCandidate[] = [];
  let i = 0;
  const len = srcset.length;

  while (i < len) {
    while (i < len && (/\s/.test(srcset[i]!) || srcset[i] === ",")) {
      i++;
    }
    if (i >= len) break;

    const urlStart = i;
    while (i < len && !/\s/.test(srcset[i]!)) {
      i++;
    }
    let url = srcset.slice(urlStart, i);

    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
      if (url && !isPlaceholderImageSrc(url)) {
        candidates.push({ url, weight: 1, kind: "x" });
      }
      continue;
    }

    let inParens = false;
    const descStart = i;
    while (i < len) {
      const ch = srcset[i]!;
      if (ch === "(") inParens = true;
      else if (ch === ")") inParens = false;
      else if (ch === "," && !inParens) break;
      i++;
    }

    const descriptor = srcset.slice(descStart, i).trim();
    if (i < len && srcset[i] === ",") i++;

    if (!url || isPlaceholderImageSrc(url)) continue;

    const widthMatch = /^(\d+)w$/i.exec(descriptor);
    if (widthMatch?.[1]) {
      candidates.push({
        url,
        weight: Number.parseInt(widthMatch[1], 10),
        kind: "w",
      });
      continue;
    }

    const densityMatch = /^(\d+(?:\.\d+)?)x$/i.exec(descriptor);
    if (densityMatch?.[1]) {
      candidates.push({
        url,
        weight: Number.parseFloat(densityMatch[1]),
        kind: "x",
      });
      continue;
    }

    candidates.push({ url, weight: 1, kind: "x" });
  }

  if (candidates.length === 0) return null;

  const widthCandidates = candidates.filter((c) => c.kind === "w");
  const pool = widthCandidates.length > 0 ? widthCandidates : candidates;

  let best = pool[0]!;
  for (let j = 1; j < pool.length; j++) {
    if (pool[j]!.weight > best.weight) {
      best = pool[j]!;
    }
  }
  return best.url;
}

function findLazyImageUrl(img: Element): string | null {
  for (const attr of LAZY_SRC_ATTRS) {
    const candidate = img.getAttribute(attr)?.trim();
    if (candidate && !isPlaceholderImageSrc(candidate)) {
      return candidate;
    }
  }

  for (const attr of ["data-srcset", "srcset"]) {
    const srcset = img.getAttribute(attr);
    if (srcset) {
      const best = pickBestSrcFromSrcset(srcset);
      if (best) return best;
    }
  }

  const parent = img.parentElement;
  if (parent?.nodeName.toUpperCase() === "PICTURE") {
    for (const source of Array.from(parent.querySelectorAll("source"))) {
      for (const attr of ["data-srcset", "srcset"]) {
        const srcset = source.getAttribute(attr);
        if (srcset) {
          const best = pickBestSrcFromSrcset(srcset);
          if (best) return best;
        }
      }
    }
  }

  return null;
}

export function resolveUrlsAndImages(root: ParentNode, baseUrl: string): void {
  for (const anchor of Array.from(root.querySelectorAll("a[href]"))) {
    const rawHref = anchor.getAttribute("href");
    if (!rawHref) continue;
    const resolved = resolveUrl(rawHref, baseUrl);
    if (resolved) {
      anchor.setAttribute("href", resolved);
    }
  }

  for (const img of Array.from(root.querySelectorAll("img"))) {
    let src = img.getAttribute("src")?.trim() ?? "";

    if (isPlaceholderImageSrc(src)) {
      const lazy = findLazyImageUrl(img);
      if (lazy) {
        src = lazy;
        img.setAttribute("src", src);
      }
    }

    if (src && !isPlaceholderImageSrc(src)) {
      const resolved = resolveUrl(src, baseUrl);
      if (resolved) {
        img.setAttribute("src", resolved);
      }
    }
  }
}

export function hasHiddenAttributes(el: Element): boolean {
  if (el.hasAttribute("hidden")) return true;
  if (el.getAttribute("aria-hidden")?.toLowerCase() === "true") return true;
  const style = el.getAttribute("style");
  if (style && INLINE_HIDDEN_RE.test(style)) return true;
  return false;
}

function hasVisibleDescendant(el: Element, win: Window): boolean {
  for (const child of Array.from(el.querySelectorAll("*"))) {
    if (win.getComputedStyle(child).visibility === "visible") {
      return true;
    }
  }
  return false;
}

function isLiveElementHidden(el: Element, win: Window): boolean {
  if (hasHiddenAttributes(el)) return true;
  const style = win.getComputedStyle(el);
  if (style.display === "none") return true;
  if (style.visibility === "hidden" && !hasVisibleDescendant(el, win)) {
    return true;
  }
  return false;
}

const NON_CONTENT_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "IFRAME",
  "TEMPLATE",
]);

function stripHiddenSubtree(
  liveParent: Element,
  cloneParent: Element,
  win: Window,
): void {
  const liveChildren = liveParent.children;
  const cloneChildren = cloneParent.children;
  if (liveChildren.length !== cloneChildren.length) return;

  for (let i = liveChildren.length - 1; i >= 0; i--) {
    const liveChild = liveChildren[i]!;
    const cloneChild = cloneChildren[i]!;

    if (
      NON_CONTENT_TAGS.has(liveChild.nodeName.toUpperCase()) ||
      isLiveElementHidden(liveChild, win)
    ) {
      cloneChild.remove();
      continue;
    }

    stripHiddenSubtree(liveChild, cloneChild, win);
  }
}

export function stripHiddenElements(
  root: Element,
  liveRoot?: Element,
  win?: Window,
): void {
  if (liveRoot && win) {
    stripHiddenSubtree(liveRoot, root, win);
    return;
  }

  const toRemove: Element[] = [];
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (
      NON_CONTENT_TAGS.has(el.nodeName.toUpperCase()) ||
      hasHiddenAttributes(el)
    ) {
      toRemove.push(el);
    }
  }
  for (const el of toRemove) el.remove();
}

export function stripBoilerplate(root: Element): void {
  const allH1s = Array.from(root.querySelectorAll("h1"));
  const hasH1OutsideHeader = allH1s.some(
    (h1) => !h1.closest('header, [role="banner"]'),
  );

  const toRemove: Element[] = [];

  for (const el of Array.from(root.querySelectorAll("*"))) {
    const tag = el.nodeName.toUpperCase();
    const role = el.getAttribute("role")?.trim().toLowerCase() ?? "";

    if (
      tag === "NAV" ||
      role === "navigation" ||
      role === "search" ||
      (tag === "DIALOG" && !el.hasAttribute("open"))
    ) {
      toRemove.push(el);
      continue;
    }

    if (tag === "ASIDE" || role === "complementary") {
      if (!el.closest("article")) {
        toRemove.push(el);
      }
      continue;
    }

    if (tag === "FOOTER" || role === "contentinfo") {
      if (!el.closest("article, main")) {
        toRemove.push(el);
      }
      continue;
    }

    if (tag === "HEADER" || role === "banner") {
      if (
        !el.closest("article, main") &&
        (hasH1OutsideHeader || !el.querySelector("h1"))
      ) {
        toRemove.push(el);
      }
    }
  }

  for (const el of toRemove) el.remove();
}
