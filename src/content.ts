import type { PageInfoMessage } from "./messages";

const message: PageInfoMessage = {
  type: "page-info",
  title: document.title,
  url: location.href,
  htmlLenght: document.documentElement.outerHTML.length,
};

void chrome.runtime.sendMessage(message);
