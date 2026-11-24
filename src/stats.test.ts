import { describe, expect, test } from "bun:test";
import {
  buildMarkdownFilename,
  formatMarkdownLink,
  formatStatsSummary,
  getMarkdownStats,
} from "./stats";

describe("markdown stats", () => {
  test("counts chars, words, and approximate tokens", () => {
    const stats = getMarkdownStats("Hello world from MD Clipper");
    expect(stats).toEqual({ chars: 27, words: 5, approxTokens: 7 });
    expect(formatStatsSummary(stats, "article")).toBe(
      "27 chars · 5 words · ~7 tokens (article)",
    );
  });

  test("returns zeros for blank text", () => {
    expect(getMarkdownStats("   \n\t  ")).toEqual({
      chars: 7,
      words: 0,
      approxTokens: 0,
    });
  });
});

describe("buildMarkdownFilename", () => {
  test("slugifies title with punctuation and accents", () => {
    expect(
      buildMarkdownFilename(
        "Café & TypeScript: A Practical Guide!",
        "https://example.com/post",
      ),
    ).toBe("cafe-typescript-a-practical-guide.md");
  });

  test("falls back to URL path or default when title is empty", () => {
    expect(
      buildMarkdownFilename("", "https://example.com/docs/getting-started/"),
    ).toBe("getting-started.md");
    expect(buildMarkdownFilename(undefined, undefined)).toBe("clipped-page.md");
  });
});

describe("formatMarkdownLink", () => {
  test("escapes brackets in label and falls back to URL when label missing", () => {
    expect(formatMarkdownLink("Read [docs]", "https://example.com/docs")).toBe(
      "[Read \\[docs\\]](https://example.com/docs)",
    );
    expect(formatMarkdownLink("   ", "https://example.com/a b")).toBe(
      "[https://example.com/a b](<https://example.com/a b>)",
    );
  });
});
