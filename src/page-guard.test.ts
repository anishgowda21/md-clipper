import { describe, expect, test } from "bun:test";
import { getUnsupportedPageReason } from "./page-guard";

describe("getUnsupportedPageReason", () => {
  test("allows standard http, https, and file URLs", () => {
    expect(
      getUnsupportedPageReason({ id: 1, url: "https://example.com/article" }),
    ).toBeNull();
    expect(
      getUnsupportedPageReason({ id: 1, url: "http://localhost:3000" }),
    ).toBeNull();
    expect(
      getUnsupportedPageReason({ id: 1, url: "file:///Users/test/doc.html" }),
    ).toBeNull();
  });

  test("falls back to pendingUrl when url is not yet set", () => {
    expect(
      getUnsupportedPageReason({ id: 1, pendingUrl: "https://example.com" }),
    ).toBeNull();
    expect(
      getUnsupportedPageReason({ id: 1, pendingUrl: "chrome://settings" }),
    ).toBe("Can't clip browser internal pages");
  });

  test("rejects missing tab or missing URL", () => {
    expect(getUnsupportedPageReason(undefined)).toBe("No active tab");
    expect(getUnsupportedPageReason({ url: "https://example.com" })).toBe(
      "No active tab",
    );
    expect(getUnsupportedPageReason({ id: 1 })).toContain("restricted");
  });

  test("rejects browser internal protocols", () => {
    for (const url of [
      "chrome://extensions/",
      "chrome-extension://abcdef/popup.html",
      "edge://settings",
      "about:blank",
      "view-source:https://example.com",
      "devtools://devtools/bundled/inspector.html",
    ]) {
      expect(getUnsupportedPageReason({ id: 1, url })).toBe(
        "Can't clip browser internal pages",
      );
    }
  });

  test("rejects browser extension stores", () => {
    for (const url of [
      "https://chromewebstore.google.com/detail/foo/bar",
      "https://chrome.google.com/webstore/detail/foo/bar",
      "https://microsoftedge.microsoft.com/addons/detail/foo",
      "https://addons.mozilla.org/en-US/firefox/",
    ]) {
      expect(getUnsupportedPageReason({ id: 1, url })).toBe(
        "Can't clip browser extension store pages",
      );
    }
  });
});
