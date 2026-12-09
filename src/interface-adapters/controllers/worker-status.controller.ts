"use server";

/**
 * Worker Status Controller
 *
 * Server actions for monitoring and controlling background job queues and workers.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { getSession } from "@/lib/auth/session";
import { handleControllerError } from "./error-handler";
import type { ActionResponse } from "./types";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { UpdateSettingUseCase } from "@/core/use-cases/settings/update-setting.use-case";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
import {
  QUEUE_NAMES,
  TASK_JOBS,
  MAINTENANCE_JOBS,
  RESERVATION_JOBS,
} from "@/core/domain/jobs/job-names";
import {
  SCHEDULED_JOB_DEFINITIONS,
  findScheduledJobDefinition,
  parseDisabledScheduledJobs,
} from "@/core/domain/jobs/scheduled-job-definitions";

// ========================================
// Types
// ========================================

export type QueueStatusDto = {
  name: string;
  metrics: {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
  };
  hasWorkers: boolean;
  workerCount: number;
  isPaused: boolean;
};

export type ScheduledJobDto = {
  queueName: string;
  key: string;
  name: string;
  pattern: string | null;
  timezone: string | null;
  nextRun: number;
  enabled: boolean;
  registered: boolean;
  lastRunStatus?: "completed" | "warning" | "failed" | null;
  lastRunAt?: number | null;
  lastRunSummary?: string | null;
};

export type FailedJobDto = {
  queueName: string;
  id: string;
  name: string;
  failedReason?: string;
  stacktrace?: string[];
  data?: unknown;
  attemptsMade: number;
  timestamp: number;
  finishedOn?: number;
};

export type PartialErrorItemDto = {
  identifier: string;
  label: string;
  error: string;
};

export type CompletedWarningJobDto = {
  queueName: string;
  id: string;
  name: string;
  finishedAt: number;
  stats: {
    created?: number;
    updated?: number;
    deactivated?: number;
    excluded?: number;
  };
  errorCount: number;
  errors: PartialErrorItemDto[];
};

export type QueueBacklogJobDto = {
  queueName: string;
  id: string;
  name: string;
  state: string;
  delay?: number;
  timestamp: number;
  data?: unknown;
};

export type WorkerDashboardDto = {
  healthy: boolean;
  queues: QueueStatusDto[];
  scheduledJobs: ScheduledJobDto[];
  recentFailedJobs: FailedJobDto[];
  recentCompletedWarnings: CompletedWarningJobDto[];
};

// ========================================
// Helpers
// ========================================

function getDefaultJobData(jobName: string): Record<string, unknown> {
  const def = SCHEDULED_JOB_DEFINITIONS.find((d) => d.jobName === jobName);
  if (def) {
    return def.getData();
  }

  switch (jobName) {
    case TASK_JOBS.CLEANUP_OLD_TASKS:
      return { olderThanDays: 30, batchSize: 100 };
    case MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC:
      return {
        autoLinkToAssets: true,
        autoLinkToPersons: true,
        trackComplianceHistory: true,
        deactivateMissing: true,
        dryRun: false,
      };
    case MAINTENANCE_JOBS.OCI_CRITICAL_SYNC:
      return {
        serviceKeys: ["compute", "lb", "nlb", "dbsystems"],
        dryRun: false,
      };
    case MAINTENANCE_JOBS.OCI_RESOURCE_SYNC:
      return { dryRun: false };
    case MAINTENANCE_JOBS.DETECT_STALE_CIS:
      return { thresholdDays: 90 };
    case RESERVATION_JOBS.ACTIVATE_READY:
    case RESERVATION_JOBS.COMPLETE_EXPIRED:
    case RESERVATION_JOBS.SEND_REMINDERS:
    default:
      return {};
  }
}

function summarizeCompletedReturnValue(returnValue: unknown): {
  status: "completed" | "warning";
  summary: string | null;
} {
  if (returnValue && typeof returnValue === "object") {
    const obj = returnValue as Record<string, unknown>;
    if (Array.isArray(obj.errors) && obj.errors.length > 0) {
      return {
        status: "warning",
        summary: `Completed with ${obj.errors.length} warning${obj.errors.length === 1 ? "" : "s"}`,
      };
    }
  }
  return { status: "completed", summary: null };
}

function extractCompletedWarning(
  queueName: string,
  job: {
    id: string;
    name: string;
    finishedOn?: number;
    timestamp: number;
    returnValue?: unknown;
  },
): CompletedWarningJobDto | null {
  if (!job.returnValue || typeof job.returnValue !== "object") return null;
  const obj = job.returnValue as Record<string, unknown>;
  if (!Array.isArray(obj.errors) || obj.errors.length === 0) return null;

  const errors: PartialErrorItemDto[] = obj.errors.slice(0, 100).map((item) => {
    if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const identifier = String(
        rec.azureAdId ?? rec.resourceId ?? rec.stepInstanceId ?? rec.id ?? "-",
      );
      const label = String(
        rec.email ?? rec.resourceName ?? rec.ruleKey ?? rec.serviceKey ?? "-",
      );
      const error = String(rec.error ?? rec.message ?? JSON.stringify(rec));
      return { identifier, label, error };
    }
    return { identifier: "-", label: "-", error: String(item) };
  });

  return {
    queueName,
    id: job.id,
    name: job.name,
    finishedAt: job.finishedOn ?? job.timestamp,
    stats: {
      created: typeof obj.created === "number" ? obj.created : undefined,
      updated: typeof obj.updated === "number" ? obj.updated : undefined,
      deactivated:
        typeof obj.deactivated === "number" ? obj.deactivated : undefined,
      excluded: typeof obj.excluded === "number" ? obj.excluded : undefined,
    },
    errorCount: obj.errors.length,
    errors,
  };
}

// ========================================
// Server Actions
// ========================================

export async function getWorkerDashboardAction(): Promise<
  ActionResponse<WorkerDashboardDto>
> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    const configService = container.get<IConfigService>(
      DI_TOKENS.IConfigService,
    );

    const queueNames = Object.values(QUEUE_NAMES);
    const rawDisabled = await configService.get(
      SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    );
    const disabledJobs = parseDisabledScheduledJobs(rawDisabled);

    // Health check
    const healthy = await jobQueue.isHealthy();

    // Per-queue status
    const queues: QueueStatusDto[] = await Promise.all(
      queueNames.map(async (name) => {
        const [metrics, workerCount, isPaused] = await Promise.all([
          jobQueue.getQueueMetrics(name),
          jobQueue.getWorkerCount(name),
          jobQueue.isQueuePaused(name),
        ]);
        return {
          name,
          metrics,
          hasWorkers: workerCount > 0,
          workerCount,
          isPaused,
        };
      }),
    );

    // Recent completed & failed jobs for last-run correlation + failure view
    const [completedByQueue, failedByQueue, repeatableByQueue] =
      await Promise.all([
        Promise.all(
          queueNames.map(async (name) => ({
            queueName: name,
            jobs: await jobQueue.getRecentCompletedJobs(name, 25),
          })),
        ),
        Promise.all(
          queueNames.map(async (name) => ({
            queueName: name,
            jobs: await jobQueue.getRecentFailedJobs(name, 25),
          })),
        ),
        Promise.all(
          queueNames.map(async (name) => ({
            queueName: name,
            jobs: await jobQueue.getRepeatableJobs(name),
          })),
        ),
      ]);

    // Build last-run lookup by jobName
    const lastRunByJob = new Map<
      string,
      {
        status: "completed" | "warning" | "failed";
        at: number;
        summary: string | null;
      }
    >();

    for (const { jobs } of completedByQueue) {
      for (const job of jobs) {
        const at = job.finishedOn ?? job.timestamp;
        const prev = lastRunByJob.get(job.name);
        if (!prev || at > prev.at) {
          const { status, summary } = summarizeCompletedReturnValue(
            job.returnValue,
          );
          lastRunByJob.set(job.name, { status, at, summary });
        }
      }
    }

    for (const { jobs } of failedByQueue) {
      for (const job of jobs) {
        const at = job.finishedOn ?? job.timestamp;
        const prev = lastRunByJob.get(job.name);
        if (!prev || at > prev.at) {
          lastRunByJob.set(job.name, {
            status: "failed",
            at,
            summary: job.failedReason ?? "Job failed",
          });
        }
      }
    }

    // Active repeatable jobs in BullMQ
    const activeRepeatableMap = new Map<string, ScheduledJobDto>();
    for (const { queueName, jobs } of repeatableByQueue) {
      for (const job of jobs) {
        const lastRun = lastRunByJob.get(job.name);
        activeRepeatableMap.set(`${queueName}:${job.name}`, {
          queueName,
          key: job.key,
          name: job.name,
          pattern: job.pattern,
          timezone: job.tz,
          nextRun: job.next,
          enabled: !disabledJobs.has(job.name),
          registered: true,
          lastRunStatus: lastRun?.status ?? null,
          lastRunAt: lastRun?.at ?? null,
          lastRunSummary: lastRun?.summary ?? null,
        });
      }
    }

    // Include disabled or unregistered jobs from SCHEDULED_JOB_DEFINITIONS so admins can inspect or manage them even while workers are offline
    for (const def of SCHEDULED_JOB_DEFINITIONS) {
      const mapKey = `${def.queueName}:${def.jobName}`;
      if (!activeRepeatableMap.has(mapKey)) {
        const isDisabled = disabledJobs.has(def.jobName);
        const lastRun = lastRunByJob.get(def.jobName);
        activeRepeatableMap.set(mapKey, {
          queueName: def.queueName,
          key: `${isDisabled ? "disabled" : "unregistered"}:${def.jobName}`,
          name: def.jobName,
          pattern: def.pattern,
          timezone: def.timezone,
          nextRun: 0,
          enabled: !isDisabled,
          registered: false,
          lastRunStatus: lastRun?.status ?? null,
          lastRunAt: lastRun?.at ?? null,
          lastRunSummary: lastRun?.summary ?? null,
        });
      }
    }

    const scheduledJobs = Array.from(activeRepeatableMap.values());

    // Flatten recent failures
    const recentFailedJobs: FailedJobDto[] = failedByQueue
      .flatMap(({ queueName, jobs }) =>
        jobs.map((job) => ({
          queueName,
          id: job.id,
          name: job.name,
          failedReason: job.failedReason,
          stacktrace: job.stacktrace,
          data: job.data,
          attemptsMade: job.attemptsMade,
          timestamp: job.timestamp,
          finishedOn: job.finishedOn,
        })),
      )
      .sort(
        (a, b) => (b.finishedOn ?? b.timestamp) - (a.finishedOn ?? a.timestamp),
      )
      .slice(0, 50);

    // Extract recent completed jobs that returned partial per-record warnings
    const recentCompletedWarnings: CompletedWarningJobDto[] = completedByQueue
      .flatMap(({ queueName, jobs }) =>
        jobs
          .map((job) => extractCompletedWarning(queueName, job))
          .filter((item): item is CompletedWarningJobDto => item !== null),
      )
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, 10);

    return {
      success: true,
      data: {
        healthy,
        queues,
        scheduledJobs,
        recentFailedJobs,
        recentCompletedWarnings,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.getDashboard" },
      "Failed to fetch worker dashboard",
    );
  }
}

export async function triggerJobAction(
  queueName: string,
  jobName: string,
): Promise<ActionResponse<{ jobId: string }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );

    const jobData = {
      ...getDefaultJobData(jobName),
      triggeredManually: true,
      triggeredAt: new Date().toISOString(),
      createdAt: Date.now(),
    };

    const jobId = await jobQueue.addJob(queueName, jobName, jobData);

    return { success: true, data: { jobId } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.triggerJob" },
      "Failed to trigger job",
    );
  }
}

export async function toggleQueuePauseAction(
  queueName: string,
  pause: boolean,
): Promise<ActionResponse<{ paused: boolean }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );

    if (pause) {
      await jobQueue.pauseQueue(queueName);
    } else {
      await jobQueue.resumeQueue(queueName);
    }

    return { success: true, data: { paused: pause } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.toggleQueuePause" },
      "Failed to toggle queue pause",
    );
  }
}

export async function toggleScheduledJobAction(
  queueName: string,
  jobName: string,
  enabled: boolean,
): Promise<ActionResponse<{ jobName: string; enabled: boolean }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    const configService = container.get<IConfigService>(
      DI_TOKENS.IConfigService,
    );
    const updateSettingUseCase = container.get<UpdateSettingUseCase>(
      DI_TOKENS.UpdateSettingUseCase,
    );

    const rawDisabled = await configService.get(
      SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    );
    const disabledJobs = parseDisabledScheduledJobs(rawDisabled);

    if (enabled) {
      disabledJobs.delete(jobName);
    } else {
      disabledJobs.add(jobName);
    }

    const { user } = await getSession();
    await updateSettingUseCase.execute({
      key: SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
      value: JSON.stringify(Array.from(disabledJobs).sort()),
      userId: user?.id ?? "system",
      userEmail: user?.email ?? "system",
    });

    if (!enabled) {
      const repeatables = await jobQueue.getRepeatableJobs(queueName);
      for (const item of repeatables) {
        if (item.name === jobName) {
          await jobQueue.removeRepeatableJob(queueName, item.key);
        }
      }
    } else {
      const def = findScheduledJobDefinition(queueName, jobName);
      if (def) {
        await jobQueue.scheduleJob(def.queueName, def.jobName, def.getData(), {
          pattern: def.pattern,
          tz: def.timezone,
        });
      }
    }

    return { success: true, data: { jobName, enabled } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.toggleScheduledJob" },
      "Failed to update scheduled job state",
    );
  }
}

export async function retryFailedJobAction(
  queueName: string,
  jobId: string,
): Promise<ActionResponse<{ jobId: string }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    await jobQueue.retryJob(queueName, jobId);

    return { success: true, data: { jobId } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.retryFailedJob" },
      "Failed to retry job",
    );
  }
}

export async function removeJobAction(
  queueName: string,
  jobId: string,
): Promise<ActionResponse<{ jobId: string }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    await jobQueue.removeJob(queueName, jobId);

    return { success: true, data: { jobId } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.removeJob" },
      "Failed to remove job",
    );
  }
}

export async function clearFailedJobsAction(
  queueName?: string,
): Promise<ActionResponse<{ removedCount: number }>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (queueName && !validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );

    const targetQueues = queueName ? [queueName] : validQueues;
    const counts = await Promise.all(
      targetQueues.map((q) => jobQueue.clearFailedJobs(q)),
    );
    const removedCount = counts.reduce((sum, count) => sum + count, 0);

    return { success: true, data: { removedCount } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.clearFailedJobs" },
      "Failed to clear failed jobs",
    );
  }
}

export async function getQueueBacklogAction(
  queueName: string,
): Promise<ActionResponse<QueueBacklogJobDto[]>> {
  try {
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const validQueues = Object.values(QUEUE_NAMES) as string[];
    if (!validQueues.includes(queueName)) {
      return { success: false, error: `Invalid queue name: ${queueName}` };
    }

    const container = getContainer();
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );

    const jobs = await jobQueue.getJobsByStates(
      queueName,
      ["active", "waiting", "delayed"],
      50,
    );

    const backlog: QueueBacklogJobDto[] = jobs
      .map((job) => ({
        queueName,
        id: job.id,
        name: job.name,
        state: job.state ?? "delayed",
        delay: job.delay,
        timestamp: job.timestamp,
        data: job.data,
      }))
      .sort((a, b) => b.timestamp - a.timestamp);

    return { success: true, data: backlog };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "worker-status.getQueueBacklog" },
      "Failed to inspect queue backlog",
    );
  }
}
