"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { isBodyBlock } from "@/lib/knowledge-base/editor";
import { parseTable } from "@/lib/knowledge-base/markdown";
import type { KnowledgeBlock } from "@/lib/knowledge-base/schema";
import { cn } from "@/lib/utils";

import { InlineText } from "./inline-text";

/** Returns the 1-based list number for each numbered block (consecutive runs restart at 1). */
export function listNumbers(blocks: readonly KnowledgeBlock[]): number[] {
  const numbers: number[] = [];
  let run = 0;
  for (const block of blocks) {
    run = block.type === "numbered" ? run + 1 : 0;
    numbers.push(run);
  }
  return numbers;
}

/** Anchor id of a heading block, for "On this page". */
export function headingId(block: KnowledgeBlock): string {
  return `kb-${block.id}`;
}

/** The article's headings, in order, for an outline. */
export function outlineOf(
  blocks: readonly KnowledgeBlock[],
): Array<{ id: string; text: string; level: 1 | 2 | 3 }> {
  const level = (type: KnowledgeBlock["type"]) =>
    type === "heading" ? 1 : type === "subheading" ? 2 : 3;
  return blocks
    .filter(
      (b) =>
        (b.type === "heading" ||
          b.type === "subheading" ||
          b.type === "minorheading") &&
        b.text.trim(),
    )
    .map((b) => ({
      id: headingId(b),
      text: b.text.replace(/[`*]/g, ""),
      level: level(b.type),
    }));
}

/** Read-only rendering of article blocks. Text only — never HTML. */
export function KnowledgeBlocksView({
  blocks,
  placeholder,
  className,
}: {
  blocks: readonly KnowledgeBlock[];
  placeholder?: string;
  className?: string;
}) {
  const numbers = listNumbers(blocks);
  return (
    <div
      className={cn(
        "text-foreground/90 space-y-4 text-[15px] leading-7 break-words",
        className,
      )}
    >
      {blocks.map((block, index) => {
        if (!isBodyBlock(block)) return null;
        if (block.type === "divider")
          return <hr key={block.id} className="border-border my-8" />;
        const empty = !block.text.trim();
        const text = empty ? (placeholder ?? "") : block.text;
        if (empty && !placeholder) return null;
        const muted = empty ? "text-muted-foreground/60 italic" : "";
        const inline = empty ? text : <InlineText text={text} />;
        switch (block.type) {
          case "heading":
            return (
              <h2
                key={block.id}
                id={headingId(block)}
                className={cn(
                  "text-foreground scroll-mt-24 border-b pt-6 pb-2 text-2xl font-semibold tracking-tight first:pt-0",
                  muted,
                )}
              >
                {inline}
              </h2>
            );
          case "subheading":
            return (
              <h3
                key={block.id}
                id={headingId(block)}
                className={cn(
                  "text-foreground scroll-mt-24 pt-3 text-lg font-semibold first:pt-0",
                  muted,
                )}
              >
                {inline}
              </h3>
            );
          case "minorheading":
            return (
              <h4
                key={block.id}
                id={headingId(block)}
                className={cn(
                  "text-foreground scroll-mt-24 pt-2 text-[15px] font-semibold first:pt-0",
                  muted,
                )}
              >
                {inline}
              </h4>
            );
          case "quote":
            return (
              <blockquote
                key={block.id}
                className={cn(
                  "border-barq-yellow bg-muted/50 rounded-r-md border-l-4 px-4 py-3 whitespace-pre-wrap",
                  muted,
                )}
              >
                {inline}
              </blockquote>
            );
          case "bullet":
            return (
              <p
                key={block.id}
                className={cn("flex gap-3 whitespace-pre-wrap", muted)}
              >
                <span
                  aria-hidden="true"
                  className="bg-foreground/60 mt-[11px] size-1.5 shrink-0 rounded-full"
                />
                <span className="min-w-0">{inline}</span>
              </p>
            );
          case "numbered":
            return (
              <p
                key={block.id}
                className={cn("flex gap-3 whitespace-pre-wrap", muted)}
              >
                <span
                  aria-hidden="true"
                  className="text-muted-foreground w-5 shrink-0 text-right font-medium tabular-nums"
                >
                  {numbers[index]}.
                </span>
                <span className="min-w-0">{inline}</span>
              </p>
            );
          case "code":
            return empty ? (
              <p key={block.id} className={muted}>
                {text}
              </p>
            ) : (
              <CodeBlock key={block.id} code={block.text} lang={block.lang} />
            );
          case "table":
            return empty ? (
              <p key={block.id} className={muted}>
                {text}
              </p>
            ) : (
              <TableBlock key={block.id} source={block.text} />
            );
          default:
            return (
              <p key={block.id} className={cn("whitespace-pre-wrap", muted)}>
                {inline}
              </p>
            );
        }
      })}
    </div>
  );
}

export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="bg-header text-header-foreground border-header-border overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-1.5">
        <span className="text-header-muted font-mono text-[11px] tracking-wide uppercase">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="text-header-muted hover:text-header-foreground inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] transition-colors hover:bg-white/10"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3 text-[13px] leading-6">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

export function TableBlock({ source }: { source: string }) {
  const { head, rows } = parseTable(source);
  if (head.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-left text-[13.5px] leading-6">
        <thead className="bg-muted/60">
          <tr>
            {head.map((cell, i) => (
              <th
                key={i}
                scope="col"
                className="text-foreground border-b px-3 py-2 font-semibold whitespace-nowrap"
              >
                <CellText text={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="even:bg-muted/25 border-b last:border-b-0">
              {head.map((_, c) => (
                <td key={c} className="px-3 py-2 align-top">
                  {row[c] ? <CellText text={row[c]} /> : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A table cell's text; `<br>` (as GitHub Markdown writes it) is a new line. */
function CellText({ text }: { text: string }) {
  const lines = text.split(/<br\s*\/?>/i);
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 ? <br /> : null}
          <InlineText text={line} />
        </span>
      ))}
    </>
  );
}
