import { describe, expect, test } from "bun:test";
import { formatArticleMarkdown, titlesMatch } from "./article-title";

describe("titlesMatch", () => {
  test("matches identical titles regardless of case and whitespace", () => {
    expect(titlesMatch("How DNS Works", "  how   dns\nworks ")).toBe(true);
  });

  test("matches titles with a trailing site name separator", () => {
    expect(titlesMatch("How DNS Works | Acme Blog", "How DNS Works")).toBe(
      true,
    );
    expect(titlesMatch("How DNS Works - Acme Blog", "How DNS Works")).toBe(
      true,
    );
    expect(titlesMatch("How DNS Works: Acme Blog", "How DNS Works")).toBe(true);
  });

  test("does not falsely match hyphenated or distinct titles", () => {
    expect(titlesMatch("TypeScript-based CLI", "TypeScript")).toBe(false);
    expect(titlesMatch("Getting Started", "Overview")).toBe(false);
  });
});

describe("formatArticleMarkdown", () => {
  test("prepends title when article content has no matching H1", () => {
    expect(formatArticleMarkdown("Body text.", "My Article", null)).toBe(
      "# My Article\n\nBody text.",
    );
  });

  test("skips prepending title when firstH1Text already matches", () => {
    const body = "# My Article\n\nBody text.";
    expect(formatArticleMarkdown(body, "My Article", "My Article")).toBe(body);
  });

  test("skips prepending title when markdown starts with formatted matching H1", () => {
    const body = "# [My *Article*](https://example.com)\n\nBody text.";
    expect(formatArticleMarkdown(body, "My Article")).toBe(body);
  });

  test("prepends title when first H1 is a different heading", () => {
    const body = "# Introduction\n\nBody text.";
    expect(formatArticleMarkdown(body, "My Article", "Introduction")).toBe(
      "# My Article\n\n# Introduction\n\nBody text.",
    );
  });

  test("normalizes newlines in prepended title", () => {
    expect(formatArticleMarkdown("Body.", "Line 1\n  Line 2", null)).toBe(
      "# Line 1 Line 2\n\nBody.",
    );
  });
});
