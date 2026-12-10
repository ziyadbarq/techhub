/**
 * Centralized Date & Timezone Formatting Utilities
 *
 * Provides timezone-aware, hydration-safe date and timestamp formatting across
 * both server (SSR, emails, PDFs, exports) and client components.
 *
 * Defaults to `Asia/Riyadh` when no timezone is specified. Client components
 * should prefer the `useDateFormat()` hook from `@/contexts/user-preferences-context`
 * so dates automatically respect each user's timezone and date format preferences.
 */

import { formatDistanceToNow, isValid, parseISO } from "date-fns";

export const DEFAULT_TIMEZONE = "Asia/Riyadh";

export const USER_DATE_FORMATS = [
  "dd/MM/yyyy",
  "MM/dd/yyyy",
  "yyyy-MM-dd",
  "MMM d, yyyy",
] as const;

export type UserDateFormat = (typeof USER_DATE_FORMATS)[number];

export const DEFAULT_DATE_FORMAT: UserDateFormat = "dd/MM/yyyy";

export const SUPPORTED_TIMEZONES = [
  { value: "Asia/Riyadh", label: "Asia/Riyadh (UTC+3)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (UTC+4)" },
  { value: "UTC", label: "UTC (UTC+0)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (EST/EDT)" },
] as const;

export interface DateFormatOptions {
  timeZone?: string;
  dateFormat?: UserDateFormat;
}

export interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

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

const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_WEEKDAYS = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;
const LONG_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/**
 * Validate whether a string is a recognized IANA timezone identifier.
 */
export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve an optional timezone string to a valid IANA timezone, falling back to DEFAULT_TIMEZONE.
 */
export function resolveTimeZone(timeZone?: string | null): string {
  if (timeZone && isValidTimeZone(timeZone)) {
    return timeZone;
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Safely coerce a Date, ISO string, date string, or epoch ms into a valid Date.
 */
export function toValidDate(date: unknown): Date | null {
  if (date === null || date === undefined || date === "") return null;

  if (date instanceof Date) {
    return isValid(date) ? date : null;
  }

  if (typeof date === "number") {
    const parsed = new Date(date);
    return isValid(parsed) ? parsed : null;
  }

  if (typeof date !== "string") return null;

  const trimmed = date.trim();
  if (!trimmed) return null;

  const iso = parseISO(trimmed);
  if (isValid(iso)) return iso;

  const fallback = new Date(trimmed);
  return isValid(fallback) ? fallback : null;
}

/**
 * Extract wall-clock date/time components of an instant in a specific IANA timezone.
 */
export function getZonedDateParts(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): ZonedDateParts {
  const tz = resolveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const rawHour = Number.parseInt(get("hour"), 10);
  return {
    year: Number.parseInt(get("year"), 10),
    month: Number.parseInt(get("month"), 10),
    day: Number.parseInt(get("day"), 10),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number.parseInt(get("minute"), 10),
    second: Number.parseInt(get("second"), 10),
    weekday: WEEKDAY_MAP[get("weekday")] ?? 0,
  };
}

/**
 * Return the offset in milliseconds between UTC and the given timezone at `date`
 * (positive for zones ahead of UTC, e.g. +10_800_000 for Asia/Riyadh).
 */
export function getTimezoneOffsetMs(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): number {
  const z = getZonedDateParts(date, timeZone);
  const utcEquivalent = Date.UTC(
    z.year,
    z.month - 1,
    z.day,
    z.hour,
    z.minute,
    z.second,
    0,
  );
  // Compare at second precision so sub-second ms on `date` does not skew the offset.
  const dateTruncatedMs = Math.floor(date.getTime() / 1000) * 1000;
  return utcEquivalent - dateTruncatedMs;
}

/**
 * Convert a wall-clock date/time in `timeZone` to an exact UTC `Date`.
 * Uses two-pass offset convergence to handle DST transitions accurately.
 */
export function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number = 0,
  minute: number = 0,
  second: number = 0,
  ms: number = 0,
  timeZone: string = DEFAULT_TIMEZONE,
): Date {
  const tz = resolveTimeZone(timeZone);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const firstOffset = getTimezoneOffsetMs(new Date(utcGuess), tz);
  const firstCandidate = utcGuess - firstOffset;
  const secondOffset = getTimezoneOffsetMs(new Date(firstCandidate), tz);
  return new Date(utcGuess - secondOffset);
}

/**
 * Return a short timezone label (e.g., "GMT+3", "UTC", "EDT") for display.
 */
export function getTimezoneAbbreviation(
  timeZone: string = DEFAULT_TIMEZONE,
  date: Date = new Date(),
): string {
  const tz = resolveTimeZone(timeZone);
  if (tz === "UTC") return "UTC";

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    timeZoneName: "short",
  }).formatToParts(date);

  return parts.find((p) => p.type === "timeZoneName")?.value ?? tz;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateParts(
  parts: ZonedDateParts,
  dateFormat: UserDateFormat,
): string {
  switch (dateFormat) {
    case "dd/MM/yyyy":
      return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
    case "MM/dd/yyyy":
      return `${pad2(parts.month)}/${pad2(parts.day)}/${parts.year}`;
    case "yyyy-MM-dd":
      return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
    case "MMM d, yyyy":
    default:
      return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
  }
}

