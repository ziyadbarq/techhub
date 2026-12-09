import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportScheduleEntity } from "../report-schedule.entity";

const mockIdGenerator = {
  generateId: () => "sched_test_00000000000001",
};

describe("ReportScheduleEntity.computeNextSendAt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("schedules same-day run when created during midnight hour (00:15 Asia/Riyadh)", () => {
    // 2026-12-08T21:15:00Z === 2026-12-09 00:15 Asia/Riyadh
    // Regression: hour12: false previously returned hour=24, skipping today.
    vi.setSystemTime(new Date("2026-12-08T21:15:00.000Z"));

    const schedule = ReportScheduleEntity.create(
      {
        reportId: "rep_1",
        name: "Morning Report",
        frequency: "DAILY",
        hour: 8,
        minute: 0,
        timezone: "Asia/Riyadh",
        recipients: ["ops@barq.com"],
        createdById: "person_1",
      },
      mockIdGenerator,
    );

    // Expect 2026-12-09 08:00 Asia/Riyadh === 2026-12-09T05:00:00.000Z
    expect(schedule.nextSendAt?.toISOString()).toBe("2026-12-09T05:00:00.000Z");
  });

  it("rolls over to next month/year correctly for MONTHLY schedules", () => {
    // 2026-12-20 10:00 Asia/Riyadh === 2026-12-20T07:00:00Z
    vi.setSystemTime(new Date("2026-12-20T07:00:00.000Z"));

    const schedule = ReportScheduleEntity.create(
      {
        reportId: "rep_1",
        name: "Monthly Summary",
        frequency: "MONTHLY",
        dayOfMonth: 5,
        hour: 9,
        minute: 30,
        timezone: "Asia/Riyadh",
        recipients: ["ops@barq.com"],
        createdById: "person_1",
      },
      mockIdGenerator,
    );

    // Expect 2027-01-05 09:30 Asia/Riyadh === 2027-01-05T06:30:00.000Z
    expect(schedule.nextSendAt?.toISOString()).toBe("2027-01-05T06:30:00.000Z");
  });

  it("computes WEEKLY schedules accurately in UTC", () => {
    // 2026-12-09 is Wednesday (dayOfWeek = 3), 10:00 UTC
    vi.setSystemTime(new Date("2026-12-09T10:00:00.000Z"));

    const schedule = ReportScheduleEntity.create(
      {
        reportId: "rep_1",
        name: "Weekly Report",
        frequency: "WEEKLY",
        dayOfWeek: 3, // Wednesday
        hour: 9, // already passed today
        minute: 0,
        timezone: "UTC",
        recipients: ["ops@barq.com"],
        createdById: "person_1",
      },
      mockIdGenerator,
    );

    // Should wrap to next Wednesday 2026-12-16T09:00:00.000Z
    expect(schedule.nextSendAt?.toISOString()).toBe("2026-12-16T09:00:00.000Z");
  });
});
