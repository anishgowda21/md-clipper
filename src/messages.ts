export type ContentSource = "selection" | "article" | "page";

export interface CopyResultMessage {
  type: "copy-result";
  ok: boolean;
  chars: number;
  source: ContentSource;
}
