/**
 * Turns the formatted copy of a web page or Word document (the clipboard's
 * text/html) into knowledge-base blocks: headings, paragraphs, lists,
 * tables, quotes and code keep their shape.
 *
 * Safe by construction: the HTML is parsed into an inert document (nothing
 * runs, nothing loads) and only its text and structure are read. No HTML is
 * kept — inline bold, italic, code and http(s) links become the same
 * Markdown-style text the editor already uses.
 *
 * Page furniture is dropped: a "Table of Contents" and its in-page links
 * (the article gets its own outline), scripts, styles and images.
 */

import type { ImportedBlock, MarkdownImport } from "./markdown";

const DROP = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "meta",
  "link",
  "img",
  "svg",
  "video",
  "audio",
  "iframe",
  "object",
  "button",
  "input",
  "select",
  "textarea",
  "form",
  "nav",
]);

const BLOCK_TAGS = new Set([
  "p",
  "div",
  "section",
  "article",
  "main",
  "header",
  "footer",
  "aside",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "table",
  "pre",
  "blockquote",
  "hr",
  "figure",
  "dl",
  "dt",
  "dd",
]);

/** Whether the clipboard's HTML has structure worth importing. */
export function htmlHasStructure(html: string): boolean {
  return /<(table|h[1-6]|ul|ol|li|blockquote|pre)\b/i.test(html);
}

function clean(text: string): string {
  return text
    .replace(/[\u00a0\u2007\u202f\t]/g, " ")
    .replace(/[\u200b\u200e\u200f\ufeff]/g, "")
    .replace(/[ ]{2,}/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

/** A link inside the page itself (a table of contents entry, an anchor). */
function isInPageLink(href: string | null): boolean {
  return (
    !href || href.startsWith("#") || /#_?toc/i.test(href) || /#_/.test(href)
  );
}

function tag(node: Node): string {
  return node.nodeType === 1 ? (node as Element).tagName.toLowerCase() : "";
}

/**
 * The text of an inline run, with bold / italic / code / links written the
 * Markdown way. `lineBreak` is what a <br> becomes.
 */
function inline(node: Node, lineBreak: string): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  if (node.nodeType !== 1) return "";
  const t = tag(node);
  if (DROP.has(t)) return "";
  if (t === "br") return lineBreak;
  const inner = Array.from(node.childNodes)
    .map((child) => inline(child, lineBreak))
    .join("");
  const trimmed = inner.trim();
  if (!trimmed) return inner;
  const wrap = (mark: string) => {
    const lead = inner.match(/^\s*/)?.[0] ?? "";
    const tail = inner.match(/\s*$/)?.[0] ?? "";
    return `${lead}${mark}${trimmed}${mark}${tail}`;
  };
  switch (t) {
    case "strong":
    case "b":
      return trimmed.includes("**") ? inner : wrap("**");
    case "em":
    case "i":
      return trimmed.includes("*") ? inner : wrap("*");
    case "code":
    case "kbd":
      return trimmed.includes("`") ? inner : wrap("`");
    case "a": {
      const href = (node as Element).getAttribute("href");
      if (isInPageLink(href) || !/^(https?:|mailto:)/i.test(href ?? "")) {
        return inner;
      }
      return trimmed === href ? trimmed : `[${trimmed}](${href})`;
    }
    default:
      return inner;
  }
}

function hasBlockChild(element: Element): boolean {
  return Array.from(element.children).some(
    (child) => BLOCK_TAGS.has(tag(child)) || hasBlockChild(child),
  );
}

/** Text made only of in-page links (a table of contents line). */
function onlyInPageLinks(element: Element): boolean {
  const links = Array.from(element.querySelectorAll("a"));
  if (links.length === 0) return false;
  if (!links.every((a) => isInPageLink(a.getAttribute("href")))) return false;
  const linkText = links.map((a) => a.textContent ?? "").join("");
  return clean(linkText).length >= clean(element.textContent ?? "").length - 2;
}

const BULLET_MARK = /^[·•▪◦●■□○§➢✓-]\s+/;
const NUMBER_MARK = /^(\d{1,3}|[a-zA-Z])[.)]\s+/;

