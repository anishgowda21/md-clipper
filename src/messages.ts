import type { Settings } from "./settings";

export type ContentSource = "selection" | "article" | "page";

export type ExtractResult =
  | {
      ok: true;
      markdown: string;
      source: ContentSource;
    }
  | {
      ok: false;
      error: string;
    };

declare global {
  var __mdClipperExtract: ((settings: Settings) => ExtractResult) | undefined;
}
