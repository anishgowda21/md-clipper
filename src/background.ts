import type { ClipMode } from "./messages";
import { getUnsupportedPageReason } from "./page-guard";
import { loadSettings, type Settings } from "./settings";

const MENU_IDS = {
  page: "md-clipper-page",
  selection: "md-clipper-selection",
  link: "md-clipper-link",
  pick: "md-clipper-pick",
} as const;

function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.page,
      title: "Copy page as Markdown",
      contexts: ["page", "frame"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.selection,
      title: "Copy selection as Markdown",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.link,
      title: "Copy link as Markdown",
      contexts: ["link"],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.pick,
      title: "Pick element to copy as Markdown",
      contexts: ["page", "frame", "selection", "link", "image"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
});

async function ensureContentScript(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void handleContextMenuClick(info, tab).catch((error) => {
    console.error("MD Clipper context menu error:", error);
  });
});

async function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab: chrome.tabs.Tab | undefined,
): Promise<void> {
  if (getUnsupportedPageReason(tab) !== null || tab?.id === undefined) {
    return;
  }

  const tabId = tab.id;
  await ensureContentScript(tabId);

  if (info.menuItemId === MENU_IDS.link) {
    if (!info.linkUrl) return;
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (url: string, fallbackText: string | undefined) => {
        return globalThis.__mdClipperCopyLinkAndToast?.(url, fallbackText);
      },
      args: [info.linkUrl, info.selectionText],
    });
    return;
  }

  const settings = await loadSettings();

  if (info.menuItemId === MENU_IDS.pick) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (currentSettings: Settings) => {
        globalThis.__mdClipperStartPicker?.(currentSettings);
      },
      args: [settings],
    });
    return;
  }

  const mode: ClipMode =
    info.menuItemId === MENU_IDS.selection ? "selection" : "auto";

  await chrome.scripting.executeScript({
    target: { tabId },
    func: (currentSettings: Settings, clipMode: ClipMode) => {
      return globalThis.__mdClipperClipAndToast?.(currentSettings, clipMode);
    },
    args: [settings, mode],
  });
}
