#!/usr/bin/env node
/**
 * Background Job Worker
 *
 * Standalone Node.js process for processing background jobs.
 * Starts workers for all configured queues and registers job handlers.
 *
 * Usage:
 * - Development: npm run worker:dev (loads .env.local via dotenv-cli)
 * - Production: npm run worker:start (loads .env.local via dotenv-cli)
 *
 * Note: Environment variables are loaded via dotenv-cli in package.json scripts
 */

import "reflect-metadata";
import { initContainer, getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { logger } from "@/lib/logger";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { PrismaClient } from "@/generated/prisma/server";
import { setupScheduledJobs } from "./scheduled-jobs";
import { BaseWorker } from "./base-worker";
import {
  QUEUE_NAMES,
  TASK_JOBS,
  MAINTENANCE_JOBS,
  RESERVATION_JOBS,
  REPORT_JOBS,
  WORKFLOW_JOBS,
} from "@/core/domain/jobs/job-names";
import {
  handleTaskCompletedNotification,
  handleCleanupOldTasks,
  handleSendTaskReminder,
  handleWarrantyExpirationCheck,
  handleActivateReadyReservations,
  handleCompleteExpiredReservations,
  handleSendReservationReminders,
  handleUserSyncFromGraph,
  handleIntuneDeviceSync,
  handleOciResourceSync,
  handleDetectStaleCIs,
  handleDatabaseCleanup,
  handleDataExport,
  handleHealthCheck,
} from "./handlers";
import {
  handleDatabaseBackup,
  handleDatabaseRestore,
} from "./handlers/database-backup.handler";
import { handleCheckDueReportSchedules } from "./handlers/check-due-report-schedules.handler";
import { handleGenerateAndSendReport } from "./handlers/generate-and-send-report.handler";
import { handleWorkflowSLATick } from "./handlers/workflow-sla-tick.handler";
import { handleWorkflowScheduleTick } from "./handlers/workflow-schedule-tick.handler";
import { handleWorkflowEntryAutomationTick } from "./handlers/workflow-entry-automation-tick.handler";
import { handleWorkflowSendEmail } from "./handlers/workflow-send-email.handler";

/**
 * Worker runtime state
 */
const workers: BaseWorker[] = [];
const log = logger.scope("Worker");
let isShuttingDown = false;
let jobQueueServiceRef: IJobQueueService | null = null;

/**
 * Initialize DI container and heavy modules needed by background jobs
 */
async function initializeDependencies(): Promise<void> {
  log.info(
    "initializeDependencies",
    "Initializing dependency injection container...",
  );
  await initContainer();
  log.info("initializeDependencies", "Container initialized");

  const { loadHeavyModule } = await import("@/di/container");

  await loadHeavyModule("intune");
  log.info("initializeDependencies", "Intune module loaded");
  await loadHeavyModule("microsoft-graph");
  log.info("initializeDependencies", "Microsoft Graph module loaded");
  await loadHeavyModule("oci-sync");
  log.info("initializeDependencies", "OCI Sync module loaded");
}

/**
 * Create and configure task queue worker
 */
function createTaskWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.TASKS,
    concurrency: 5,
    settings: {
      lockDuration: 30_000,
      stalledInterval: 5_000,
    },
  });

  worker.registerHandler(
    TASK_JOBS.TASK_COMPLETED_NOTIFICATION,
    handleTaskCompletedNotification,
  );
  worker.registerHandler(TASK_JOBS.CLEANUP_OLD_TASKS, handleCleanupOldTasks);
  worker.registerHandler(TASK_JOBS.TASK_REMINDER, handleSendTaskReminder);

  return worker;
}

/**
 * Create and configure email queue worker
 */
function createEmailWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.EMAIL,
    concurrency: 10,
    settings: {
      lockDuration: 30_000,
    },
  });

  worker.registerHandler(WORKFLOW_JOBS.SEND_EMAIL, handleWorkflowSendEmail);

  return worker;
}

