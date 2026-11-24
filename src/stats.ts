import type { ContentSource } from "./messages";

export interface MarkdownStats {
  chars: number;
  words: number;
  approxTokens: number;
}

export function getMarkdownStats(markdown: string): MarkdownStats {
  const chars = markdown.length;
  const trimmed = markdown.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const approxTokens = trimmed ? Math.max(words, Math.ceil(chars / 4)) : 0;
  return { chars, words, approxTokens };
}

export function formatStatsSummary(
  stats: MarkdownStats,
  source?: ContentSource,
): string {
  const parts = [
    `${stats.chars.toLocaleString("en-US")} chars`,
    `${stats.words.toLocaleString("en-US")} words`,
    `~${stats.approxTokens.toLocaleString("en-US")} tokens`,
  ];
  const base = parts.join(" · ");
  return source ? `${base} (${source})` : base;
}

export function buildMarkdownFilename(
  title: string | undefined,
  url: string | undefined,
): string {
  let raw = title?.trim() ?? "";

  if (!raw && url) {
    try {
      const parsed = new URL(url);
      const pathPart = parsed.pathname.replace(/\/+$/, "").split("/").pop();
      raw = pathPart || parsed.hostname;
    } catch {
      raw = "";
    }
  }

  const slug = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");

  return `${slug || "clipped-page"}.md`;
}

export function formatMarkdownLink(
  text: string | undefined,
  url: string,
): string {
  const cleanUrl = url.trim();
  const cleanText = text?.replace(/\s+/g, " ").trim();
  const label = (cleanText || cleanUrl).replace(/([[\]])/g, "\\$1");
  const safeUrl = cleanUrl.includes(" ") ? `<${cleanUrl}>` : cleanUrl;
  return `[${label}](${safeUrl})`;
}
