import { describe, expect, test } from "bun:test";
import TurndownService from "turndown";
import {
  convertDocument,
  convertElement,
  type ConversionContext,
} from "./convert";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

let domImpl: DOMImplementation | null = null;

function ensureDomImplementation(): DOMImplementation {
  if (domImpl) return domImpl;

  let capturedDoc: Document | null = null;
  const td = new TurndownService();
  td.addRule("captureDoc", {
    filter(node) {
      capturedDoc = node.ownerDocument;
      return true;
    },
    replacement: () => "",
  });
  td.turndown("<div>seed</div>");

  if (!capturedDoc) {
    throw new Error("Could not acquire DOM implementation");
  }

  const doc = capturedDoc as Document;
  for (const list of [
    doc.querySelectorAll("*"),
    doc.getElementsByTagName("*"),
  ]) {
    const proto = Object.getPrototypeOf(list) as Record<symbol, unknown>;
    if (!proto[Symbol.iterator]) {
      proto[Symbol.iterator] = function (this: ArrayLike<Node>) {
        return Array.prototype.slice.call(this)[Symbol.iterator]();
      };
    }
  }

  domImpl = doc.implementation;
  return domImpl;
}

function createFixtureContext(options: {
  title?: string;
  url?: string;
  headHtml?: string;
  bodyHtml: string;
  selectionHtml?: string;
}): ConversionContext {
  const impl = ensureDomImplementation();
  const url = options.url ?? "https://example.com/blog/guide";
  const doc = impl.createHTMLDocument(options.title ?? "");
  Object.defineProperty(doc, "baseURI", { value: url, configurable: true });
  if (options.headHtml) {
    doc.head.innerHTML += options.headHtml;
  }
  doc.body.innerHTML = options.bodyHtml;

  const ctx: ConversionContext = {
    document: doc,
    url,
    baseUrl: url,
    clippedAt: "2026-11-24T12:00:00.000Z",
    parseHtml: (html) => {
      const parsed = impl.createHTMLDocument("");
      parsed.body.innerHTML = html;
      return parsed;
    },
    cloneDocument: (source) => {
      const copy = impl.createHTMLDocument("");
      copy.head.innerHTML = source.head.innerHTML;
      copy.body.innerHTML = source.body.innerHTML;
      return copy;
    },
  };

  if (options.selectionHtml !== undefined) {
    const rangeDoc = impl.createHTMLDocument("");
    rangeDoc.body.innerHTML = options.selectionHtml;
    const fragment = doc.createDocumentFragment();
    for (const child of Array.from(rangeDoc.body.childNodes)) {
      fragment.appendChild(doc.importNode(child, true));
    }

    ctx.getSelection = () =>
      ({
        isCollapsed: false,
        rangeCount: 1,
        getRangeAt: () =>
          ({
            cloneContents: () => fragment.cloneNode(true),
          }) as unknown as Range,
      }) as unknown as Selection;
  }

  return ctx;
}

function settingsWith(patch: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...patch };
}

