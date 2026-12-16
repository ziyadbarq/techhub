"use client";

import { useState } from "react";

interface TagPillListProps {
  items: string[];
  maxVisible?: number;
}

export function TagPillList({ items, maxVisible = 6 }: TagPillListProps) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) return <>—</>;

  const hasOverflow = items.length > maxVisible;
  const visible = expanded || !hasOverflow ? items : items.slice(0, maxVisible);
  const remaining = items.length - maxVisible;

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {visible.map((item, idx) => (
        <span
          key={`${item}-${idx}`}
          className="border-border bg-muted/60 text-foreground inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
        >
          {item}
        </span>
      ))}
      {hasOverflow ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground inline-flex items-center rounded-md border border-dashed px-2 py-0.5 text-xs font-medium transition-colors"
        >
          {expanded ? "Show less" : `+${remaining} more`}
        </button>
      ) : null}
    </span>
  );
}
