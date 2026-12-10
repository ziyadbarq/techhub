import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  formatCalendarDate,
  formatCalendarDateInputValue,
  formatDate,
  formatDateFull,
  formatDateISO,
  formatDateInputValue,
  formatDateNumeric,
  formatDateShort,
  formatDateTime,
  formatDateTimeWithTz,
  formatRelativeTime,
  formatTime,
  formatTime24,
  formatTimestampExport,
  getZonedDateParts,
  isValidDate,
  isValidTimeZone,
  parseDateInput,
  toCalendarDateUtc,
  toZonedDayEnd,
  toZonedDayStart,
  zonedDateTimeToUtc,
} from "../date-format";

describe("date-format utilities", () => {
  // 2026-12-08T22:30:00.000Z is 2026-12-09 01:30:00 in Asia/Riyadh (UTC+3)
  // and 2026-12-08 17:30:00 in America/New_York (UTC-5).
  const crossDayInstant = new Date("2026-12-08T22:30:00.000Z");

  describe("timezone validation", () => {
    it("accepts valid IANA timezones and rejects invalid strings", () => {
      expect(isValidTimeZone("Asia/Riyadh")).toBe(true);
      expect(isValidTimeZone("UTC")).toBe(true);
      expect(isValidTimeZone("America/New_York")).toBe(true);
      expect(isValidTimeZone("")).toBe(false);
      expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
    });
  });

  describe("timezone-aware date formatting", () => {
    it("defaults to Asia/Riyadh across date boundaries", () => {
      expect(DEFAULT_TIMEZONE).toBe("Asia/Riyadh");
      expect(formatDate(crossDayInstant)).toBe("Dec 9, 2026");
      expect(formatDateInputValue(crossDayInstant)).toBe("2026-12-09");
      expect(formatDateISO(crossDayInstant, "UTC")).toBe("2026-12-08");
      expect(formatDateISO(crossDayInstant, "America/New_York")).toBe(
        "2026-12-08",
      );
    });

    it("supports all UserDateFormat presets", () => {
      expect(
        formatDate(crossDayInstant, {
          timeZone: "Asia/Riyadh",
          dateFormat: "dd/MM/yyyy",
        }),
      ).toBe("09/12/2026");
      expect(
        formatDate(crossDayInstant, {
          timeZone: "Asia/Riyadh",
          dateFormat: "MM/dd/yyyy",
        }),
      ).toBe("12/09/2026");
      expect(
        formatDate(crossDayInstant, {
          timeZone: "Asia/Riyadh",
          dateFormat: "yyyy-MM-dd",
        }),
      ).toBe("2026-12-09");
      expect(
        formatDate(crossDayInstant, {
          timeZone: "Asia/Riyadh",
          dateFormat: "MMM d, yyyy",
        }),
      ).toBe("Dec 9, 2026");
    });

    it("formats short, full, numeric, time, and datetime variants", () => {
      expect(
        formatDateShort(crossDayInstant, { timeZone: "Asia/Riyadh" }),
      ).toBe("Dec 9");
      expect(formatDateFull(crossDayInstant, { timeZone: "Asia/Riyadh" })).toBe(
        "December 9, 2026",
      );
      expect(
        formatDateNumeric(crossDayInstant, { timeZone: "Asia/Riyadh" }),
      ).toBe("12/09/2026");
      expect(formatTime(crossDayInstant, { timeZone: "Asia/Riyadh" })).toBe(
        "1:30 AM",
      );
      expect(formatTime24(crossDayInstant, { timeZone: "Asia/Riyadh" })).toBe(
        "01:30",
      );
      expect(
        formatDateTime(crossDayInstant, {
          timeZone: "Asia/Riyadh",
          dateFormat: "dd/MM/yyyy",
        }),
      ).toBe("09/12/2026 at 1:30 AM");
      expect(
        formatDateTimeWithTz(crossDayInstant, {
          timeZone: "UTC",
          dateFormat: "yyyy-MM-dd",
        }),
      ).toBe("2026-12-08 at 10:30 PM UTC");
    });

    it("formats export timestamps consistently", () => {
      expect(
        formatTimestampExport(crossDayInstant, { timeZone: "Asia/Riyadh" }),
      ).toBe("2026-12-09 01:30:00");
      expect(
        formatTimestampExport(crossDayInstant, {
          timeZone: "UTC",
          withSeconds: false,
          withTimezone: true,
        }),
      ).toBe("2026-12-08 22:30 UTC");
    });

    it("handles midnight hour 00 correctly (never returns hour 24)", () => {
      // 2026-12-08T21:15:00.000Z === 2026-12-09 00:15:00 Asia/Riyadh
      const riyadhMidnight = new Date("2026-12-08T21:15:00.000Z");
      const parts = getZonedDateParts(riyadhMidnight, "Asia/Riyadh");
      expect(parts.hour).toBe(0);
      expect(parts.minute).toBe(15);
      expect(formatTime(riyadhMidnight, { timeZone: "Asia/Riyadh" })).toBe(
        "12:15 AM",
      );
      expect(formatTime24(riyadhMidnight, { timeZone: "Asia/Riyadh" })).toBe(
        "00:15",
      );
    });
  });

  describe("day boundaries and DST conversion", () => {
    it("parses valid YYYY-MM-DD and rejects invalid calendar dates", () => {
      expect(parseDateInput("2026-12-09")).toEqual({
        year: 2026,
        month: 12,
        day: 9,
      });
      expect(parseDateInput("2026-02-30")).toBeNull();
      expect(parseDateInput("not-a-date")).toBeNull();
    });

    it("computes start and end of day in target timezone", () => {
      // 2026-12-09 in Asia/Riyadh (UTC+3):
      // Start = 2026-12-08T21:00:00.000Z
      // End   = 2026-12-09T20:59:59.999Z
      expect(toZonedDayStart("2026-12-09", "Asia/Riyadh")?.toISOString()).toBe(
        "2026-12-08T21:00:00.000Z",
      );
      expect(toZonedDayEnd("2026-12-09", "Asia/Riyadh")?.toISOString()).toBe(
        "2026-12-09T20:59:59.999Z",
      );
    });

    it("handles @db.Date calendar values in UTC without timezone shift", () => {
      const utcMidnight = toCalendarDateUtc("2026-12-09");
      expect(utcMidnight?.toISOString()).toBe("2026-12-09T00:00:00.000Z");
      expect(toCalendarDateUtc("2026-02-30")).toBeNull();
      expect(toCalendarDateUtc(null)).toBeNull();

      expect(formatCalendarDate(utcMidnight, "dd/MM/yyyy")).toBe("09/12/2026");
      expect(formatCalendarDate(utcMidnight, "MMM d, yyyy")).toBe(
        "Dec 9, 2026",
      );
      expect(formatCalendarDate("2026-12-09T00:00:00.000Z", "yyyy-MM-dd")).toBe(
        "2026-12-09",
      );
      expect(formatCalendarDate(null)).toBe("—");

      expect(formatCalendarDateInputValue(utcMidnight)).toBe("2026-12-09");
      expect(formatCalendarDateInputValue(null)).toBe("");
    });

    it("converges accurately across DST transitions (America/New_York)", () => {
      // Summer EDT (UTC-4): 2026-07-15 09:00 America/New_York -> 13:00Z
      expect(
        zonedDateTimeToUtc(
          2026,
          7,
          15,
          9,
          0,
          0,
          0,
          "America/New_York",
        ).toISOString(),
      ).toBe("2026-07-15T13:00:00.000Z");

      // Winter EST (UTC-5): 2026-01-15 09:00 America/New_York -> 14:00Z
      expect(
        zonedDateTimeToUtc(
          2026,
          1,
          15,
          9,
          0,
          0,
          0,
          "America/New_York",
        ).toISOString(),
      ).toBe("2026-01-15T14:00:00.000Z");
    });
  });

  describe("null, invalid, and relative time handling", () => {
    it("returns safe fallbacks for null/undefined/invalid values", () => {
      expect(formatDate(null)).toBe("—");
      expect(formatDate(undefined)).toBe("—");
      expect(formatDate("invalid-date")).toBe("—");
      expect(formatDateInputValue("invalid-date")).toBe("");
      expect(isValidDate("invalid")).toBe(false);
      expect(isValidDate(crossDayInstant)).toBe(true);
    });

    it("supports compact relative time formatting", () => {
      const twoHoursAgo = Date.now() - 2 * 3_600_000;
      expect(formatRelativeTime(twoHoursAgo, { compact: true })).toBe("2h ago");
    });
  });
});
