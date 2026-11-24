import type { Settings } from "./settings";

export type ContentSource = "selection" | "article" | "page" | "element";
export type ClipMode = "auto" | "selection" | "article" | "page";

export type ExtractResult =
  | {
      ok: true;
      markdown: string;
      source: ContentSource;
      title?: string;
      url?: string;
    }
  | {
      ok: false;
      error: string;
    };

declare global {
  var __mdClipperExtract:
    | ((settings: Settings, mode?: ClipMode) => ExtractResult)
    | undefined;
  var __mdClipperClipAndToast:
    | ((settings: Settings, mode?: ClipMode) => Promise<void>)
    | undefined;
  var __mdClipperCopyLinkAndToast:
    | ((url: string, fallbackText?: string) => Promise<void>)
    | undefined;
  var __mdClipperStartPicker: ((settings: Settings) => void) | undefined;
  var __mdClipperPickerCleanup: (() => void) | null | undefined;
}
