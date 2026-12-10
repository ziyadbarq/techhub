/**
 * Job Name Constants
 *
 * Centralized definition of all background job types.
 * Using const enums for type safety and autocomplete.
 */

/**
 * Email queue job names
 */
export const EMAIL_JOBS = {
  SEND_WELCOME_EMAIL: "send-welcome-email",
  SEND_TASK_NOTIFICATION: "send-task-notification",
  SEND_TASK_REMINDER: "send-task-reminder",
} as const;

/**
 * Task queue job names
 */
export const TASK_JOBS = {
  TASK_COMPLETED_NOTIFICATION: "task-completed-notification",
  CLEANUP_OLD_TASKS: "cleanup-old-tasks",
  TASK_REMINDER: "task-reminder",
} as const;

/**
 * Maintenance queue job names
 */
export const MAINTENANCE_JOBS = {
  DATABASE_CLEANUP: "database-cleanup",
  DATA_EXPORT: "data-export",
  HEALTH_CHECK: "health-check",
  WARRANTY_EXPIRATION_CHECK: "warranty-expiration-check",
  USER_SYNC_FROM_GRAPH: "user-sync-from-graph",
  INTUNE_DEVICE_SYNC: "intune-device-sync",
  OCI_RESOURCE_SYNC: "oci-resource-sync",
  OCI_CRITICAL_SYNC: "oci-critical-sync",
  DATABASE_BACKUP: "database-backup",
  DATABASE_RESTORE: "database-restore",
  DETECT_STALE_CIS: "detect-stale-cis",
} as const;

/**
 * Reservation queue job names
 */
export const RESERVATION_JOBS = {
  ACTIVATE_READY: "activate-ready-reservations",
  COMPLETE_EXPIRED: "complete-expired-reservations",
  SEND_REMINDERS: "send-reservation-reminders",
} as const;

/**
 * Report queue job names
 */
export const REPORT_JOBS = {
  CHECK_DUE_SCHEDULES: "check-due-report-schedules",
  GENERATE_AND_SEND: "generate-and-send-report",
} as const;

/**
 * Workflow engine cron tick job names
 *
 * Three cron-driven jobs power the engine's time-based behavior:
 *   - SLA_TICK: scans active steps + fires escalation rules
 *   - SCHEDULE_TICK: advances SCHEDULE steps when their window opens
 *   - ENTRY_AUTOMATION_TICK: runs entry-automation handlers on matching requests
 *
 * All three are gated at scheduling time by the WORKFLOW_ENGINE feature flag.
 */
export const WORKFLOW_JOBS = {
  SLA_TICK: "workflow-sla-tick",
  SCHEDULE_TICK: "workflow-schedule-tick",
  ENTRY_AUTOMATION_TICK: "workflow-entry-automation-tick",
  SEND_EMAIL: "workflow-send-email",
} as const;

/**
 * Queue names
 */
export const QUEUE_NAMES = {
  EMAIL: "email",
  TASKS: "tasks",
  MAINTENANCE: "maintenance",
  BACKUPS: "backups",
  CLOUD_SYNC: "cloud-sync",
  USER_SYNC: "user-sync",
  WORKFLOW: "workflow",
} as const;

/**
 * Type helpers for job names
 */
export type EmailJobName = (typeof EMAIL_JOBS)[keyof typeof EMAIL_JOBS];
export type TaskJobName = (typeof TASK_JOBS)[keyof typeof TASK_JOBS];
export type MaintenanceJobName =
  (typeof MAINTENANCE_JOBS)[keyof typeof MAINTENANCE_JOBS];
export type ReservationJobName =
  (typeof RESERVATION_JOBS)[keyof typeof RESERVATION_JOBS];
export type ReportJobName = (typeof REPORT_JOBS)[keyof typeof REPORT_JOBS];
export type WorkflowJobName =
  (typeof WORKFLOW_JOBS)[keyof typeof WORKFLOW_JOBS];
export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/**
 * Canonical mapping of queues to the job names registered on each queue.
 * Used for validating manual job triggers and routing checks.
 */
export const QUEUE_JOB_MAP: Record<QueueName, readonly string[]> = {
  [QUEUE_NAMES.EMAIL]: [WORKFLOW_JOBS.SEND_EMAIL],
  [QUEUE_NAMES.TASKS]: [
    TASK_JOBS.TASK_COMPLETED_NOTIFICATION,
    TASK_JOBS.CLEANUP_OLD_TASKS,
    TASK_JOBS.TASK_REMINDER,
  ],
  [QUEUE_NAMES.MAINTENANCE]: [
    MAINTENANCE_JOBS.WARRANTY_EXPIRATION_CHECK,
    RESERVATION_JOBS.ACTIVATE_READY,
    RESERVATION_JOBS.COMPLETE_EXPIRED,
    RESERVATION_JOBS.SEND_REMINDERS,
    REPORT_JOBS.CHECK_DUE_SCHEDULES,
    REPORT_JOBS.GENERATE_AND_SEND,
    MAINTENANCE_JOBS.DETECT_STALE_CIS,
    MAINTENANCE_JOBS.DATABASE_CLEANUP,
    MAINTENANCE_JOBS.DATA_EXPORT,
    MAINTENANCE_JOBS.HEALTH_CHECK,
  ],
  [QUEUE_NAMES.BACKUPS]: [
    MAINTENANCE_JOBS.DATABASE_BACKUP,
    MAINTENANCE_JOBS.DATABASE_RESTORE,
  ],
  [QUEUE_NAMES.CLOUD_SYNC]: [
    MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC,
    MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    MAINTENANCE_JOBS.OCI_RESOURCE_SYNC,
  ],
  [QUEUE_NAMES.USER_SYNC]: [MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH],
  [QUEUE_NAMES.WORKFLOW]: [
    WORKFLOW_JOBS.SLA_TICK,
    WORKFLOW_JOBS.SCHEDULE_TICK,
    WORKFLOW_JOBS.ENTRY_AUTOMATION_TICK,
  ],
};

export function isValidQueueName(queueName: string): queueName is QueueName {
  return (Object.values(QUEUE_NAMES) as string[]).includes(queueName);
}

export function isValidJobForQueue(
  queueName: string,
  jobName: string,
): boolean {
  if (!isValidQueueName(queueName)) {
    return false;
  }
  return QUEUE_JOB_MAP[queueName].includes(jobName);
}
