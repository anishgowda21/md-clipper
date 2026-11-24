import TurndownService from "turndown";

const IGNORED_LANGUAGES = new Set(["none", "nohighlight", "no-highlight"]);
const LANG_ATTRS = [
  "data-language",
  "data-lang",
  "data-code-language",
  "data-code-lang",
];
const LANG_CLASS_PATTERNS = [
  /(?:^|\s)(?:language|lang)-([a-z0-9_+#.-]+)/i,
  /(?:^|\s)highlight-source-([a-z0-9_+#.-]+)/i,
  /(?:^|\s)brush:\s*([a-z0-9_+#.-]+)/i,
];

function extractLangFromElement(el: Element | null): string {
  if (!el) return "";

  for (const attr of LANG_ATTRS) {
    const value = el.getAttribute(attr)?.trim().toLowerCase();
    if (value && !IGNORED_LANGUAGES.has(value)) {
      return value;
    }
  }

  const className = el.getAttribute("class") ?? "";
  for (const pattern of LANG_CLASS_PATTERNS) {
    const match = pattern.exec(className);
    const value = match?.[1]?.trim().toLowerCase();
    if (value && !IGNORED_LANGUAGES.has(value)) {
      return value;
    }
  }

  return "";
}

export function detectCodeLanguage(
  pre: Element,
  code: Element | null,
): string {
  return (
    extractLangFromElement(code) ||
    extractLangFromElement(pre) ||
    extractLangFromElement(pre.parentElement)
  );
}

function extractCodeText(pre: Element, code: Element | null): string {
  const source = (code ?? pre).cloneNode(true) as Element;
  for (const button of Array.from(source.querySelectorAll("button"))) {
    button.remove();
  }
  for (const br of Array.from(source.querySelectorAll("br"))) {
    const doc = br.ownerDocument;
    if (doc && br.parentNode) {
      br.parentNode.replaceChild(doc.createTextNode("\n"), br);
    }
  }
  return source.textContent ?? "";
}

function findLeadingTaskCheckbox(li: Element): Element | null {
  const checkChildren = (parent: Element): Element | null => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 3) {
        if ((child.textContent ?? "").trim().length === 0) continue;
        return null;
      }
      if (child.nodeType !== 1) continue;

      const el = child as Element;
      const tag = el.nodeName.toUpperCase();
      if (
        tag === "INPUT" &&
        el.getAttribute("type")?.toLowerCase() === "checkbox"
      ) {
        return el;
      }
      if (tag === "P" || tag === "DIV" || tag === "LABEL") {
        return checkChildren(el);
      }
      return null;
    }
    return null;
  };

  return checkChildren(li);
}

function isCheckboxChecked(checkbox: Element): boolean {
  if (checkbox.hasAttribute("checked")) return true;
  return Boolean((checkbox as HTMLInputElement).checked);
}

type CellAlign = "left" | "center" | "right" | null;

function getCellAlignment(cell: Element): CellAlign {
  const alignAttr = cell.getAttribute("align")?.trim().toLowerCase();
  if (alignAttr === "left" || alignAttr === "center" || alignAttr === "right") {
    return alignAttr;
  }

  const style = cell.getAttribute("style") ?? "";
  const match = /text-align\s*:\s*(left|center|right)\b/i.exec(style);
  if (match?.[1]) {
    return match[1].toLowerCase() as CellAlign;
  }

  return null;
}

function alignmentSeparator(align: CellAlign): string {
  switch (align) {
    case "left":
      return ":---";
    case "center":
      return ":---:";
    case "right":
      return "---:";
    default:
      return "---";
  }
}

function formatTableCell(markdown: string): string {
  return markdown
    .trim()
    .replace(/\r?\n+/g, "<br>")
    .replace(/\\?\|/g, "\\|");
}

interface ParsedRow {
  cells: string[];
  alignments: CellAlign[];
  allTh: boolean;
}

function collectDirectTableRows(table: Element): {
  theadRows: Element[];
  bodyRows: Element[];
} {
  const theadRows: Element[] = [];
  const bodyRows: Element[] = [];

  for (const child of Array.from(table.children)) {
    const tag = child.nodeName.toUpperCase();
    if (tag === "THEAD") {
      for (const row of Array.from(child.children)) {
        if (row.nodeName.toUpperCase() === "TR") theadRows.push(row);
      }
    } else if (tag === "TBODY" || tag === "TFOOT") {
      for (const row of Array.from(child.children)) {
        if (row.nodeName.toUpperCase() === "TR") bodyRows.push(row);
      }
    } else if (tag === "TR") {
      bodyRows.push(child);
    }
  }

  return { theadRows, bodyRows };
}

function parseTableRow(row: Element, service: TurndownService): ParsedRow {
  const cells: string[] = [];
  const alignments: CellAlign[] = [];
  let cellCount = 0;
  let allTh = true;

  for (const child of Array.from(row.children)) {
    const tag = child.nodeName.toUpperCase();
    if (tag !== "TH" && tag !== "TD") continue;

    cellCount++;
    if (tag !== "TH") allTh = false;

    const rawSpan = Number.parseInt(child.getAttribute("colspan") ?? "1", 10);
    const colspan = Number.isFinite(rawSpan)
      ? Math.max(1, Math.min(rawSpan, 50))
      : 1;
    const align = getCellAlignment(child);
    const text = formatTableCell(service.turndown(child as HTMLElement));

    cells.push(text);
    alignments.push(align);
    for (let i = 1; i < colspan; i++) {
      cells.push("");
      alignments.push(align);
    }
  }

  return { cells, alignments, allTh: cellCount > 0 && allTh };
}

function renderMarkdownRow(cells: string[], colCount: number): string {
  const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? "");
  return `| ${padded.join(" | ")} |`;
}

export interface TurndownOptions {
  includeImages?: boolean;
  includeLinks?: boolean;
}

export function createTurndown(options: TurndownOptions = {}): TurndownService {
  const { includeImages = true, includeLinks = true } = options;
  const service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });

  service.remove(["script", "style", "noscript", "iframe", "template"]);
  service.remove((node) => node.nodeName.toLowerCase() === "svg");

  if (!includeImages) {
    service.addRule("stripImages", {
      filter: "img",
      replacement: () => "",
    });
  }

  if (!includeLinks) {
    service.addRule("stripLinks", {
      filter(node) {
        return (
          node.nodeName.toUpperCase() === "A" &&
          Boolean((node as Element).getAttribute("href"))
        );
      },
      replacement(content) {
        return content;
      },
    });
  }

  service.addRule("fencedCodeBlockWithLanguage", {
    filter(node, options) {
      return (
        options.codeBlockStyle === "fenced" &&
        node.nodeName.toUpperCase() === "PRE"
      );
    },
    replacement(_content, node, options) {
      const pre = node as Element;
      const codeEls = pre.querySelectorAll("code");
      const codeEl = codeEls.length === 1 ? (codeEls[0] ?? null) : null;
      const language = detectCodeLanguage(pre, codeEl);
      const code = extractCodeText(pre, codeEl);

      const fenceChar = (options.fence ?? "```").charAt(0);
      let fenceSize = 3;
      const fenceRegex = new RegExp(`^\\${fenceChar}{3,}`, "gm");
      let match: RegExpExecArray | null;
      while ((match = fenceRegex.exec(code)) !== null) {
        if (match[0].length >= fenceSize) {
          fenceSize = match[0].length + 1;
        }
      }

      const fence = fenceChar.repeat(fenceSize);
      return `\n\n${fence}${language}\n${code.replace(/\n$/, "")}\n${fence}\n\n`;
    },
  });

  service.addRule("strikethrough", {
    filter: ["del", "s", "strike" as keyof HTMLElementTagNameMap],
    replacement(content) {
      if (!content.trim()) return "";
      const leading = /^\s*/.exec(content)?.[0] ?? "";
      const trailing = /\s*$/.exec(content)?.[0] ?? "";
      return `${leading}~~${content.trim()}~~${trailing}`;
    },
  });

  service.addRule("taskListItem", {
    filter(node) {
      return (
        node.nodeName.toUpperCase() === "LI" &&
        findLeadingTaskCheckbox(node as Element) !== null
      );
    },
    replacement(content, node, options) {
      const li = node as Element;
      const checkbox = findLeadingTaskCheckbox(li);
      const checked = checkbox ? isCheckboxChecked(checkbox) : false;

      let markerPrefix = `${options.bulletListMarker ?? "-"} `;
      const parent = li.parentElement;
      if (parent?.nodeName.toUpperCase() === "OL") {
        const startAttr = parent.getAttribute("start");
        const start = startAttr ? Number.parseInt(startAttr, 10) : 1;
        const index = Array.from(parent.children).indexOf(li);
        const num = (Number.isFinite(start) ? start : 1) + Math.max(0, index);
        markerPrefix = `${num}. `;
      }

      const indent = " ".repeat(markerPrefix.length);
      const isParagraph = /\n$/.test(content);
      const trimmed = content
        .replace(/^\n+/, "")
        .replace(/\n+$/, "")
        .replace(/^[ \t]+/, "");
      const body =
        (trimmed + (isParagraph ? "\n" : "")).replace(/\n/gm, `\n${indent}`);
      const suffix = li.nextSibling ? "\n" : "";

      return `${markerPrefix}[${checked ? "x" : " "}] ${body}${suffix}`;
    },
  });

  service.addRule("gfmTable", {
    filter(node) {
      return node.nodeName.toUpperCase() === "TABLE";
    },
    replacement(content, node) {
      const table = node as Element;

      // Let nested tables render cleanly by flattening outer layout wrappers
      if (table.querySelector("table") != null) {
        return `\n\n${content.trim()}\n\n`;
      }

      const { theadRows, bodyRows } = collectDirectTableRows(table);
      const parsedThead = theadRows
        .map((row) => parseTableRow(row, service))
        .filter((row) => row.cells.length > 0);
      const parsedBody = bodyRows
        .map((row) => parseTableRow(row, service))
        .filter((row) => row.cells.length > 0);

      const allRows = [...parsedThead, ...parsedBody];
      if (allRows.length === 0) return "";

      const colCount = Math.max(...allRows.map((row) => row.cells.length));
      const hasExplicitHeader =
        parsedThead.length > 0 || (parsedBody[0]?.allTh ?? false);

      // Avoid mangling single-column, single-row, or code-gutter layout tables
      if (
        !hasExplicitHeader &&
        (allRows.length < 2 ||
          colCount < 2 ||
          table.querySelector("pre") != null)
      ) {
        return `\n\n${content.trim()}\n\n`;
      }

      let headerRow: ParsedRow;
      let dataRows: ParsedRow[];

      if (parsedThead.length > 0) {
        headerRow = parsedThead[0]!;
        dataRows = [...parsedThead.slice(1), ...parsedBody];
      } else if (parsedBody[0]?.allTh) {
        headerRow = parsedBody[0]!;
        dataRows = parsedBody.slice(1);
      } else {
        headerRow = {
          cells: Array.from({ length: colCount }, () => ""),
          alignments: parsedBody[0]?.alignments ?? [],
          allTh: false,
        };
        dataRows = parsedBody;
      }

      const alignments: CellAlign[] = Array.from({ length: colCount }, (_, i) => {
        return (
          headerRow.alignments[i] ??
          dataRows.find((r) => r.alignments[i] != null)?.alignments[i] ??
          null
        );
      });

      const lines = [
        renderMarkdownRow(headerRow.cells, colCount),
        `| ${alignments.map(alignmentSeparator).join(" | ")} |`,
        ...dataRows.map((row) => renderMarkdownRow(row.cells, colCount)),
      ];

      const captionEl = Array.from(table.children).find(
        (child) => child.nodeName.toUpperCase() === "CAPTION",
      );
      const caption = captionEl
        ? service.turndown(captionEl as HTMLElement).trim()
        : "";
      const prefix = caption ? `${caption}\n\n` : "";

      return `\n\n${prefix}${lines.join("\n")}\n\n`;
    },
  });

  return service;
}
