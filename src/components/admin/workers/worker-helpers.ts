import {
  DEFAULT_TIMEZONE,
  formatDateTimeWithTz,
  formatRelativeTime as formatRelativeTimeCore,
  formatTime24,
  getTimezoneAbbreviation,
} from "@/lib/utils/date-format";
import {
  MAINTENANCE_JOBS,
  REPORT_JOBS,
  RESERVATION_JOBS,
  TASK_JOBS,
  WORKFLOW_JOBS,
} from "@/core/domain/jobs/job-names";
import type { QueueStatusDto } from "@/interface-adapters/controllers/worker-status.controller";

export const AUTO_REFRESH_INTERVAL = 30_000;

export const QUEUE_COPY: Record<
  string,
  { label: string; description: string; accent: string }
> = {
  email: {
    label: "Email",
    description:
      "Workflow notification emails and outbound transactional delivery.",
    accent:
      "from-sky-500/15 via-background to-transparent dark:from-sky-500/10",
  },
  tasks: {
    label: "Tasks",
    description: "Reminders, cleanup, and task-oriented automation.",
    accent:
      "from-indigo-500/15 via-background to-transparent dark:from-indigo-500/10",
  },
  maintenance: {
    label: "Maintenance",
    description:
      "Periodic housekeeping, reservations, reports, and health checks.",
    accent:
      "from-emerald-500/15 via-background to-transparent dark:from-emerald-500/10",
  },
  backups: {
    label: "Backups",
    description: "Exclusive PostgreSQL database dump and restore operations.",
    accent:
      "from-rose-500/15 via-background to-transparent dark:from-rose-500/10",
  },
  "cloud-sync": {
    label: "Cloud Sync",
    description: "Microsoft Intune device sync and OCI infrastructure sync.",
    accent:
      "from-cyan-500/15 via-background to-transparent dark:from-cyan-500/10",
  },
  "user-sync": {
    label: "User Sync",
    description:
      "Microsoft Entra ID (Graph) employee directory synchronization.",
    accent:
      "from-violet-500/15 via-background to-transparent dark:from-violet-500/10",
  },
  workflow: {
    label: "Workflow",
    description:
      "SLA escalations, scheduled steps, and entry automation cron ticks.",
    accent:
      "from-amber-500/15 via-background to-transparent dark:from-amber-500/10",
  },
};

export const JOB_COPY: Record<string, string> = {
  [TASK_JOBS.CLEANUP_OLD_TASKS]:
    "Daily retention cleanup for completed task history.",
  [MAINTENANCE_JOBS.WARRANTY_EXPIRATION_CHECK]:
    "Daily scan for warranties expiring within 90 days.",
  [MAINTENANCE_JOBS.DETECT_STALE_CIS]:
    "Flags configuration items that have not been refreshed on time.",
  [MAINTENANCE_JOBS.OCI_RESOURCE_SYNC]:
    "Full OCI resource inventory synchronization.",
  [MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC]:
    "Imports Intune device state and reconciles asset links.",
  [MAINTENANCE_JOBS.OCI_CRITICAL_SYNC]:
    "High-frequency sync for critical OCI resources.",
  [MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH]:
    "Synchronizes people and reporting lines from Microsoft Entra ID.",
  [MAINTENANCE_JOBS.HEALTH_CHECK]:
    "Periodic liveness verification for PostgreSQL, Redis, and storage.",
  [REPORT_JOBS.CHECK_DUE_SCHEDULES]:
    "Dispatches scheduled reports whose next delivery window is due.",
  [RESERVATION_JOBS.SEND_REMINDERS]:
    "Sends reservation reminders before upcoming starts.",
  [RESERVATION_JOBS.COMPLETE_EXPIRED]:
    "Closes reservations whose active window has ended.",
  [RESERVATION_JOBS.ACTIVATE_READY]:
    "Promotes confirmed reservations into active use.",
  [WORKFLOW_JOBS.SLA_TICK]:
    "Evaluates active workflow steps and triggers SLA escalations.",
  [WORKFLOW_JOBS.SCHEDULE_TICK]:
    "Advances workflow steps waiting on scheduled time windows.",
  [WORKFLOW_JOBS.ENTRY_AUTOMATION_TICK]:
    "Runs periodic workflow entry automation rules.",
};

export function formatRelativeTime(timestamp: number): string {
  return formatRelativeTimeCore(timestamp, { compact: true });
}

export function formatAbsoluteTime(
  timestamp: number,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  return formatDateTimeWithTz(new Date(timestamp), { timeZone });
}

