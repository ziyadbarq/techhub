import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import {
  MAINTENANCE_JOBS,
  QUEUE_NAMES,
  WORKFLOW_JOBS,
} from "@/core/domain/jobs/job-names";
import { DI_TOKENS } from "@/di/types";

const mocks = vi.hoisted(() => ({
  configGet: vi.fn().mockResolvedValue("[]"),
  isFeatureEnabled: vi.fn().mockResolvedValue(true),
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
  isFeatureEnabled: mocks.isFeatureEnabled,
}));

import { setupScheduledJobs } from "../scheduled-jobs";

describe("scheduled jobs setup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.configGet.mockResolvedValue("[]");
    mocks.isFeatureEnabled.mockResolvedValue(true);
  });

  it("schedules guarded user synchronization hourly on its dedicated queue", async () => {
    const scheduleJob = vi.fn().mockResolvedValue(undefined);
    const getRepeatableJobs = vi.fn().mockResolvedValue([]);
    const removeRepeatableJob = vi.fn().mockResolvedValue(undefined);

    await setupScheduledJobs({
      scheduleJob,
      getRepeatableJobs,
      removeRepeatableJob,
    } as unknown as IJobQueueService);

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
    const getRepeatableJobs = vi.fn().mockImplementation(async (q: string) => {
      if (q === QUEUE_NAMES.CLOUD_SYNC) {
        return [
          {
            key: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
            name: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
            pattern: "*/30 * * * *",
            tz: "UTC",
            next: 123,
          },
        ];
      }
      return [];
    });
    const removeRepeatableJob = vi.fn().mockResolvedValue(undefined);

    await setupScheduledJobs({
      scheduleJob,
      getRepeatableJobs,
      removeRepeatableJob,
    } as unknown as IJobQueueService);

    expect(removeRepeatableJob).toHaveBeenCalledWith(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    );
    expect(scheduleJob).not.toHaveBeenCalledWith(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
      expect.anything(),
      expect.anything(),
    );
  });

  it("removes schedulers when their feature flag is disabled", async () => {
    mocks.isFeatureEnabled.mockImplementation(
      async (flag: string) => flag !== "WORKFLOW_ENGINE",
    );
    const scheduleJob = vi.fn().mockResolvedValue(undefined);
    const getRepeatableJobs = vi.fn().mockImplementation(async (q: string) => {
      if (q === QUEUE_NAMES.WORKFLOW) {
        return [
          {
            key: WORKFLOW_JOBS.SLA_TICK,
            name: WORKFLOW_JOBS.SLA_TICK,
            pattern: "*/2 * * * *",
            tz: "UTC",
            next: 123,
          },
        ];
      }
      return [];
    });
    const removeRepeatableJob = vi.fn().mockResolvedValue(undefined);

    await setupScheduledJobs({
      scheduleJob,
      getRepeatableJobs,
      removeRepeatableJob,
    } as unknown as IJobQueueService);

    expect(removeRepeatableJob).toHaveBeenCalledWith(
      QUEUE_NAMES.WORKFLOW,
      WORKFLOW_JOBS.SLA_TICK,
    );
    expect(scheduleJob).not.toHaveBeenCalledWith(
      QUEUE_NAMES.WORKFLOW,
      WORKFLOW_JOBS.SLA_TICK,
      expect.anything(),
      expect.anything(),
    );
  });

  it("prunes orphaned schedulers no longer defined on a queue", async () => {
    const scheduleJob = vi.fn().mockResolvedValue(undefined);
    const getRepeatableJobs = vi.fn().mockImplementation(async (q: string) => {
      if (q === QUEUE_NAMES.MAINTENANCE) {
        return [
          {
            key: "legacy-moved-job",
            name: MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC,
            pattern: "0 3 * * *",
            tz: "UTC",
            next: 123,
          },
        ];
      }
      return [];
    });
    const removeRepeatableJob = vi.fn().mockResolvedValue(undefined);

    await setupScheduledJobs({
      scheduleJob,
      getRepeatableJobs,
      removeRepeatableJob,
    } as unknown as IJobQueueService);

    expect(removeRepeatableJob).toHaveBeenCalledWith(
      QUEUE_NAMES.MAINTENANCE,
      "legacy-moved-job",
    );
  });
});