/**
 * Create and configure maintenance queue worker (fast/periodic operational jobs)
 */
function createMaintenanceWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.MAINTENANCE,
    concurrency: 3,
    settings: {
      lockDuration: 60_000,
    },
  });

  worker.registerHandler(
    MAINTENANCE_JOBS.WARRANTY_EXPIRATION_CHECK,
    handleWarrantyExpirationCheck,
  );
  worker.registerHandler(
    RESERVATION_JOBS.ACTIVATE_READY,
    handleActivateReadyReservations,
  );
  worker.registerHandler(
    RESERVATION_JOBS.COMPLETE_EXPIRED,
    handleCompleteExpiredReservations,
  );
  worker.registerHandler(
    RESERVATION_JOBS.SEND_REMINDERS,
    handleSendReservationReminders,
  );
  worker.registerHandler(
    REPORT_JOBS.CHECK_DUE_SCHEDULES,
    handleCheckDueReportSchedules,
  );
  worker.registerHandler(
    REPORT_JOBS.GENERATE_AND_SEND,
    handleGenerateAndSendReport,
  );
  worker.registerHandler(
    MAINTENANCE_JOBS.DETECT_STALE_CIS,
    handleDetectStaleCIs,
  );
  worker.registerHandler(
    MAINTENANCE_JOBS.DATABASE_CLEANUP,
    handleDatabaseCleanup,
  );
  worker.registerHandler(MAINTENANCE_JOBS.DATA_EXPORT, handleDataExport);
  worker.registerHandler(MAINTENANCE_JOBS.HEALTH_CHECK, handleHealthCheck);

  return worker;
}

/**
 * Create and configure backups queue worker (exclusive long-running pg_dump/restore)
 */
function createBackupsWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.BACKUPS,
    concurrency: 1,
    settings: {
      lockDuration: 300_000,
    },
  });

  worker.registerHandler(
    MAINTENANCE_JOBS.DATABASE_BACKUP,
    handleDatabaseBackup,
  );
  worker.registerHandler(
    MAINTENANCE_JOBS.DATABASE_RESTORE,
    handleDatabaseRestore,
  );

  return worker;
}

/**
 * Create and configure cloud-sync queue worker (long-running Intune & OCI syncs)
 */
function createCloudSyncWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.CLOUD_SYNC,
    concurrency: 1,
    settings: {
      lockDuration: 300_000,
    },
  });

  worker.registerHandler(
    MAINTENANCE_JOBS.INTUNE_DEVICE_SYNC,
    handleIntuneDeviceSync,
  );
  worker.registerHandler(
    MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
    handleOciResourceSync,
  );
  worker.registerHandler(
    MAINTENANCE_JOBS.OCI_RESOURCE_SYNC,
    handleOciResourceSync,
  );

  return worker;
}

/**
 * Create and configure workflow queue worker
 *
 * Handles the three workflow engine cron ticks: SLA escalation, schedule
 * advancement, and entry automation.
 */
function createWorkflowWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.WORKFLOW,
    concurrency: 1,
    settings: {
      lockDuration: 60_000,
    },
  });

  worker.registerHandler(WORKFLOW_JOBS.SLA_TICK, handleWorkflowSLATick);
  worker.registerHandler(
    WORKFLOW_JOBS.SCHEDULE_TICK,
    handleWorkflowScheduleTick,
  );
  worker.registerHandler(
    WORKFLOW_JOBS.ENTRY_AUTOMATION_TICK,
    handleWorkflowEntryAutomationTick,
  );

  return worker;
}

/**
 * Create and configure user-sync queue worker (Microsoft Entra ID directory sync)
 */
function createUserSyncWorker(): BaseWorker {
  const worker = new BaseWorker({
    queueName: QUEUE_NAMES.USER_SYNC,
    concurrency: 1,
    settings: {
      lockDuration: 300_000,
    },
  });

  worker.registerHandler(
    MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
    handleUserSyncFromGraph,
  );

  return worker;
}

