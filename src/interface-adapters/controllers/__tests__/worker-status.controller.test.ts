import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAINTENANCE_JOBS,
  QUEUE_NAMES,
  WORKFLOW_JOBS,
} from "@/core/domain/jobs/job-names";
import { DI_TOKENS } from "@/di/types";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn().mockResolvedValue(undefined),
  getSession: vi.fn().mockResolvedValue({
    user: { id: "admin-1", email: "admin@barq.com" },
  }),
  isFeatureEnabled: vi.fn().mockResolvedValue(true),
  configGet: vi.fn().mockResolvedValue("[]"),
  updateSettingExecute: vi.fn().mockResolvedValue(undefined),
  jobQueue: {
    isHealthy: vi.fn().mockResolvedValue(true),
    getQueueMetrics: vi.fn().mockResolvedValue({
      waiting: 0,
      active: 0,
      completed: 1,
      failed: 0,
      delayed: 0,
    }),
    getWorkerCount: vi.fn().mockResolvedValue(1),
    isQueuePaused: vi.fn().mockResolvedValue(false),
    getRecentCompletedJobs: vi.fn().mockResolvedValue([]),
    getRecentFailedJobs: vi.fn().mockResolvedValue([]),
    getRepeatableJobs: vi.fn().mockResolvedValue([]),
    addJob: vi.fn().mockResolvedValue("job-999"),
    scheduleJob: vi.fn().mockResolvedValue(undefined),
    removeRepeatableJob: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@/lib/permissions/server", () => ({
  requirePermission: mocks.requirePermission,
}));

vi.mock("@/lib/auth/session", () => ({
  getSession: mocks.getSession,
}));

vi.mock("@/lib/features/server", () => ({
  isFeatureEnabled: mocks.isFeatureEnabled,
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.IJobQueueService) return mocks.jobQueue;
      if (token === DI_TOKENS.IConfigService) return { get: mocks.configGet };
      if (token === DI_TOKENS.UpdateSettingUseCase) {
        return { execute: mocks.updateSettingExecute };
      }
      return null;
    },
  }),
}));

import {
  getWorkerDashboardAction,
  toggleScheduledJobAction,
  triggerJobAction,
} from "../worker-status.controller";

describe("worker-status.controller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue(undefined);
    mocks.isFeatureEnabled.mockResolvedValue(true);
    mocks.configGet.mockResolvedValue("[]");
    mocks.jobQueue.getRepeatableJobs.mockResolvedValue([]);
    mocks.jobQueue.getRecentCompletedJobs.mockResolvedValue([]);
    mocks.jobQueue.getRecentFailedJobs.mockResolvedValue([]);
    mocks.jobQueue.addJob.mockResolvedValue("job-999");
  });

  it("rejects triggering an unknown job on a valid queue", async () => {
    const res = await triggerJobAction(
      QUEUE_NAMES.MAINTENANCE,
      "arbitrary-unregistered-job",
    );

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toContain("not registered on queue");
    }
    expect(mocks.jobQueue.addJob).not.toHaveBeenCalled();
  });

  it("rejects triggering a job registered on a different queue", async () => {
    const res = await triggerJobAction(
      QUEUE_NAMES.MAINTENANCE,
      MAINTENANCE_JOBS.DATABASE_BACKUP,
    );

    expect(res.success).toBe(false);
    expect(mocks.jobQueue.addJob).not.toHaveBeenCalled();
  });

  it("triggers a valid job on its canonical queue with default payload", async () => {
    const res = await triggerJobAction(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    );

    expect(res).toEqual({ success: true, data: { jobId: "job-999" } });
    expect(mocks.jobQueue.addJob).toHaveBeenCalledWith(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
      expect.objectContaining({
        serviceKeys: ["compute", "lb", "nlb", "dbsystems"],
        dryRun: false,
        triggeredManually: true,
      }),
    );
  });

  it("distinguishes feature-disabled jobs from worker-offline unregistered jobs", async () => {
    mocks.isFeatureEnabled.mockImplementation(
      async (flag: string) => flag !== "WORKFLOW_ENGINE",
    );

    const res = await getWorkerDashboardAction();

    expect(res.success).toBe(true);
    if (!res.success) return;

    const slaJob = res.data.scheduledJobs.find(
      (j) => j.name === WORKFLOW_JOBS.SLA_TICK,
    );
    expect(slaJob).toMatchObject({
      queueName: QUEUE_NAMES.WORKFLOW,
      registered: false,
      featureDisabled: true,
      featureFlag: "WORKFLOW_ENGINE",
    });

    const healthJob = res.data.scheduledJobs.find(
      (j) => j.name === MAINTENANCE_JOBS.HEALTH_CHECK,
    );
    expect(healthJob).toMatchObject({
      queueName: QUEUE_NAMES.MAINTENANCE,
      registered: false,
      featureDisabled: false,
    });
  });

  it("toggles scheduled job state and persists DISABLED_SCHEDULED_JOBS", async () => {
    mocks.jobQueue.getRepeatableJobs.mockResolvedValue([
      {
        key: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
        name: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
        pattern: "*/30 * * * *",
        tz: "UTC",
        next: 123,
      },
    ]);

    const res = await toggleScheduledJobAction(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
      false,
    );

    expect(res).toEqual({
      success: true,
      data: { jobName: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC, enabled: false },
    });
    expect(mocks.updateSettingExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        value: JSON.stringify([MAINTENANCE_JOBS.OCI_CRITICAL_SYNC]),
      }),
    );
    expect(mocks.jobQueue.removeRepeatableJob).toHaveBeenCalledWith(
      QUEUE_NAMES.CLOUD_SYNC,
      MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    );
  });
});
