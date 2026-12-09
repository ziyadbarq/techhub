import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import { MAINTENANCE_JOBS, QUEUE_NAMES } from "@/core/domain/jobs/job-names";
import { DI_TOKENS } from "@/di/types";

const mocks = vi.hoisted(() => ({
  configGet: vi.fn().mockResolvedValue("[]"),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.IConfigService) {
        return { get: mocks.configGet };
      }
      return mocks.logger;
    },
  }),
}));
vi.mock("@/lib/features/server", () => ({
  isFeatureEnabled: vi.fn().mockResolvedValue(false),
}));

import { setupScheduledJobs } from "../scheduled-jobs";

describe("user sync schedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.configGet.mockResolvedValue("[]");
  });

  it("schedules guarded user synchronization hourly on its dedicated queue", async () => {
    const scheduleJob = vi.fn().mockResolvedValue(undefined);
    await setupScheduledJobs({ scheduleJob } as unknown as IJobQueueService);
    expect(scheduleJob).toHaveBeenCalledWith(
      QUEUE_NAMES.USER_SYNC,
      MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
      expect.objectContaining({
        includeDisabled: false,
        includeGuests: false,
        deactivateMissing: true,
      }),
      { pattern: "0 * * * *", tz: "UTC" },
    );
  });

  it("skips and removes jobs listed in DISABLED_SCHEDULED_JOBS", async () => {
    mocks.configGet.mockResolvedValue(
      JSON.stringify([MAINTENANCE_JOBS.OCI_CRITICAL_SYNC]),
    );
    const scheduleJob = vi.fn().mockResolvedValue(undefined);
    const getRepeatableJobs = vi.fn().mockResolvedValue([
      {
        key: "oci-critical-sync:::*/30 * * * *",
        name: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
        pattern: "*/30 * * * *",
        tz: "UTC",
        next: 123,
      },
    ]);
    const removeRepeatableJob = vi.fn().mockResolvedValue(undefined);

    await setupScheduledJobs({
      scheduleJob,
      getRepeatableJobs,
      removeRepeatableJob,
    } as unknown as IJobQueueService);

    expect(removeRepeatableJob).toHaveBeenCalledWith(
      QUEUE_NAMES.MAINTENANCE,
      "oci-critical-sync:::*/30 * * * *",
    );
    expect(scheduleJob).not.toHaveBeenCalledWith(
      QUEUE_NAMES.MAINTENANCE,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
      expect.anything(),
      expect.anything(),
    );
  });
});