function format12HourTime(parts: ZonedDateParts, withSeconds = false): string {
  const period = parts.hour >= 12 ? "PM" : "AM";
  const hour12 = parts.hour % 12 || 12;
  const base = `${hour12}:${pad2(parts.minute)}`;
  return withSeconds
    ? `${base}:${pad2(parts.second)} ${period}`
    : `${base} ${period}`;
}

/**
 * Standard date format.
 * Defaults to "MMM d, yyyy" in `Asia/Riyadh` when called without options, or
 * formats using `options.dateFormat` and `options.timeZone` when provided.
 */
export function formatDate(
  date: Date | string | number | null | undefined,
  options?: DateFormatOptions,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return formatDateParts(parts, options?.dateFormat ?? "MMM d, yyyy");
}

/**
 * Short date format: "Jan 15"
 * Use for compact displays where year is implied.
 */
export function formatDateShort(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone">,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}`;
}

/**
 * Full date format: "January 15, 2024"
 * Use for formal documents, reports, certificates.
 */
export function formatDateFull(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone">,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return `${LONG_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

/**
 * Weekday + full date format: "Tuesday, 17 November 2026"
 */
export function formatWeekdayDateFull(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone">,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return `${LONG_WEEKDAYS[parts.weekday]}, ${parts.day} ${LONG_MONTHS[parts.month - 1]} ${parts.year}`;
}

/**
 * Short weekday + date format: "Tue, 17 Nov 2026"
 */
export function formatWeekdayDateShort(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone">,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return `${SHORT_WEEKDAYS[parts.weekday]}, ${parts.day} ${SHORT_MONTHS[parts.month - 1]} ${parts.year}`;
}

/**
 * Date and time format: "Jan 15, 2024 at 2:30 PM" (or user's dateFormat + "at h:mm a")
 * Use for timestamps, logs, activity feeds.
 */
export function formatDateTime(
  date: Date | string | number | null | undefined,
  options?: DateFormatOptions,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  const datePart = formatDateParts(parts, options?.dateFormat ?? "MMM d, yyyy");
  return `${datePart} at ${format12HourTime(parts)}`;
}

/**
 * Date and time format with explicit timezone abbreviation:
 * e.g. "Jan 15, 2024 at 2:30 PM GMT+3"
 * Use for tooltips, audit details, emails, and exports.
 */
export function formatDateTimeWithTz(
  date: Date | string | number | null | undefined,
  options?: DateFormatOptions,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const tz = resolveTimeZone(options?.timeZone);
  const formatted = formatDateTime(dateObj, { ...options, timeZone: tz });
  const abbr = getTimezoneAbbreviation(tz, dateObj);
  return `${formatted} ${abbr}`;
}

/**
 * Time only format: "2:30 PM"
 * Use when date context is already established.
 */
export function formatTime(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone"> & { withSeconds?: boolean },
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return format12HourTime(parts, options?.withSeconds);
}

/**
 * 24-hour time format: "15:45" (or "15:45:18" with seconds)
 */
export function formatTime24(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone"> & { withSeconds?: boolean },
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  const parts = getZonedDateParts(dateObj, options?.timeZone);
  return options?.withSeconds
    ? `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`
    : `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

/**
 * Relative time: "2 hours ago", "in 3 days"
 * When `compact` is true, returns "2h ago", "in 3d", "45s ago".
 */
export function formatRelativeTime(
  date: Date | string | number | null | undefined,
  options?: { compact?: boolean },
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";

  if (options?.compact) {
    const diff = dateObj.getTime() - Date.now();
    const absDiff = Math.abs(diff);
    const isPast = diff < 0;

    if (absDiff < 60_000) {
      const secs = Math.round(absDiff / 1000);
      return isPast ? `${secs}s ago` : `in ${secs}s`;
    }
    if (absDiff < 3_600_000) {
      const mins = Math.round(absDiff / 60_000);
      return isPast ? `${mins}m ago` : `in ${mins}m`;
    }
    if (absDiff < 86_400_000) {
      const hours = Math.round(absDiff / 3_600_000);
      return isPast ? `${hours}h ago` : `in ${hours}h`;
    }
    const days = Math.round(absDiff / 86_400_000);
    return isPast ? `${days}d ago` : `in ${days}d`;
  }

  return formatDistanceToNow(dateObj, { addSuffix: true });
}

/**
 * ISO calendar date for forms/inputs/filenames: "2024-01-15"
 * Computed in the given timezone (default `Asia/Riyadh`), avoiding the UTC
 * day-shift bug of `date.toISOString().split("T")[0]`.
 */
export function formatDateISO(
  date: unknown,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "";

  const parts = getZonedDateParts(dateObj, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/**
 * Alias for `formatDateISO` — explicit name for `<input type="date">` values.
 */
export const formatDateInputValue = formatDateISO;

/**
 * Machine-friendly export timestamp: "2024-01-15 14:30:00" in target timezone.
 */
export function formatTimestampExport(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone"> & {
    withSeconds?: boolean;
    withTimezone?: boolean;
  },
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "";

  const tz = resolveTimeZone(options?.timeZone);
  const parts = getZonedDateParts(dateObj, tz);
  const datePart = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  const timePart =
    options?.withSeconds === false
      ? `${pad2(parts.hour)}:${pad2(parts.minute)}`
      : `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`;

  if (options?.withTimezone) {
    return `${datePart} ${timePart} ${getTimezoneAbbreviation(tz, dateObj)}`;
  }
  return `${datePart} ${timePart}`;
}

/**
 * Numeric date: "01/15/2024"
 * Use sparingly - prefer formatDate for readability.
 */
export function formatDateNumeric(
  date: Date | string | number | null | undefined,
  options?: Pick<DateFormatOptions, "timeZone">,
): string {
  return formatDate(date, {
    timeZone: options?.timeZone,
    dateFormat: "MM/dd/yyyy",
  });
}

/**
 * Parse a `YYYY-MM-DD` calendar date string into `{ year, month, day }`.
 */
export function parseDateInput(
  ymd: string | null | undefined,
): { year: number; month: number; day: number } | null {
  if (!ymd) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Convert a `YYYY-MM-DD` calendar date string to UTC midnight (`00:00:00.000Z`).
 * Use when writing to PostgreSQL `@db.Date` columns so `pg.Pool` (`timezone=UTC`)
 * stores the exact calendar day without shifting.
 */
export function toCalendarDateUtc(ymd: string | null | undefined): Date | null {
  const parsed = parseDateInput(ymd);
  if (!parsed) return null;
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
}

/**
 * Format a `@db.Date` calendar-date value (UTC midnight instant) in `timeZone: "UTC"`
 * using the user's `dateFormat`, so negative-UTC users never see a `-1 day` shift.
 */
export function formatCalendarDate(
  date: unknown,
  dateFormat: UserDateFormat = DEFAULT_DATE_FORMAT,
): string {
  const dateObj = toValidDate(date);
  if (!dateObj) return "—";
  return formatDate(dateObj, { timeZone: "UTC", dateFormat });
}

/**
 * Format a `@db.Date` calendar-date value as `YYYY-MM-DD` in UTC for form inputs
 * and `DatePicker`.
 */
export function formatCalendarDateInputValue(date: unknown): string {
  return formatDateISO(date, "UTC");
}

/**
 * Convert a `YYYY-MM-DD` input string to the start of that calendar day
 * (`00:00:00.000`) in `timeZone` as a UTC `Date`.
 */
export function toZonedDayStart(
  ymd: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): Date | null {
  const parsed = parseDateInput(ymd);
  if (!parsed) return null;
  return zonedDateTimeToUtc(
    parsed.year,
    parsed.month,
    parsed.day,
    0,
    0,
    0,
    0,
    timeZone,
  );
}

/**
 * Convert a `YYYY-MM-DD` input string to the end of that calendar day
 * (`23:59:59.999`) in `timeZone` as a UTC `Date`.
 */
export function toZonedDayEnd(
  ymd: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): Date | null {
  const parsed = parseDateInput(ymd);
  if (!parsed) return null;
  return zonedDateTimeToUtc(
    parsed.year,
    parsed.month,
    parsed.day,
    23,
    59,
    59,
    999,
    timeZone,
  );
}

/**
 * Parse a date string safely.
 * Returns null if invalid.
 */
export function parseDate(dateString: string | null | undefined): Date | null {
  return toValidDate(dateString);
}

/**
 * Check if a date is valid.
 */
export function isValidDate(
  date: Date | string | number | null | undefined,
): boolean {
  return toValidDate(date) !== null;
}
