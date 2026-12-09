import { describe, expect, it } from "vitest";
import {
  DAY_SECONDS,
  formatBusinessDaysCompact,
  formatSmartBusinessDays,
  getBusinessSecondsBetween,
  getSlaBucket,
  secondsToBusinessDays,
} from "../business-time";

describe("workflow analytics business-time (Asia/Riyadh, Fri/Sat weekend)", () => {
  it("returns 0 when end <= start or inputs are missing", () => {
    const now = new Date("2026-12-06T10:00:00+03:00");
    expect(getBusinessSecondsBetween(now, now)).toBe(0);
    expect(
      getBusinessSecondsBetween(now, new Date("2026-12-05T10:00:00+03:00")),
    ).toBe(0);
    expect(getBusinessSecondsBetween(null, now)).toBe(0);
    expect(getBusinessSecondsBetween(now, undefined)).toBe(0);
  });

  it("counts full working days accurately across Sunday to Wednesday", () => {
    // 2026-12-06 is Sunday in Riyadh; 2026-12-09 is Wednesday
    const start = new Date("2026-12-06T09:00:00+03:00");
    const end = new Date("2026-12-09T09:00:00+03:00");
    const seconds = getBusinessSecondsBetween(start, end);
    expect(seconds).toBe(3 * DAY_SECONDS);
    expect(secondsToBusinessDays(seconds)).toBe(3);
  });

  it("excludes Friday and Saturday in Asia/Riyadh", () => {
    // Thursday 2026-12-10 09:00 +03 -> Sunday 2026-12-13 09:00 +03
    // Elapsed: Thu 09:00->24:00 (15h) + Sun 00:00->09:00 (9h) = 24h = 1 business day
    const thu = new Date("2026-12-10T09:00:00+03:00");
    const sun = new Date("2026-12-13T09:00:00+03:00");
    const seconds = getBusinessSecondsBetween(thu, sun);
    expect(seconds).toBe(DAY_SECONDS);
    expect(secondsToBusinessDays(seconds)).toBe(1);
  });

  it("returns 0 when entire range falls inside Friday-Saturday weekend", () => {
    const fri = new Date("2026-12-11T10:00:00+03:00");
    const sat = new Date("2026-12-12T18:00:00+03:00");
    expect(getBusinessSecondsBetween(fri, sat)).toBe(0);
  });

  it("classifies SLA buckets correctly", () => {
    expect(getSlaBucket(0.5)).toBe("1-3");
    expect(getSlaBucket(3.99)).toBe("1-3");
    expect(getSlaBucket(4)).toBe("4-7");
    expect(getSlaBucket(6.99)).toBe("4-7");
    expect(getSlaBucket(7)).toBe("7+");
    expect(getSlaBucket(15)).toBe("7+");
  });

  it("formats smart business days and compact labels", () => {
    expect(formatSmartBusinessDays(0.3)).toBe("Under 1 day");
    expect(formatSmartBusinessDays(1.2)).toBe("1 day");
    expect(formatSmartBusinessDays(3.6)).toBe("4 days");
    expect(formatSmartBusinessDays(8)).toBe("Over 1 week");
    expect(formatSmartBusinessDays(16)).toBe("2 weeks");
    expect(formatSmartBusinessDays(45)).toBe("1 month");
    expect(formatBusinessDaysCompact(0.5)).toBe("12h");
    expect(formatBusinessDaysCompact(3.46)).toBe("3.5d");
  });
});
