import { beforeEach, describe, expect, it, vi } from "vitest";
import { QUEUE_NAMES, REPORT_JOBS } from "@/core/domain/jobs/job-names";
import { DI_TOKENS } from "@/di/types";

const mocks = vi.hoisted(() => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  jobQueueService: { addJob: vi.fn() },
  repository: {
    findDueSchedules: vi.fn(),
    claimDueSchedule: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.ILoggerService) return mocks.logger;
      if (token === DI_TOKENS.IJobQueueService) return mocks.jobQueueService;
      if (token === DI_TOKENS.IReportScheduleRepository) {
        return mocks.repository;
      }
      return null;
    },
  }),
}));

import { handleCheckDueReportSchedules } from "../check-due-report-schedules.handler";

describe("handleCheckDueReportSchedules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("skips schedules that were already claimed concurrently", async () => {
    const dueAt = new Date("2026-12-10T10:00:00.000Z");
    mocks.repository.findDueSchedules.mockResolvedValue([
      { id: "sched-1", reportId: "rep-1", nextSendAt: dueAt },
    ]);
    mocks.repository.claimDueSchedule.mockResolvedValue(false);

    await handleCheckDueReportSchedules({ id: "job-1", data: {} } as never);

    expect(mocks.repository.claimDueSchedule).toHaveBeenCalledWith(
      "sched-1",
      dueAt,
    );
    expect(mocks.jobQueueService.addJob).not.toHaveBeenCalled();
  });

  it("enqueues generation job after atomic claim and restores nextSendAt on failure", async () => {
    const dueAt = new Date("2026-12-10T10:00:00.000Z");
    mocks.repository.findDueSchedules.mockResolvedValue([
      { id: "sched-1", reportId: "rep-1", nextSendAt: dueAt },
      { id: "sched-2", reportId: "rep-2", nextSendAt: dueAt },
    ]);
    mocks.repository.claimDueSchedule.mockResolvedValue(true);
    mocks.jobQueueService.addJob
      .mockResolvedValueOnce("job-ok")
      .mockRejectedValueOnce(new Error("Redis unavailable"));

    await handleCheckDueReportSchedules({ id: "job-2", data: {} } as never);

    expect(mocks.jobQueueService.addJob).toHaveBeenCalledWith(
      QUEUE_NAMES.MAINTENANCE,
      REPORT_JOBS.GENERATE_AND_SEND,
      expect.objectContaining({
        scheduleId: "sched-1",
        claimedNextSendAt: dueAt.toISOString(),
      }),
    );
    expect(mocks.repository.update).toHaveBeenCalledWith("sched-2", {
      nextSendAt: dueAt,
    });
  });
});
