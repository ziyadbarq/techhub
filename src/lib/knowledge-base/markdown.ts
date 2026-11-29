/**
 * Turns a Markdown document (a README, a docs page, an exported note) into
 * knowledge-base blocks, keeping its structure instead of one block per line:
 *
 * - Front matter (`---` … `---` at the top): `title` and `description`
 *   become the article's title and summary; every other key is kept in a
 *   properties block, shown beside the article.
 * - A first `# Title` that repeats the title, and a `> quote` that repeats
 *   the description, are dropped — the article shows them already.
 * - Fenced code becomes one code block (with its language); a pipe table
 *   one table block; `---` a divider.
 * - `##` → heading, `###` → subheading, `####` and deeper → minor heading
 *   (with no front-matter title, the first `#` becomes the title). A bold
 *   line on its own (`**How do I …?**`, an FAQ question) is a minor
 *   heading too.
 * - List items become list blocks; lines of one paragraph join into one.
 *
 * Text only: nothing is parsed as HTML. Inline Markdown (bold, `code`,
 * links) stays in the text and is drawn by the reader.
 */

import type { BlockType } from "./editor";

export interface ImportedBlock {
  type: BlockType;
  text: string;
  lang?: string;
}

export interface MarkdownImport {
  title: string | null;
  summary: string | null;
  blocks: ImportedBlock[];
}

/** Whether pasted text reads as Markdown worth importing structurally. */
export function looksLikeMarkdown(raw: string): boolean {
  const text = raw.replace(/\r\n?/g, "\n");
  return (
    /^---\n[\s\S]*?\n---\s*(\n|$)/.test(text.trimStart()) ||
    /^```/m.test(text) ||
    /^\s*\|.+\|\s*\n\s*\|?\s*:?-{3,}/m.test(text) ||
    /^#{1,6}[ \t]+\S/m.test(text)
  );
}

const FENCE = /^(\s*)(```+|~~~+)\s*([\w+#.-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^\s*[-*+•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const BOLD_LINE = /^(?:\*\*|__)([^*_]+?)(?:\*\*|__):?$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

function unquote(value: string): string {
  const v = value.trim();
  if (
    v.length >= 2 &&
    ((v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'")))
  ) {
    return v.slice(1, -1);
  }
  return v;
}

/** Same text, ignoring case, spacing and trailing punctuation. */
function same(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[.。!\s]+$/, "")
      .trim();
  return norm(a) === norm(b);
}

export function importMarkdown(raw: string): MarkdownImport {
  let text = raw.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
  let title: string | null = null;
  let summary: string | null = null;
  const properties: string[] = [];

  // Front matter.
  const front = /^\s*---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (front) {
    for (const line of front[1].split("\n")) {
      const match = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line);
      if (!match) continue;
      const key = match[1];
      const value = unquote(match[2]);
      if (!value) continue;
      if (key.toLowerCase() === "title") title = value;
      else if (
        key.toLowerCase() === "description" ||
        key.toLowerCase() === "summary"
      )
        summary = value;
      else properties.push(`${key}: ${value}`);
    }
    text = text.slice(front[0].length);
  }

  const blocks: ImportedBlock[] = [];
  if (properties.length > 0) {
    blocks.push({ type: "properties", text: properties.join("\n") });
  }

  const lines = text.split("\n");
  let paragraph: string[] = [];
  let quote: string[] = [];
  let sawContent = false;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    // A bold line standing alone reads as a heading ("**Can I …?**").
    const bold = paragraph.length === 1 ? BOLD_LINE.exec(paragraph[0]) : null;
    if (bold) {
      blocks.push({ type: "minorheading", text: bold[1].trim() });
      paragraph = [];
      sawContent = true;
      return;
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
    sawContent = true;
  };
  const flushQuote = () => {
    if (quote.length === 0) return;
    const body = quote.join("\n").trim();
    quote = [];
    // A lead quote repeating the description is already the summary.
    if (!body || (!sawContent && same(body, summary))) return;
    if (!summary && !sawContent && blocks.every((b) => b.type === "properties"))
      summary = body;
    else blocks.push({ type: "quote", text: body });
    sawContent = true;
  };
  const flush = () => {
    flushParagraph();
    flushQuote();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Fenced code: everything up to the closing fence, as written.
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const marker = fence[2];
      const indent = fence[1].length;
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(marker)) {
        code.push(
          indent
            ? lines[i].replace(new RegExp(`^ {0,${indent}}`), "")
            : lines[i],
        );
        i++;
      }
      blocks.push({
        type: "code",
        text: code.join("\n"),
        ...(fence[3] ? { lang: fence[3] } : {}),
      });
      sawContent = true;
      continue;
    }

    // Pipe table: a header row, a separator row, then rows.
    if (
      TABLE_ROW.test(line) &&
      i + 1 < lines.length &&
      TABLE_SEPARATOR.test(lines[i + 1])
    ) {
      flush();
      const rows = [line.trim(), lines[i + 1].trim()];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) {
        rows.push(lines[i].trim());
        i++;
      }
      i--;
      blocks.push({ type: "table", text: rows.join("\n") });
      sawContent = true;
      continue;
    }

    if (!line.trim()) {
      flush();
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const level = heading[1].length;
      const value = heading[2];
      if (
        level === 1 &&
        !sawContent &&
        (title === null || same(value, title))
      ) {
        title ??= value;
        continue;
      }
      blocks.push({
        type:
          level <= 2 ? "heading" : level === 3 ? "subheading" : "minorheading",
        text: value,
      });
      sawContent = true;
      continue;
    }

    if (RULE.test(line)) {
      flush();
      blocks.push({ type: "divider", text: "" });
      continue;
    }

    const q = QUOTE.exec(line);
    if (q) {
      flushParagraph();
      quote.push(q[1]);
      continue;
    }
    flushQuote();

    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      flushParagraph();
      blocks.push({
        type: bullet ? "bullet" : "numbered",
        text: (bullet ?? numbered)![1].trim(),
      });
      sawContent = true;
      continue;
    }

    // A wrapped line of the list item above it.
    const last = blocks.at(-1);
    if (
      paragraph.length === 0 &&
      /^\s{2,}\S/.test(line) &&
      last &&
      (last.type === "bullet" || last.type === "numbered")
    ) {
      last.text = `${last.text} ${line.trim()}`;
      continue;
    }

    paragraph.push(line.trim());
  }
  flush();

  return { title, summary, blocks };
}

/** "key: value" lines of a properties block. */
export function parseProperties(
  text: string,
): Array<{ key: string; value: string }> {
  return text
    .split("\n")
    .map((line) => /^\s*([^:]+?)\s*:\s*(.+?)\s*$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ key: m[1], value: m[2] }));
}

/** A Markdown pipe table's header and rows (separator dropped). */
export function parseTable(text: string): { head: string[]; rows: string[][] } {
  const split = (row: string) => {
    const body = row.trim().replace(/^\|/, "").replace(/\|$/, "");
    const cells: string[] = [];
    let cell = "";
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === "\\" && body[i + 1] === "|") {
        cell += "|";
        i++;
      } else if (ch === "|") {
        cells.push(cell.trim());
        cell = "";
      } else {
        cell += ch;
      }
    }
    cells.push(cell.trim());
    return cells;
  };
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { head: [], rows: [] };
  const head = split(lines[0]);
  const body = lines.slice(1).filter((l) => !TABLE_SEPARATOR.test(l));
  return { head, rows: body.map(split) };
}
