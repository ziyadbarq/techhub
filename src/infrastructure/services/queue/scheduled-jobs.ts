/**
 * Scheduled Jobs Setup
 *
 * Configures recurring background jobs using cron patterns from the domain
 * registry while respecting administrator-disabled jobs in DISABLED_SCHEDULED_JOBS.
 */

import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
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

/**
 * Sets up all recurring scheduled jobs, skipping any disabled by administrators.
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

  for (const def of SCHEDULED_JOB_DEFINITIONS) {
    if (def.featureFlag) {
      if (!featureFlagCache.has(def.featureFlag)) {
        featureFlagCache.set(
          def.featureFlag,
          await isFeatureEnabled(def.featureFlag as FeatureFlagKey),
        );
      }
      if (!featureFlagCache.get(def.featureFlag)) {
        logger.info("Skipping scheduled job — feature flag disabled", {
          jobName: def.jobName,
          featureFlag: def.featureFlag,
        });
        continue;
      }
    }

    if (disabledJobs.has(def.jobName)) {
      try {
        const existing = await jobQueueService.getRepeatableJobs(def.queueName);
        for (const item of existing) {
          if (item.name === def.jobName) {
            await jobQueueService.removeRepeatableJob(def.queueName, item.key);
          }
        }
      } catch (err) {
        logger.warn?.("Failed to remove disabled repeatable job from BullMQ", {
          jobName: def.jobName,
          error: err instanceof Error ? err.message : String(err),
        });
      }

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

    logger.info("Scheduled recurring job", {
      queueName: def.queueName,
      jobName: def.jobName,
      pattern: def.pattern,
      timezone: def.timezone,
    });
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

  const queueNames = [
    ...new Set(SCHEDULED_JOB_DEFINITIONS.map((d) => d.queueName)),
  ];
  for (const queueName of queueNames) {
    const existing = await jobQueueService.getRepeatableJobs(queueName);
    for (const item of existing) {
      await jobQueueService.removeRepeatableJob(queueName, item.key);
    }
  }

  logger.info("Scheduled jobs removed successfully");
}
