import { describe, expect, it, vi } from "vitest";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import { MAINTENANCE_JOBS, QUEUE_NAMES } from "@/core/domain/jobs/job-names";

vi.mock("@/di/container", () => ({
  getContainer: () => ({ get: () => ({ info: vi.fn() }) }),
}));
vi.mock("@/lib/features/server", () => ({
  isFeatureEnabled: vi.fn().mockResolvedValue(false),
}));

import { setupScheduledJobs } from "../scheduled-jobs";

describe("user sync schedule", () => {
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
});