describe("convertDocument end-to-end fixtures", () => {
  test("extracts Readability article with frontmatter, tables, code blocks, and absolute lazy images without duplicating title", () => {
    const ctx = createFixtureContext({
      title: "Building Fast Clippers | Example Blog",
      headHtml: `
        <meta name="author" content="Ada Lovelace" />
        <meta property="og:site_name" content="Example Blog" />
        <meta property="article:published_time" content="2026-11-01" />
      `,
      bodyHtml: `
        <header><nav><a href="/home">Home</a><a href="/about">About</a></nav></header>
        <div id="content">
          <article>
            <h1>Building Fast Clippers</h1>
            <p>Modern web clippers convert messy HTML into clean Markdown locally in your browser without sending private pages to external servers.</p>
            <p>Read the <a href="/docs/architecture">architecture docs</a> and inspect the diagram below for how each transformation stage runs.</p>
            <img alt="Pipeline" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="/assets/pipeline.png" />
            <pre><code class="language-ts">export const clip = (html: string) => html.trim();</code></pre>
            <table>
              <thead><tr><th>Stage</th><th align="right">Cost</th></tr></thead>
              <tbody><tr><td>Parse</td><td align="right">2ms</td></tr></tbody>
            </table>
          </article>
        </div>
        <footer>Copyright 2026</footer>
      `,
    });

    const result = convertDocument(
      ctx,
      settingsWith({ includeFrontmatter: true }),
      "article",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.source).toBe("article");
    expect(result.markdown).toContain(
      'title: "Building Fast Clippers | Example Blog"',
    );
    expect(result.markdown).toContain('author: "Ada Lovelace"');
    expect(result.markdown).toContain('site: "Example Blog"');
    expect(result.markdown).toContain('clipped: "2026-11-24"');
    expect(result.markdown).toContain(
      "[architecture docs](https://example.com/docs/architecture)",
    );
    expect(result.markdown).toContain(
      "![Pipeline](https://example.com/assets/pipeline.png)",
    );
    expect(result.markdown).toContain(
      "```\nexport const clip = (html: string) => html.trim();\n```",
    );
    expect(result.markdown).toContain("| --- | --- |\n| Parse | 2ms |");

    // Title should not be duplicated
    const titleMatches = result.markdown.match(
      /^#{1,2} Building Fast Clippers$/gm,
    );
    expect(titleMatches?.length ?? 0).toBeLessThanOrEqual(1);
    expect(result.markdown).not.toContain("Copyright 2026");
  });

  test("prefers selection in auto mode when selectionFirst is enabled and resolves relative URLs", () => {
    const ctx = createFixtureContext({
      bodyHtml: "<p>Full page body</p>",
      selectionHtml:
        '<p>Selected <a href="/ref">reference</a> with <del>old</del> text<span hidden>secret</span>.</p>',
    });

    const result = convertDocument(
      ctx,
      settingsWith({ selectionFirst: true }),
      "auto",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("selection");
    expect(result.markdown).toBe(
      "Selected [reference](https://example.com/ref) with ~~old~~ text.",
    );
  });

  test("returns error in explicit selection mode when nothing is selected", () => {
    const ctx = createFixtureContext({ bodyHtml: "<p>Just a page</p>" });
    const result = convertDocument(ctx, settingsWith(), "selection");

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("No text selected on this page");
  });

  test("strips boilerplate and hidden nodes in page mode and respects includeImages/includeLinks toggles", () => {
    const ctx = createFixtureContext({
      bodyHtml: `
        <nav><a href="/nav">Nav Item</a></nav>
        <main>
          <h1>Docs</h1>
          <p>Check <a href="/api">API</a> <img src="/icon.png" alt="Icon" />.</p>
          <div style="display: none">Hidden drawer</div>
        </main>
        <footer>Footer links</footer>
      `,
    });

    const stripped = convertDocument(
      ctx,
      settingsWith({
        stripBoilerplate: true,
        includeImages: false,
        includeLinks: false,
      }),
      "page",
    );

    expect(stripped.ok).toBe(true);
    if (!stripped.ok) return;
    expect(stripped.source).toBe("page");
    expect(stripped.markdown).toBe("# Docs\n\nCheck API .");

    const raw = convertDocument(
      ctx,
      settingsWith({ stripBoilerplate: false }),
      "page",
    );
    expect(raw.ok).toBe(true);
    if (!raw.ok) return;
    expect(raw.markdown).toContain("Nav Item");
    expect(raw.markdown).toContain("Footer links");
    expect(raw.markdown).not.toContain("Hidden drawer");
  });

  test("converts a picked DOM element cleanly without touching sibling content", () => {
    const ctx = createFixtureContext({
      title: "Thread",
      bodyHtml: `
        <aside>Sidebar noise</aside>
        <section id="target">
          <h2>Reply</h2>
          <ul>
            <li><input type="checkbox" checked /> Verified</li>
            <li><input type="checkbox" /> Pending</li>
          </ul>
          <span aria-hidden="true">Hidden badge</span>
        </section>
      `,
    });

    const target = ctx.document.querySelector("#target")!;
    const result = convertElement(target, ctx, settingsWith());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("element");
    expect(result.markdown).toBe("## Reply\n\n- [x] Verified\n- [ ] Pending");
  });
});
