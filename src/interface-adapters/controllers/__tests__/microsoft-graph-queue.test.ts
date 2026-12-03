import { beforeEach, describe, expect, it, vi } from "vitest";
import { DI_TOKENS } from "@/di/types";
import { MAINTENANCE_JOBS, QUEUE_NAMES } from "@/core/domain/jobs/job-names";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  queue: {
    hasActiveWorkers: vi.fn(),
    isQueuePaused: vi.fn(),
    addJob: vi.fn(),
    getJobStatus: vi.fn(),
  },
  findById: vi.fn(),
}));

vi.mock("@/lib/permissions/server", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn().mockResolvedValue("admin-1"),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/di/container", () => ({
  ensureModuleLoaded: vi.fn(),
  getContainer: () => ({
    get: (token: symbol) =>
      token === DI_TOKENS.IJobQueueService
        ? mocks.queue
        : { findById: mocks.findById },
  }),
}));

import {
  getUserSyncJobStatusAction,
  syncPersonFromGraphAction,
  syncUsersFromGraphAction,
} from "../microsoft-graph.controller";

describe("Microsoft Graph sync actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.queue.hasActiveWorkers.mockResolvedValue(true);
    mocks.queue.isQueuePaused.mockResolvedValue(false);
    mocks.queue.addJob.mockResolvedValue("job-1");
    mocks.findById.mockResolvedValue({
      azureAdId: "entra-1",
      orgUnitId: "unit-1",
    });
  });

  it("queues a single-person refresh on the shared user sync queue", async () => {
    expect(await syncPersonFromGraphAction("person-1")).toEqual({
      success: true,
      data: { jobId: "job-1" },
    });
    expect(mocks.queue.addJob).toHaveBeenCalledWith(
      QUEUE_NAMES.USER_SYNC,
      MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
      expect.objectContaining({
        targetAzureIds: ["entra-1"],
        includeDisabled: true,
        deactivateMissing: false,
        triggeredBy: "admin-1",
      }),
    );
    expect(mocks.requirePermission).toHaveBeenCalledOnce();
  });

  it("queues the previously synchronous full-sync action", async () => {
    const result = await syncUsersFromGraphAction({
      defaultOrgUnitId: "unit-1",
      includeDisabled: false,
      includeGuests: false,
      deactivateMissing: true,
    });
    expect(result).toEqual({ success: true, data: { jobId: "job-1" } });
    expect(mocks.queue.addJob).toHaveBeenCalledWith(
      QUEUE_NAMES.USER_SYNC,
      MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
      expect.objectContaining({ deactivateMissing: true }),
    );
  });

  it("reports an unavailable worker without submitting a job", async () => {
    mocks.queue.hasActiveWorkers.mockResolvedValue(false);
    expect(await syncPersonFromGraphAction("person-1")).toEqual({
      success: false,
      error: expect.stringContaining("worker"),
    });
    expect(mocks.queue.addJob).not.toHaveBeenCalled();
  });

  it("reports why a queued job cannot start", async () => {
    mocks.queue.getJobStatus.mockResolvedValue({
      name: MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
      state: "waiting",
      progress: 0,
    });
    mocks.queue.isQueuePaused.mockResolvedValue(true);
    mocks.queue.hasActiveWorkers.mockResolvedValue(false);
    expect(await getUserSyncJobStatusAction("job-1")).toEqual({
      success: true,
      data: expect.objectContaining({
        state: "waiting",
        queuePaused: true,
        workerAvailable: false,
      }),
    });
  });
});
