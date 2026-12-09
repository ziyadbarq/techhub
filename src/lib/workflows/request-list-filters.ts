/**
 * The request list's quick filters and search.
 *
 * Seven statuses read as one thing to most people — "still moving" — so
 * the list filters by what a reader asks: is it waiting for me, still
 * open, on hold, returned to the requester, completed or cancelled.
 * Links and saved filters that name a single status keep working: each
 * status maps to the filter it belongs to.
 */

import { DEFAULT_TIMEZONE, getZonedDateParts } from "@/lib/utils/date-format";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const QUICK_FILTERS = [
  "all",
  "waiting",
  "unassigned",
  "open",
  "on_hold",
  "returned",
  "completed",
  "cancelled",
] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];

export const QUICK_FILTER_LABEL: Record<QuickFilter, string> = {
  all: "All",
  waiting: "Waiting for me",
  unassigned: "Unassigned",
  open: "Open",
  on_hold: "On hold",
  returned: "Returned",
  completed: "Completed",
  cancelled: "Cancelled",
};

const OPEN_STATUSES = ["SUBMITTED", "IN_REVIEW", "IN_PROGRESS"] as const;

const FROM_STATUS: Record<string, QuickFilter> = {
  SUBMITTED: "open",
  IN_REVIEW: "open",
  IN_PROGRESS: "open",
  ON_HOLD: "on_hold",
  DRAFT: "returned",
  CLOSED: "completed",
  CANCELLED: "cancelled",
};

/** The filter a `status` URL value means (a filter name or a status). */
export function resolveQuickFilter(
  value: string | undefined | null,
): QuickFilter {
  if (!value) return "all";
  if ((QUICK_FILTERS as readonly string[]).includes(value)) {
    return value as QuickFilter;
  }
  return FROM_STATUS[value] ?? "all";
}

/** The Prisma `where` for a quick filter (`{}` for all). */
export function quickFilterWhere(filter: QuickFilter, userId: string) {
  switch (filter) {
    case "waiting":
      return {
        status: { in: [...OPEN_STATUSES] },
        stepInstances: {
          some: { status: "ACTIVE" as const, snapshots: { some: { userId } } },
        },
      };
    case "unassigned":
      return {
        status: { in: [...OPEN_STATUSES] },
        stepInstances: {
          some: { status: "ACTIVE" as const, snapshots: { none: {} } },
        },
      };
    case "open":
      return { status: { in: [...OPEN_STATUSES] } };
    case "on_hold":
      return { status: "ON_HOLD" as const };
    case "returned":
      return { status: "DRAFT" as const };
    case "completed":
      return { status: "CLOSED" as const };
    case "cancelled":
      return { status: "CANCELLED" as const };
    case "all":
      return {};
  }
}

/** The filter a request with this status counts under (not "waiting"). */
export function quickFilterOfStatus(status: string): QuickFilter {
  return FROM_STATUS[status] ?? "all";
}

/** Search by reference, form name or requester (name or email). */
export function requestSearchWhere(query: string | undefined | null) {
  const q = (query ?? "").trim().slice(0, 100);
  if (!q) return {};
  const contains = { contains: q, mode: "insensitive" as const };
  return {
    OR: [
      { referenceNumber: contains },
      { form: { name: contains } },
      { requester: { name: contains } },
      { requester: { email: contains } },
    ],
  };
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", or the date. */
export function relativeTime(date: Date, now = new Date()): string {
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const d = getZonedDateParts(date, DEFAULT_TIMEZONE);
  const n = getZonedDateParts(now, DEFAULT_TIMEZONE);
  const dayMonth = `${d.day} ${SHORT_MONTHS[d.month - 1]}`;
  return d.year === n.year ? dayMonth : `${dayMonth} ${d.year}`;
}
