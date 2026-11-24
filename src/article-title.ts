const SITE_SUFFIX_RE = /^(?:\s+[-–—|·•»«]\s+|\s*:\s+)/;

function normalizeHeadingText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")
    .replace(/[*_`~]/g, "");
}

export function titlesMatch(
  articleTitle: string,
  headingText: string,
): boolean {
  const normTitle = normalizeHeadingText(articleTitle);
  const normHeading = normalizeHeadingText(headingText);

  if (!normTitle || !normHeading) return false;
  if (normTitle === normHeading) return true;

  // Handle titles with a site-name suffix, e.g. "My Post - Site Name" vs H1 "My Post"
  if (normTitle.startsWith(normHeading)) {
    const rest = normTitle.slice(normHeading.length);
    if (SITE_SUFFIX_RE.test(rest)) {
      return true;
    }
  }

  return false;
}

export function formatArticleMarkdown(
  bodyMarkdown: string,
  articleTitle: string | null | undefined,
  firstH1Text?: string | null,
): string {
  const cleanTitle = articleTitle?.trim().replace(/\s+/g, " ") ?? "";
  if (!cleanTitle) return bodyMarkdown;

  if (firstH1Text && titlesMatch(cleanTitle, firstH1Text)) {
    return bodyMarkdown;
  }

  const firstNonEmptyLine = bodyMarkdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (firstNonEmptyLine) {
    const h1Match = /^#\s+(.+?)(?:\s+#+\s*)?$/.exec(firstNonEmptyLine);
    if (
      h1Match?.[1] &&
      titlesMatch(cleanTitle, stripInlineMarkdown(h1Match[1]))
    ) {
      return bodyMarkdown;
    }
  }

  return bodyMarkdown ? `# ${cleanTitle}\n\n${bodyMarkdown}` : `# ${cleanTitle}`;
}
