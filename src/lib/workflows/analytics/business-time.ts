/**
 * Riyadh business-time calculation & SLA aging bucket helpers for
 * workflow analytics.
 *
 * Barq operates in Saudi Arabia (Asia/Riyadh, UTC+3, no DST) with
 * Friday & Saturday as the weekend. All pending-age calculations
 * exclude Riyadh weekends so bottlenecks reflect real working time.
 */

import { riyadhDate, riyadhTime } from "@/lib/workflows/timeline";

export const RIYADH_OFFSET_SECONDS = 3 * 60 * 60;
export const DAY_SECONDS = 24 * 60 * 60;
export const CRITICAL_SLA_DAYS = 7;
export const WARNING_SLA_DAYS = 4;
export const CRITICAL_SLA_SECONDS = CRITICAL_SLA_DAYS * DAY_SECONDS;

export type SlaBucket = "1-3" | "4-7" | "7+";

export const SLA_BUCKET_LABELS: Record<SlaBucket, string> = {
  "1-3": "1-3 days",
  "4-7": "4-7 days",
  "7+": "7+ days",
};

export const SLA_BUCKET_ORDER: readonly SlaBucket[] = ["1-3", "4-7", "7+"];

function isRiyadhWeekendDay(localDayStartSeconds: number): boolean {
  const dayOfWeek = new Date(localDayStartSeconds * 1000).getUTCDay();
  // 5 = Friday, 6 = Saturday
  return dayOfWeek === 5 || dayOfWeek === 6;
}

/**
 * Compute elapsed business seconds between two dates/timestamps in
 * Asia/Riyadh time, excluding Friday and Saturday.
 */
export function getBusinessSecondsBetween(
  start: Date | number | null | undefined,
  end: Date | number | null | undefined,
): number {
  if (
    start === null ||
    start === undefined ||
    end === null ||
    end === undefined
  ) {
    return 0;
  }
  const startSeconds =
    start instanceof Date
      ? Math.floor(start.getTime() / 1000)
      : Math.floor(start);
  const endSeconds =
    end instanceof Date ? Math.floor(end.getTime() / 1000) : Math.floor(end);

  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    return 0;
  }
  if (endSeconds <= startSeconds) {
    return 0;
  }

  const startLocal = startSeconds + RIYADH_OFFSET_SECONDS;
  const endLocal = endSeconds + RIYADH_OFFSET_SECONDS;
  const firstDayStart = Math.floor(startLocal / DAY_SECONDS) * DAY_SECONDS;

  let total = 0;
  for (
    let dayStart = firstDayStart;
    dayStart < endLocal;
    dayStart += DAY_SECONDS
  ) {
    if (isRiyadhWeekendDay(dayStart)) {
      continue;
    }
    const dayEnd = dayStart + DAY_SECONDS;
    const rangeStart = Math.max(startLocal, dayStart);
    const rangeEnd = Math.min(endLocal, dayEnd);
    if (rangeEnd > rangeStart) {
      total += rangeEnd - rangeStart;
    }
  }

  return total;
}

/** Convert business seconds into fractional business days. */
export function secondsToBusinessDays(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return seconds / DAY_SECONDS;
}

/** Map business days to SLA aging bucket. */
export function getSlaBucket(businessDays: number): SlaBucket {
  if (businessDays >= CRITICAL_SLA_DAYS) return "7+";
  if (businessDays >= WARNING_SLA_DAYS) return "4-7";
  return "1-3";
}

/** Human-readable business-day duration ("Under 1 day", "3 days", "Over 1 week", "2 weeks"). */
export function formatSmartBusinessDays(
  days: number | null | undefined,
): string {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return "n/a";
  }
  if (days < 1) {
    return "Under 1 day";
  }
  if (days < 7) {
    const rounded = Math.round(days);
    return rounded === 1 ? "1 day" : `${rounded} days`;
  }
  if (days < 14) {
    return "Over 1 week";
  }
  if (days < 28) {
    const weeks = Math.floor(days / 7);
    return `${weeks} weeks`;
  }
  const months = Math.max(1, Math.floor(days / 30));
  if (months >= 12) {
    const years = Math.floor(months / 12);
    return years === 1 ? "1 year" : `${years} years`;
  }
  return months === 1 ? "1 month" : `${months} months`;
}

/** Compact numeric day label for tables and exports ("<1d", "3.2d"). */
export function formatBusinessDaysCompact(
  days: number | null | undefined,
): string {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return "—";
  }
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours}h`;
  }
  return `${Math.round(days * 10) / 10}d`;
}

/** Format a Date in Riyadh timezone for display & exports ("2026-12-09 14:30"). */
export function formatRiyadhDateTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return `${riyadhDate(date)} ${riyadhTime(date)}`;
}