/**
 * Start all workers
 */
async function startWorkers(): Promise<void> {
  log.info("startWorkers", "Starting workers...");

  workers.push(
    createTaskWorker(),
    createEmailWorker(),
    createMaintenanceWorker(),
    createBackupsWorker(),
    createCloudSyncWorker(),
    createWorkflowWorker(),
    createUserSyncWorker(),
  );

  await Promise.all(workers.map((worker) => worker.start()));

  log.info("startWorkers", "All workers started successfully", {
    workerCount: workers.length,
  });
}

/**
 * Graceful shutdown handler:
 * 1. Drain and stop all BullMQ workers
 * 2. Close BullMQ Queue connections
 * 3. Disconnect Prisma
 */
async function shutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  log.info("shutdown", `Received ${signal}, starting graceful shutdown...`, {
    exitCode,
  });

  const forceExitTimer = setTimeout(() => {
    log.error("shutdown", "Graceful shutdown timed out; forcing exit");
    process.exit(1);
  }, 25_000);
  forceExitTimer.unref();

  try {
    // 1. Stop workers first so in-flight jobs finish while Queue/DB stay open
    await Promise.allSettled(workers.map((worker) => worker.stop()));

    // 2. Close queue service Redis connections
    if (jobQueueServiceRef) {
      await jobQueueServiceRef.close().catch((err) => {
        log.warn("shutdown", "Error closing job queue service", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    // 3. Disconnect Prisma client
    try {
      const prisma = getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
      await prisma.$disconnect();
    } catch {
      // Container or Prisma may not be initialized yet
    }

    log.info("shutdown", "All workers stopped. Exiting.");
  } finally {
    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  }
}

/**
 * Main entry point
 */
async function main(): Promise<void> {
  try {
    log.info("main", "Background Job Worker Starting");
    log.info("main", "=".repeat(50));

    await initializeDependencies();

    const container = getContainer();
    const jobQueueService = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    jobQueueServiceRef = jobQueueService;

    // Enforce global concurrency = 1 across replicas for exclusive/serial queues
    await Promise.all([
      jobQueueService.setGlobalConcurrency(QUEUE_NAMES.USER_SYNC, 1),
      jobQueueService.setGlobalConcurrency(QUEUE_NAMES.BACKUPS, 1),
      jobQueueService.setGlobalConcurrency(QUEUE_NAMES.CLOUD_SYNC, 1),
      jobQueueService.setGlobalConcurrency(QUEUE_NAMES.WORKFLOW, 1),
    ]);

    await startWorkers();

    await setupScheduledJobs(jobQueueService);
    const isHealthy = await jobQueueService.isHealthy();
    const activeQueues = jobQueueService.getActiveQueues();
    log.info("main", "Scheduled jobs initialized", {
      queueServiceHealthy: isHealthy,
      activeQueues,
    });

    process.on("SIGTERM", () => void shutdown("SIGTERM", 0));
    process.on("SIGINT", () => void shutdown("SIGINT", 0));

    process.on("uncaughtException", (error: Error) => {
      log.error(
        "uncaughtException",
        "Fatal: Uncaught exception in worker process",
        error,
        {
          pid: process.pid,
          uptime: process.uptime(),
        },
      );
      void shutdown("uncaughtException", 1);
    });

    process.on("unhandledRejection", (reason: unknown) => {
      const error =
        reason instanceof Error ? reason : new Error(String(reason));
      log.error(
        "unhandledRejection",
        "Fatal: Unhandled promise rejection in worker process",
        error,
        {
          pid: process.pid,
          uptime: process.uptime(),
        },
      );
      void shutdown("unhandledRejection", 1);
    });

    log.info("main", "Ready to process jobs");
    log.info("main", "Press Ctrl+C to stop");
  } catch (error) {
    log.error("main", "Fatal error during startup", error);
    process.exit(1);
  }
}

main();