function tableToMarkdown(table: HTMLTableElement): string | null {
  const rows = Array.from(table.rows)
    .map((row) =>
      Array.from(row.cells).map((cell) => {
        // Lines inside a cell (paragraphs, list items) stay lines.
        const parts: string[] = [];
        const visit = (node: Element) => {
          for (const child of Array.from(node.children)) {
            const t = tag(child);
            if (DROP.has(t)) continue;
            if (t === "li") {
              const ordered = tag(child.parentElement ?? child) === "ol";
              const index =
                Array.from(child.parentElement?.children ?? []).indexOf(child) +
                1;
              const text = clean(inline(child, " "));
              if (text) parts.push(ordered ? `${index}. ${text}` : `• ${text}`);
            } else if (BLOCK_TAGS.has(t) && hasBlockChild(child)) {
              visit(child);
            } else if (BLOCK_TAGS.has(t)) {
              const text = clean(inline(child, "<br>"));
              if (text) parts.push(text.replace(/^[·•▪◦]\s+/, "• "));
            }
          }
        };
        if (hasBlockChild(cell)) visit(cell);
        else {
          const text = clean(inline(cell, "<br>"));
          if (text) parts.push(text);
        }
        return parts.join("<br>").replace(/\n/g, "<br>").replace(/\|/g, "\\|");
      }),
    )
    .filter((cells) => cells.some((c) => c));
  if (rows.length === 0) return null;
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => [...r, ...Array(width - r.length).fill("")];
  const line = (r: string[]) => `| ${pad(r).join(" | ")} |`;
  return [
    line(rows[0]),
    line(Array(width).fill("---")),
    ...rows.slice(1).map(line),
  ].join("\n");
}

export function importHtml(html: string): MarkdownImport {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: ImportedBlock[] = [];
  let title: string | null = null;

  const push = (block: ImportedBlock) => {
    if (block.type !== "divider" && !block.text.trim()) return;
    blocks.push(block);
  };

  const paragraph = (element: Element | Node) => {
    const text = clean(inline(element, "\n"));
    if (!text) return;
    if (/^table of contents?:?$/i.test(text.replace(/[*_`]/g, "").trim()))
      return;
    if (element.nodeType === 1 && onlyInPageLinks(element as Element)) return;
    const bullet = BULLET_MARK.exec(text);
    if (bullet)
      return push({ type: "bullet", text: text.slice(bullet[0].length) });
    const numbered = NUMBER_MARK.exec(text);
    // "1. Introduction" alone on a line is more often a step than a heading.
    if (numbered && text.length > numbered[0].length)
      return push({ type: "numbered", text: text.slice(numbered[0].length) });
    push({ type: "paragraph", text });
  };

  const list = (element: Element) => {
    const ordered = tag(element) === "ol";
    for (const item of Array.from(element.children)) {
      if (tag(item) !== "li") {
        walk(item);
        continue;
      }
      // The item's own text, then any list nested in it.
      const own = item.cloneNode(true) as Element;
      own.querySelectorAll("ul, ol, table").forEach((n) => n.remove());
      const text = clean(inline(own, " "));
      if (text && !onlyInPageLinks(own))
        push({ type: ordered ? "numbered" : "bullet", text });
      for (const nested of Array.from(item.children)) {
        const t = tag(nested);
        if (t === "ul" || t === "ol") list(nested);
        else if (t === "table") walk(nested);
      }
    }
  };

  function walk(node: Node) {
    if (node.nodeType === 3) {
      if (clean(node.textContent ?? "")) paragraph(node);
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const t = tag(element);
    if (DROP.has(t)) return;
    const cls = `${element.getAttribute("class") ?? ""} ${element.id}`;
    if (/\b(toc|ez-toc|table-of-contents)\b/i.test(cls)) return;

    if (/^h[1-6]$/.test(t)) {
      const text = clean(inline(element, " ").replace(/\*\*/g, ""));
      if (!text || /^table of contents?:?$/i.test(text)) return;
      const level = Number(t[1]);
      if (level === 1 && title === null && blocks.length === 0) {
        title = text;
        return;
      }
      push({
        type:
          level <= 2 ? "heading" : level === 3 ? "subheading" : "minorheading",
        text,
      });
      return;
    }
    switch (t) {
      case "table": {
        const md = tableToMarkdown(element as HTMLTableElement);
        if (md) push({ type: "table", text: md });
        return;
      }
      case "ul":
      case "ol":
        list(element);
        return;
      case "pre":
        push({
          type: "code",
          text: (element.textContent ?? "").replace(/\n$/, ""),
        });
        return;
      case "blockquote":
        push({ type: "quote", text: clean(inline(element, "\n")) });
        return;
      case "hr":
        push({ type: "divider", text: "" });
        return;
    }
    if (hasBlockChild(element)) {
      for (const child of Array.from(element.childNodes)) walk(child);
      return;
    }
    paragraph(element);
  }

  for (const child of Array.from(doc.body.childNodes)) walk(child);

  // A divider at either end, or two in a row, is page furniture.
  const tidy = blocks.filter(
    (b, i, all) =>
      b.type !== "divider" ||
      (i > 0 && i < all.length - 1 && all[i - 1].type !== "divider"),
  );
  return { title, summary: null, blocks: tidy };
}
