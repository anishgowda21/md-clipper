export interface TabLike {
  id?: number;
  url?: string;
  pendingUrl?: string;
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "file:"]);

function isExtensionStoreUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();

  if (host === "chromewebstore.google.com") return true;
  if (host === "chrome.google.com" && path.startsWith("/webstore")) return true;
  if (host === "microsoftedge.microsoft.com" && path.startsWith("/addons")) {
    return true;
  }
  if (host === "addons.mozilla.org") return true;

  return false;
}

export function getUnsupportedPageReason(
  tab: TabLike | undefined,
): string | null {
  if (!tab || tab.id === undefined) {
    return "No active tab";
  }

  const rawUrl = tab.url || tab.pendingUrl;
  if (!rawUrl) {
    return "Can't clip this page (restricted or inaccessible URL)";
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return "Can't clip this page (invalid URL)";
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return "Can't clip browser internal pages";
  }

  if (isExtensionStoreUrl(parsed)) {
    return "Can't clip browser extension store pages";
  }

  return null;
}
