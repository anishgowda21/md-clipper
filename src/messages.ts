export interface MarkdownMessage {
  type: "markdown";
  title: string;
  url: string;
  markdown: string;
}
