import { describe, expect, test } from "bun:test";
import TurndownService from "turndown";
import {
  pickBestSrcFromSrcset,
  resolveUrl,
  resolveUrlsAndImages,
  stripBoilerplate,
  stripHiddenElements,
} from "./dom-prep";
import { createTurndown } from "./turndown";

function parseHtmlFragment(html: string): HTMLElement {
  let captured: HTMLElement | null = null;
  const td = new TurndownService();
  td.addRule("captureRoot", {
    filter(node) {
      if (
        node.nodeName.toUpperCase() === "DIV" &&
        (node as Element).getAttribute("data-test-root") === "1"
      ) {
        captured = node as HTMLElement;
        return true;
      }
      return false;
    },
    replacement: () => "",
  });
  td.turndown(`<div data-test-root="1">${html}</div>`);
  if (!captured) throw new Error("Failed to parse HTML fragment");
  return captured;
}

describe("resolveUrl", () => {
  test("resolves relative paths, protocol-relative URLs, and section anchors", () => {
    const base = "https://example.com/docs/guide/intro.html";
    expect(resolveUrl("/api", base)).toBe("https://example.com/api");
    expect(resolveUrl("../ref.html", base)).toBe(
      "https://example.com/docs/ref.html",
    );
    expect(resolveUrl("//cdn.example.com/a.png", base)).toBe(
      "https://cdn.example.com/a.png",
    );
    expect(resolveUrl("#install", base)).toBe(
      "https://example.com/docs/guide/intro.html#install",
    );
  });

  test("skips bare hash and non-http schemes", () => {
    const base = "https://example.com/";
    expect(resolveUrl("#", base)).toBeNull();
    expect(resolveUrl("javascript:void(0)", base)).toBeNull();
    expect(resolveUrl("mailto:hi@example.com", base)).toBeNull();
  });
});

describe("pickBestSrcFromSrcset", () => {
  test("picks highest width descriptor even when CDN URLs contain commas", () => {
    const srcset =
      "https://cdn.example.com/w_400,c_limit,f_auto/img.jpg 400w, https://cdn.example.com/w_1200,c_limit,f_auto/img.jpg 1200w";
    expect(pickBestSrcFromSrcset(srcset)).toBe(
      "https://cdn.example.com/w_1200,c_limit,f_auto/img.jpg",
    );
  });

  test("picks highest density descriptor", () => {
    expect(pickBestSrcFromSrcset("/a.png 1x, /a@2x.png 2x")).toBe("/a@2x.png");
  });
});

describe("DOM preparation helpers", () => {
  test("resolves relative links, lazy data-src images, srcset, and picture sources", () => {
    const root = parseHtmlFragment(`
      <p><a href="/docs/start">Start</a></p>
      <img alt="Lazy" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="/img/real.png" />
      <picture>
        <source srcset="/img/hero-400.webp 400w, /img/hero-1200.webp 1200w" />
        <img alt="Hero" />
      </picture>
    `);

    resolveUrlsAndImages(root, "https://example.com/blog/post");
    const md = createTurndown().turndown(root);

    expect(md).toContain("[Start](https://example.com/docs/start)");
    expect(md).toContain("![Lazy](https://example.com/img/real.png)");
    expect(md).toContain("![Hero](https://example.com/img/hero-1200.webp)");
  });

  test("strips hidden elements from DOM before conversion", () => {
    const root = parseHtmlFragment(`
      <p>Visible</p>
      <div hidden>Hidden attr</div>
      <span aria-hidden="true">Screen reader hidden</span>
      <div style="color: red; display: none">Inline hidden</div>
      <div style="visibility: hidden">Visibility hidden</div>
      <template><p>Template content</p></template>
    `);

    stripHiddenElements(root);
    const md = createTurndown().turndown(root);

    expect(md).toBe("Visible");
  });

  test("strips page chrome boilerplate while keeping article headers and lone page H1 headers", () => {
    const root = parseHtmlFragment(`
      <header><a href="/">Brand</a></header>
      <nav><a href="/home">Home</a></nav>
      <main>
        <article>
          <header><h1>Article Title</h1></header>
          <p>Body paragraph.</p>
          <footer>Article footnote</footer>
        </article>
      </main>
      <aside>Sidebar ads</aside>
      <footer>Site copyright</footer>
    `);

    stripBoilerplate(root);
    const md = createTurndown().turndown(root);

    expect(md).toContain("# Article Title");
    expect(md).toContain("Body paragraph.");
    expect(md).toContain("Article footnote");
    expect(md).not.toContain("Brand");
    expect(md).not.toContain("Home");
    expect(md).not.toContain("Sidebar ads");
    expect(md).not.toContain("Site copyright");
  });

  test("preserves top-level header when it holds the page's only H1", () => {
    const root = parseHtmlFragment(`
      <header><h1>Main Page Title</h1></header>
      <p>Content here.</p>
      <footer>Site footer</footer>
    `);

    stripBoilerplate(root);
    const md = createTurndown().turndown(root);

    expect(md).toContain("# Main Page Title");
    expect(md).toContain("Content here.");
    expect(md).not.toContain("Site footer");
  });
});