export function describeCronPattern(
  pattern: string | null,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  if (!pattern) return "Custom schedule";

  const intervalPatterns: Record<string, string> = {
    "* * * * *": "Runs every minute",
    "*/2 * * * *": "Runs every 2 minutes",
    "*/5 * * * *": "Runs every 5 minutes",
    "*/15 * * * *": "Runs every 15 minutes",
    "*/30 * * * *": "Runs every 30 minutes",
    "0 * * * *": "Runs every hour",
  };
  if (intervalPatterns[pattern]) {
    return intervalPatterns[pattern];
  }

  // Match daily UTC cron: "<minute> <hour> * * *"
  const dailyMatch = /^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/.exec(
    pattern.trim(),
  );
  if (dailyMatch) {
    const minute = Number.parseInt(dailyMatch[1], 10);
    const hour = Number.parseInt(dailyMatch[2], 10);
    const utcTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} UTC`;
    if (timeZone === "UTC") {
      return `Daily at ${utcTime}`;
    }
    const sampleUtc = new Date(Date.UTC(2026, 0, 15, hour, minute, 0));
    const localTime = formatTime24(sampleUtc, { timeZone });
    const tzAbbr = getTimezoneAbbreviation(timeZone, sampleUtc);
    return `Daily at ${utcTime} (${localTime} ${tzAbbr})`;
  }

  return "Recurring automation schedule";
}

export function getQueueMeta(queueName: string) {
  return (
    QUEUE_COPY[queueName] ?? {
      label: queueName,
      description: "Background processing queue.",
      accent:
        "from-muted-foreground/10 via-background to-transparent dark:from-muted-foreground/5",
    }
  );
}

export function getQueueState(queue: QueueStatusDto) {
  if (queue.isPaused) {
    return {
      label: "Paused",
      detail: "Queue is intentionally stopped from processing new jobs.",
      badgeClassName:
        "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400 dark:hover:bg-amber-950/60",
      ringClassName: "bg-amber-500",
      cardClassName: "border-amber-200/70 dark:border-amber-800/50",
    };
  }

  if (queue.hasWorkers) {
    return {
      label: "Active",
      detail: "Workers are attached and ready to process incoming work.",
      badgeClassName:
        "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 dark:hover:bg-emerald-950/60",
      ringClassName: "bg-emerald-500",
      cardClassName: "border-emerald-200/70 dark:border-emerald-800/50",
    };
  }

  return {
    label: "No workers",
    detail: "Queue exists, but no worker is currently attached to it.",
    badgeClassName:
      "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400 dark:hover:bg-rose-950/60",
    ringClassName: "bg-rose-500",
    cardClassName: "border-rose-200/70 dark:border-rose-800/50",
  };
}

export type OperationalStatus = {
  state: "offline" | "degraded" | "healthy";
  label: string;
  detail: string;
  badgeClassName: string;
};

export function getOperationalStatus({
  redisHealthy,
  activeQueueCount,
  totalQueues,
  pausedQueueCount,
  failedCount,
}: {
  redisHealthy: boolean;
  activeQueueCount: number;
  totalQueues: number;
  pausedQueueCount: number;
  failedCount: number;
}): OperationalStatus {
  if (!redisHealthy) {
    return {
      state: "offline",
      label: "Broker unreachable",
      detail: "Redis queue broker is not responding to health checks.",
      badgeClassName: "border-rose-400/40 bg-rose-500/20 text-rose-100",
    };
  }

  if (totalQueues > 0 && activeQueueCount === 0) {
    return {
      state: "offline",
      label: "Workers offline",
      detail:
        pausedQueueCount === totalQueues
          ? "All queues are paused."
          : `No active workers attached across ${totalQueues} queue${totalQueues === 1 ? "" : "s"}.`,
      badgeClassName: "border-rose-400/40 bg-rose-500/20 text-rose-100",
    };
  }

  if (
    activeQueueCount < totalQueues ||
    pausedQueueCount > 0 ||
    failedCount > 0
  ) {
    const reasons: string[] = [];
    const workerless = totalQueues - activeQueueCount - pausedQueueCount;
    if (workerless > 0) {
      reasons.push(
        `${workerless} queue${workerless === 1 ? "" : "s"} without workers`,
      );
    }
    if (pausedQueueCount > 0) {
      reasons.push(`${pausedQueueCount} paused`);
    }
    if (failedCount > 0) {
      reasons.push(`${failedCount} failed job${failedCount === 1 ? "" : "s"}`);
    }
    return {
      state: "degraded",
      label: "Degraded",
      detail: reasons.join(" · ") || "One or more queues require attention.",
      badgeClassName: "border-amber-400/40 bg-amber-500/20 text-amber-100",
    };
  }

  return {
    state: "healthy",
    label: "Healthy",
    detail: "Redis and all worker lanes are operating normally.",
    badgeClassName: "border-emerald-400/40 bg-emerald-500/20 text-emerald-100",
  };
}

export function summarizeError(message?: string): string {
  if (!message) return "Unknown error";
  return message.length > 140 ? `${message.slice(0, 140)}...` : message;
}

export function sumQueueMetric(
  queues: QueueStatusDto[],
  key: keyof QueueStatusDto["metrics"],
): number {
  return queues.reduce((sum, queue) => sum + queue.metrics[key], 0);
}
