/**
 * Pure domain date formatting helpers (default timezone: Asia/Riyadh).
 * Zero external dependencies so use cases stay decoupled from presentation/lib utilities.
 */

const DEFAULT_TIMEZONE = "Asia/Riyadh";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getZonedParts(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  return {
    year: lookup("year"),
    month: lookup("month"),
    day: lookup("day"),
    hour: lookup("hour") % 24,
    minute: lookup("minute"),
  };
}

/** Format a Date as `YYYY-MM-DD` in the target timezone. */
export function formatDateInputValue(
  value: Date | string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day } = getZonedParts(date, timeZone);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Format a Date as `dd/MM/yyyy` in the target timezone. */
export function formatDate(
  value: Date | string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day } = getZonedParts(date, timeZone);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

/** Format a calendar-only Date (UTC date components) as `dd/MM/yyyy`. */
export function formatCalendarDate(
  value: Date | string | null | undefined,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}

/** Format a Date with time and timezone abbreviation (e.g. `10/12/2026 14:05 GMT+3`). */
export function formatDateTimeWithTz(
  value: Date | string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day, hour, minute } = getZonedParts(date, timeZone);
  const tzName =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(date)
      .find((p) => p.type === "timeZoneName")?.value ?? timeZone;
  return `${pad2(day)}/${pad2(month)}/${year} ${pad2(hour)}:${pad2(minute)} ${tzName}`;
}
