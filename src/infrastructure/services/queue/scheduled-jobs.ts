/**
 * Scheduled Jobs Setup
 *
 * Configures recurring background jobs using cron patterns from the domain
 * registry while respecting feature flags and administrator-disabled jobs
 * in DISABLED_SCHEDULED_JOBS.
 */

import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
import { QUEUE_NAMES } from "@/core/domain/jobs/job-names";
import {
  SCHEDULED_JOB_DEFINITIONS,
  parseDisabledScheduledJobs,
} from "@/core/domain/jobs/scheduled-job-definitions";
import { isFeatureEnabled } from "@/lib/features/server";
import type { FeatureFlagKey } from "@/lib/features/feature-flag-keys";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services";

export {
  SCHEDULED_JOB_DEFINITIONS,
  findScheduledJobDefinition,
  parseDisabledScheduledJobs,
  type ScheduledJobDefinition,
} from "@/core/domain/jobs/scheduled-job-definitions";

async function removeMatchingSchedulers(
  jobQueueService: IJobQueueService,
  queueName: string,
  jobName: string,
  logger: ILoggerService,
): Promise<void> {
  try {
    const existing = await jobQueueService.getRepeatableJobs(queueName);
    for (const item of existing) {
      if (item.name === jobName || item.key === jobName) {
        await jobQueueService.removeRepeatableJob(queueName, item.key);
      }
    }
  } catch (err) {
    logger.warn?.("Failed to remove scheduled job from BullMQ", {
      queueName,
      jobName,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Sets up all recurring scheduled jobs:
 * - Removes schedulers for feature-flag-disabled or admin-disabled jobs
 * - Upserts active job schedulers from SCHEDULED_JOB_DEFINITIONS
 * - Prunes orphaned schedulers that are no longer defined on a queue
 */
export async function setupScheduledJobs(
  jobQueueService: IJobQueueService,
): Promise<void> {
  const container = getContainer();
  const logger = container.get<ILoggerService>(DI_TOKENS.ILoggerService);

  let disabledJobs = new Set<string>();
  try {
    const configService = container.get<IConfigService>(
      DI_TOKENS.IConfigService,
    );
    const rawDisabled = await configService.get(
      SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    );
    disabledJobs = parseDisabledScheduledJobs(rawDisabled);
  } catch (error) {
    logger.warn?.(
      "Could not read DISABLED_SCHEDULED_JOBS; proceeding with all",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
  }

  logger.info("Setting up recurring scheduled jobs", {
    totalDefinitions: SCHEDULED_JOB_DEFINITIONS.length,
    disabledCount: disabledJobs.size,
  });

  const featureFlagCache = new Map<string, boolean>();
  const activeJobsByQueue = new Map<string, Set<string>>();

  for (const def of SCHEDULED_JOB_DEFINITIONS) {
    if (def.featureFlag) {
      if (!featureFlagCache.has(def.featureFlag)) {
        featureFlagCache.set(
          def.featureFlag,
          await isFeatureEnabled(def.featureFlag as FeatureFlagKey),
        );
      }
      if (!featureFlagCache.get(def.featureFlag)) {
        await removeMatchingSchedulers(
          jobQueueService,
          def.queueName,
          def.jobName,
          logger,
        );
        logger.info("Skipping scheduled job — feature flag disabled", {
          queueName: def.queueName,
          jobName: def.jobName,
          featureFlag: def.featureFlag,
        });
        continue;
      }
    }

    if (disabledJobs.has(def.jobName)) {
      await removeMatchingSchedulers(
        jobQueueService,
        def.queueName,
        def.jobName,
        logger,
      );

      logger.info("Skipping scheduled job — disabled by administrator", {
        queueName: def.queueName,
        jobName: def.jobName,
      });
      continue;
    }

    await jobQueueService.scheduleJob(
      def.queueName,
      def.jobName,
      def.getData(),
      {
        pattern: def.pattern,
        tz: def.timezone,
      },
    );

    if (!activeJobsByQueue.has(def.queueName)) {
      activeJobsByQueue.set(def.queueName, new Set());
    }
    activeJobsByQueue.get(def.queueName)!.add(def.jobName);

    logger.info("Scheduled recurring job", {
      queueName: def.queueName,
      jobName: def.jobName,
      pattern: def.pattern,
      timezone: def.timezone,
    });
  }

  // Prune any orphaned or legacy-keyed schedulers (e.g. moved/removed jobs or pre-JobScheduler MD5 keys)
  for (const queueName of Object.values(QUEUE_NAMES)) {
    try {
      const existing = await jobQueueService.getRepeatableJobs(queueName);
      const activeKeys = activeJobsByQueue.get(queueName) ?? new Set<string>();
      for (const item of existing) {
        if (!activeKeys.has(item.key)) {
          await jobQueueService.removeRepeatableJob(queueName, item.key);
          logger.info("Pruned orphaned scheduled job", {
            queueName,
            jobName: item.name,
            key: item.key,
          });
        }
      }
    } catch (err) {
      logger.warn?.("Failed to prune orphaned schedulers for queue", {
        queueName,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  logger.info("All scheduled jobs configured successfully");
}

/**
 * Removes all scheduled jobs across all queues.
 */
export async function removeScheduledJobs(
  jobQueueService: IJobQueueService,
): Promise<void> {
  const container = getContainer();
  const logger = container.get<ILoggerService>(DI_TOKENS.ILoggerService);

  logger.info("Removing scheduled jobs");

  for (const queueName of Object.values(QUEUE_NAMES)) {
    const existing = await jobQueueService.getRepeatableJobs(queueName);
    for (const item of existing) {
      await jobQueueService.removeRepeatableJob(queueName, item.key);
    }
  }

  logger.info("Scheduled jobs removed successfully");
}
