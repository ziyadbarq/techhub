/**
 * Canonical Scheduled Job Definitions
 *
 * Domain-level registry of recurring background jobs shared by the worker
 * scheduler and the Admin Worker Control Plane.
 */

import {
  QUEUE_NAMES,
  TASK_JOBS,
  RESERVATION_JOBS,
  MAINTENANCE_JOBS,
  REPORT_JOBS,
  WORKFLOW_JOBS,
} from "./job-names";

export interface ScheduledJobDefinition {
  queueName: string;
  jobName: string;
  pattern: string;
  timezone: string;
  featureFlag?: string;
  getData: () => Record<string, unknown>;
}

export const SCHEDULED_JOB_DEFINITIONS: readonly ScheduledJobDefinition[] = [
  {
    queueName: QUEUE_NAMES.TASKS,
    jobName: TASK_JOBS.CLEANUP_OLD_TASKS,
    pattern: "0 2 * * *",
    timezone: "UTC",
    getData: () => ({
      olderThanDays: 30,
      batchSize: 100,
    }),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: MAINTENANCE_JOBS.WARRANTY_EXPIRATION_CHECK,
    pattern: "0 9 * * *",
    timezone: "UTC",
    featureFlag: "WARRANTIES",
    getData: () => ({}),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: RESERVATION_JOBS.ACTIVATE_READY,
    pattern: "*/15 * * * *",
    timezone: "UTC",
    featureFlag: "ASSET_RESERVATIONS",
    getData: () => ({}),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: RESERVATION_JOBS.COMPLETE_EXPIRED,
    pattern: "0 * * * *",
    timezone: "UTC",
    featureFlag: "ASSET_RESERVATIONS",
    getData: () => ({}),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: RESERVATION_JOBS.SEND_REMINDERS,
    pattern: "*/30 * * * *",
    timezone: "UTC",
    featureFlag: "ASSET_RESERVATIONS",
    getData: () => ({}),
  },
  {
    queueName: QUEUE_NAMES.USER_SYNC,
    jobName: MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
    pattern: "0 * * * *",
    timezone: "UTC",
    getData: () => ({
      includeDisabled: false,
      includeGuests: false,
      deactivateMissing: true,
    }),
  },
  {
    queueName: QUEUE_NAMES.CLOUD_SYNC,
    jobName: MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC,
    pattern: "0 3 * * *",
    timezone: "UTC",
    featureFlag: "INTUNE",
    getData: () => ({
      autoLinkToAssets: true,
      autoLinkToPersons: true,
      trackComplianceHistory: true,
      deactivateMissing: true,
      dryRun: false,
    }),
  },
  {
    queueName: QUEUE_NAMES.CLOUD_SYNC,
    jobName: MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    pattern: "*/30 * * * *",
    timezone: "UTC",
    featureFlag: "OCI_SYNC",
    getData: () => ({
      serviceKeys: ["compute", "lb", "nlb", "dbsystems"],
      dryRun: false,
    }),
  },
  {
    queueName: QUEUE_NAMES.CLOUD_SYNC,
    jobName: MAINTENANCE_JOBS.OCI_RESOURCE_SYNC,
    pattern: "0 4 * * *",
    timezone: "UTC",
    featureFlag: "OCI_SYNC",
    getData: () => ({
      dryRun: false,
    }),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: REPORT_JOBS.CHECK_DUE_SCHEDULES,
    pattern: "*/15 * * * *",
    timezone: "UTC",
    featureFlag: "REPORTS",
    getData: () => ({}),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: MAINTENANCE_JOBS.DETECT_STALE_CIS,
    pattern: "0 5 * * *",
    timezone: "UTC",
    featureFlag: "CMDB",
    getData: () => ({
      thresholdDays: 90,
    }),
  },
  {
    queueName: QUEUE_NAMES.MAINTENANCE,
    jobName: MAINTENANCE_JOBS.HEALTH_CHECK,
    pattern: "*/5 * * * *",
    timezone: "UTC",
    getData: () => ({
      checks: ["database", "redis", "storage"],
      notifyOnFailure: true,
    }),
  },
  {
    queueName: QUEUE_NAMES.WORKFLOW,
    jobName: WORKFLOW_JOBS.SLA_TICK,
    pattern: "*/2 * * * *",
    timezone: "UTC",
    featureFlag: "WORKFLOW_ENGINE",
    getData: () => ({ origin: "cron" }),
  },
  {
    queueName: QUEUE_NAMES.WORKFLOW,
    jobName: WORKFLOW_JOBS.SCHEDULE_TICK,
    pattern: "* * * * *",
    timezone: "UTC",
    featureFlag: "WORKFLOW_ENGINE",
    getData: () => ({ origin: "cron" }),
  },
  {
    queueName: QUEUE_NAMES.WORKFLOW,
    jobName: WORKFLOW_JOBS.ENTRY_AUTOMATION_TICK,
    pattern: "*/5 * * * *",
    timezone: "UTC",
    featureFlag: "WORKFLOW_ENGINE",
    getData: () => ({ origin: "cron" }),
  },
] as const;

export function findScheduledJobDefinition(
  queueName: string,
  jobName: string,
): ScheduledJobDefinition | undefined {
  return SCHEDULED_JOB_DEFINITIONS.find(
    (def) => def.queueName === queueName && def.jobName === jobName,
  );
}

export function parseDisabledScheduledJobs(raw?: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(
        parsed.filter((item): item is string => typeof item === "string"),
      );
    }
  } catch {
    // Ignore malformed JSON and treat as no disabled jobs
  }
  return new Set();
}
