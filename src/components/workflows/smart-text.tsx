/**
 * SmartText
 *
 * Formats unformatted plain text (prose, embedded SQL queries, lists) for
 * readability without deleting or altering any content.
 */

"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type TextSegment =
  | { kind: "prose"; text: string }
  | { kind: "sql"; label?: string; text: string };

// Matches an embedded SQL query (optionally preceded by a short label like "SQL query:-")
// starting with SELECT ... FROM or WITH ... SELECT.
const EMBEDDED_SQL_RE =
  /(?:^|(?<=\s))((?:sql(?:\s+query)?\s*[:=-]{1,2}\s*)?)((?:with\s+[a-z0-9_"]+\s+as\s*\([\s\S]+?\)\s*)?select\s+[\s\S]+?\s+from\s+[\s\S]+)$/i;

/**
 * Splits a string into prose and an optional embedded SQL block while
 * preserving every character of the original content.
 */
function splitSegments(raw: string): TextSegment[] {
  const match = EMBEDDED_SQL_RE.exec(raw);
  if (!match || match.index === undefined) {
    return [{ kind: "prose", text: raw }];
  }

  const before = raw.slice(0, match.index).trimEnd();
  const label = match[1]?.trim() || undefined;
  const sql = match[2].trim();

  const segments: TextSegment[] = [];
  if (before) {
    segments.push({ kind: "prose", text: before });
  }
  segments.push({ kind: "sql", label, text: sql });
  return segments;
}

/**
 * Adds visual line breaks before major SQL clauses without removing or
 * modifying any token or character of the query.
 */
function formatSqlForDisplay(sql: string): string {
  // If the author already formatted it across multiple lines, preserve as-is.
  if (sql.includes("\n")) return sql;

  return sql
    .replace(
      /\s+(?=(?:left|right|inner|full|cross|outer)?\s*join\b|from\b|where\b|group\s+by\b|having\b|order\s+by\b|union(?:\s+all)?\b|limit\b|fetch\b)/gi,
      "\n",
    )
    .replace(/\s+(?=(?:and|or)\b)/gi, "\n  ");
}

/**
 * Breaks long single-line prose into readable paragraphs (every 2 sentences)
 * without removing any characters. Preserves existing newlines verbatim.
 */
function formatProseParagraphs(text: string): string[] {
  if (text.includes("\n")) {
    return text.split(/\n{2,}/);
  }
  if (text.length < 220) {
    return [text];
  }
  const sentences = text.split(/(?<=[.!?])\s+/);
  if (sentences.length <= 2) {
    return [text];
  }
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    paragraphs.push(sentences.slice(i, i + 2).join(" "));
  }
  return paragraphs;
}

function SqlBlock({ label, text }: { label?: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const formatted = formatSqlForDisplay(text);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="border-border bg-muted/50 overflow-hidden rounded-lg border">
      <div className="border-border bg-muted/80 flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-[10px]">
            SQL
          </Badge>
          {label ? (
            <span className="text-muted-foreground text-xs">{label}</span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs"
          onClick={handleCopy}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </Button>
      </div>
      <pre className="text-foreground overflow-x-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {formatted}
      </pre>
    </div>
  );
}

export function SmartText({ text }: { text: string }) {
  const segments = splitSegments(text);

  return (
    <div className="space-y-3">
      {segments.map((seg, idx) =>
        seg.kind === "sql" ? (
          <SqlBlock key={idx} label={seg.label} text={seg.text} />
        ) : (
          <div key={idx} className="space-y-2 leading-relaxed">
            {formatProseParagraphs(seg.text).map((para, pIdx) => (
              <p key={pIdx} className="whitespace-pre-wrap">
                {para}
              </p>
            ))}
          </div>
        ),
      )}
    </div>
  );
}
