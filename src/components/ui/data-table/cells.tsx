"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { useDateFormat } from "@/contexts/user-preferences-context";
import { RelativeTime } from "@/components/ui/relative-time";
import { cn } from "@/lib/utils";
import { getStatusBadgeClasses } from "@/lib/utils/status-colors";

export interface CopyableCodeCellProps {
  value: string | null | undefined;
  label?: string;
  fallback?: string;
  className?: string;
}

/**
 * Monospace code/key chip that copies itself on click.
 * Stops propagation so it works safely inside clickable table rows.
 */
export function CopyableCodeCell({
  value,
  label = "value",
  fallback = "—",
  className,
}: CopyableCodeCellProps) {
  const [copied, setCopied] = React.useState(false);

  if (!value) {
    return <span className="text-muted-foreground text-sm">{fallback}</span>;
  }

  const handleCopy = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(`Could not copy ${label}`);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${label}`}
      aria-label={`Copy ${label} ${value}`}
      data-row-click-ignore
      className={cn(
        "group bg-muted text-foreground hover:bg-accent inline-flex max-w-full items-center gap-1.5 rounded px-2 py-0.5 font-mono text-xs transition-colors",
        className,
      )}
    >
      <span className="truncate">{value}</span>
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Copy className="text-muted-foreground h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      )}
    </button>
  );
}

export interface EntityTitleCellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  monoSubtitle?: boolean;
  className?: string;
}

/**
 * Primary entity column cell: bold title with optional clamped subtitle/description.
 */
export function EntityTitleCell({
  title,
  subtitle,
  monoSubtitle = false,
  className,
}: EntityTitleCellProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="truncate font-medium">{title}</span>
      {subtitle ? (
        <span
          className={cn(
            "text-muted-foreground line-clamp-1 text-xs",
            monoSubtitle && "font-mono",
          )}
        >
          {subtitle}
        </span>
      ) : null}
    </div>
  );
}

export interface DateCellProps {
  value: Date | string | null | undefined;
  includeTime?: boolean;
  relative?: boolean;
  /** Treat `value` as a `@db.Date` calendar date (UTC midnight, no timezone shift). */
  calendarDate?: boolean;
  className?: string;
}

/**
 * Centralized date/datetime cell using user timezone & dateFormat preferences,
 * `tabular-nums`, and a native tooltip showing the full timestamp with timezone.
 */
export function DateCell({
  value,
  includeTime = false,
  relative = false,
  calendarDate = false,
  className,
}: DateCellProps) {
  const {
    formatCalendarDate,
    formatDate,
    formatDateTime,
    formatDateTimeWithTz,
  } = useDateFormat();

  const cellClassName = cn(
    "text-muted-foreground text-sm whitespace-nowrap tabular-nums",
    className,
  );

  if (calendarDate) {
    return <span className={cellClassName}>{formatCalendarDate(value)}</span>;
  }

  if (relative) {
    return <RelativeTime value={value} className={cellClassName} />;
  }

  const display = includeTime ? formatDateTime(value) : formatDate(value);

  const tooltip = value ? formatDateTimeWithTz(value) : undefined;

  return (
    <span
      title={tooltip !== "—" ? tooltip : undefined}
      className={cellClassName}
    >
      {display}
    </span>
  );
}

export interface StatusBadgeCellProps {
  status: string | null | undefined;
  label?: string;
  className?: string;
}

/**
 * Standardized status badge using centralized status color semantics.
 */
export function StatusBadgeCell({
  status,
  label,
  className,
}: StatusBadgeCellProps) {
  if (!status) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }

  const displayLabel =
    label ??
    status
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <Badge
      variant="outline"
      className={cn(
        "border font-medium whitespace-nowrap",
        getStatusBadgeClasses(status),
        className,
      )}
    >
      {displayLabel}
    </Badge>
  );
}

export interface NumericCellProps {
  value: number | string | null | undefined;
  align?: "left" | "right";
  className?: string;
}

/**
 * Tabular-numeral cell for counts, amounts, and metrics.
 */
export function NumericCell({
  value,
  align = "right",
  className,
}: NumericCellProps) {
  return (
    <div
      className={cn(
        "text-sm tabular-nums",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
    >
      {value === null || value === undefined || value === "" ? "—" : value}
    </div>
  );
}
