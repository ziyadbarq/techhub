"use client";

import { cn } from "@/lib/utils";

/**
 * Renders a numeric count with tabular numerals so digit widths stay aligned
 * across KPI cards, counters, and summary rows.
 */
export function AnimatedCount({
  value,
  className,
  prefix,
  suffix,
}: {
  value: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {value.toLocaleString()}
      {suffix}
    </span>
  );
}
