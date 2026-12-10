/**
 * Shared controller helper for toggling scheduled background jobs.
 *
 * Persists disabled job names in DISABLED_SCHEDULED_JOBS and updates BullMQ
 * job schedulers immediately.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { UpdateSettingUseCase } from "@/core/use-cases/settings/update-setting.use-case";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
import {
  findScheduledJobDefinition,
  parseDisabledScheduledJobs,
} from "@/core/domain/jobs/scheduled-job-definitions";

export async function setScheduledJobsEnabled(params: {
  queueName: string;
  jobNames: readonly string[];
  enabled: boolean;
  userId?: string;
  userEmail?: string;
}): Promise<void> {
  const { queueName, jobNames, enabled, userId, userEmail } = params;
  const container = getContainer();
  const jobQueue = container.get<IJobQueueService>(DI_TOKENS.IJobQueueService);
  const configService = container.get<IConfigService>(DI_TOKENS.IConfigService);
  const updateSettingUseCase = container.get<UpdateSettingUseCase>(
    DI_TOKENS.UpdateSettingUseCase,
  );

  const rawDisabled = await configService.get(
    SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
  );
  const disabledJobs = parseDisabledScheduledJobs(rawDisabled);

  for (const jobName of jobNames) {
    if (enabled) {
      disabledJobs.delete(jobName);
    } else {
      disabledJobs.add(jobName);
    }
  }

  await updateSettingUseCase.execute({
    key: SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    value: JSON.stringify(Array.from(disabledJobs).sort()),
    userId: userId ?? "system",
    userEmail: userEmail ?? "system",
  });

  if (!enabled) {
    const repeatables = await jobQueue.getRepeatableJobs(queueName);
    for (const item of repeatables) {
      if (jobNames.includes(item.name) || jobNames.includes(item.key)) {
        await jobQueue.removeRepeatableJob(queueName, item.key);
      }
    }
  } else {
    for (const jobName of jobNames) {
      const def = findScheduledJobDefinition(queueName, jobName);
      if (def) {
        await jobQueue.scheduleJob(def.queueName, def.jobName, def.getData(), {
          pattern: def.pattern,
          tz: def.timezone,
        });
      }
    }
  }
}
