export interface PageMetadata {
  title?: string;
  url: string;
  byline?: string;
  siteName?: string;
  publishedTime?: string;
  excerpt?: string;
  clippedAt: string;
}

function cleanSingleLine(value: string | null | undefined): string {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function yamlQuote(value: string): string {
  return JSON.stringify(value);
}

export function buildYamlFrontmatter(meta: PageMetadata): string {
  const fields: Array<[string, string]> = [];

  const title = cleanSingleLine(meta.title);
  if (title) fields.push(["title", title]);

  const url = cleanSingleLine(meta.url);
  if (url) fields.push(["source", url]);

  const byline = cleanSingleLine(meta.byline);
  if (byline) fields.push(["author", byline]);

  const siteName = cleanSingleLine(meta.siteName);
  if (siteName) fields.push(["site", siteName]);

  const published = cleanSingleLine(meta.publishedTime);
  if (published) fields.push(["published", published]);

  const clippedDate = cleanSingleLine(meta.clippedAt).slice(0, 10);
  if (clippedDate) fields.push(["clipped", clippedDate]);

  const excerpt = cleanSingleLine(meta.excerpt);
  if (excerpt) fields.push(["description", excerpt]);

  if (fields.length === 0) return "";

  const lines = fields.map(([key, value]) => `${key}: ${yamlQuote(value)}`);
  return `---\n${lines.join("\n")}\n---`;
}

export function prependFrontmatter(
  markdown: string,
  meta: PageMetadata,
): string {
  const frontmatter = buildYamlFrontmatter(meta);
  if (!frontmatter) return markdown;
  return markdown ? `${frontmatter}\n\n${markdown}` : frontmatter;
}
