import { describe, expect, test } from "bun:test";
import { buildYamlFrontmatter, prependFrontmatter } from "./frontmatter";

describe("YAML frontmatter", () => {
  test("formats present metadata fields and omits empty ones", () => {
    const yaml = buildYamlFrontmatter({
      title: 'Guide: "Fast" Builds',
      url: "https://example.com/builds",
      byline: "Ada Lovelace",
      siteName: "Example Docs",
      publishedTime: "2026-05-01",
      excerpt: "Line 1\n  Line 2",
      clippedAt: "2026-11-24T23:30:00.000Z",
    });

    expect(yaml).toBe(
      [
        "---",
        'title: "Guide: \\"Fast\\" Builds"',
        'source: "https://example.com/builds"',
        'author: "Ada Lovelace"',
        'site: "Example Docs"',
        'published: "2026-05-01"',
        'clipped: "2026-11-24"',
        'description: "Line 1 Line 2"',
        "---",
      ].join("\n"),
    );
  });

  test("prepends frontmatter cleanly to markdown body", () => {
    const out = prependFrontmatter("# Hello\n\nBody.", {
      title: "Hello",
      url: "https://example.com",
      clippedAt: "2026-11-24T10:00:00Z",
    });

    expect(out).toBe(
      [
        "---",
        'title: "Hello"',
        'source: "https://example.com"',
        'clipped: "2026-11-24"',
        "---",
        "",
        "# Hello",
        "",
        "Body.",
      ].join("\n"),
    );
  });
});
