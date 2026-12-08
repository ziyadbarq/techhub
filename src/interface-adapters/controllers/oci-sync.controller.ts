"use server";

/**
 * OCI Sync Controller
 *
 * Server actions for OCI Cloud resource synchronization.
 */

import { getContainer, ensureModuleLoaded } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { requireFeature } from "@/lib/features/server";
import { getSession } from "@/lib/auth/session";
import { handleControllerError } from "./error-handler";
import type { ActionResponse } from "./types";
import type { SyncOciResourcesUseCase } from "@/core/use-cases/oci-sync/sync-oci-resources.use-case";
import type { GetOciSyncLogsUseCase } from "@/core/use-cases/oci-sync/get-oci-sync-logs.use-case";
import type { IOciSyncLogRepository } from "@/core/repositories/oci-sync-log.repository.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import type { UpdateSettingUseCase } from "@/core/use-cases/settings/update-setting.use-case";
import { SETTING_KEYS } from "@/core/domain/value-objects/setting-keys";
import { parseOciSyncSourceMode } from "@/core/domain/value-objects/oci-sync-source";
import { MAINTENANCE_JOBS, QUEUE_NAMES } from "@/core/domain/jobs/job-names";
import {
  findScheduledJobDefinition,
  parseDisabledScheduledJobs,
} from "@/core/domain/jobs/scheduled-job-definitions";
import {
  TriggerOciSyncSchema,
  type TriggerOciSyncDTO,
  type OciSyncResultDTO,
  type OciSyncLogDTO,
} from "@/interface-adapters/dtos/generated/oci-sync.dto";
import {
  presentSyncResult,
  presentSyncLogs,
  presentSyncLog,
} from "@/interface-adapters/presenters/oci-sync.presenter";

// ========================================
// Module Loading
// ========================================

// ========================================
// Server Actions
// ========================================

/**
 * Trigger OCI resource sync
 */
export async function triggerOciSyncAction(
  input: TriggerOciSyncDTO,
): Promise<ActionResponse<OciSyncResultDTO>> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.OCI_SYNC_TRIGGER);
    await ensureModuleLoaded("oci-sync");

    const parsed = TriggerOciSyncSchema.parse(input);

    const container = getContainer();
    const syncUseCase = container.get<SyncOciResourcesUseCase>(
      DI_TOKENS.SyncOciResourcesUseCase,
    );

    const { user } = await getSession();
    const result = await syncUseCase.execute({
      serviceKeys: parsed.serviceKeys,
      dryRun: parsed.dryRun,
      triggeredBy: user?.email ?? user?.name ?? "unknown",
    });

    return {
      success: true,
      data: presentSyncResult(result),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "triggerOciSync" },
      "Failed to trigger OCI sync",
    );
  }
}

/**
 * Get OCI sync logs history
 */
export async function getOciSyncLogsAction(
  limit?: number,
): Promise<ActionResponse<OciSyncLogDTO[]>> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.OCI_SYNC_LOGS_VIEW);
    await ensureModuleLoaded("oci-sync");

    const container = getContainer();
    const getLogsUseCase = container.get<GetOciSyncLogsUseCase>(
      DI_TOKENS.GetOciSyncLogsUseCase,
    );

    const logs = await getLogsUseCase.execute(limit);

    return {
      success: true,
      data: presentSyncLogs(logs),
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getOciSyncLogs" },
      "Failed to get OCI sync logs",
    );
  }
}

/**
 * Get latest sync status
 */
export async function getLatestOciSyncStatusAction(): Promise<
  ActionResponse<OciSyncLogDTO | null>
> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.OCI_SYNC_VIEW);
    await ensureModuleLoaded("oci-sync");

    const container = getContainer();
    const getLogsUseCase = container.get<GetOciSyncLogsUseCase>(
      DI_TOKENS.GetOciSyncLogsUseCase,
    );

    const logs = await getLogsUseCase.execute(1);
    const latest = logs[0] ?? null;

    return {
      success: true,
      data: latest ? presentSyncLog(latest) : null,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getLatestOciSyncStatus" },
      "Failed to get latest OCI sync status",
    );
  }
}

export interface OciSyncOperationalStatusDTO {
  isConfigured: boolean;
  configMessage?: string;
  sourceMode: string;
  scheduledSyncEnabled: boolean;
}

const OCI_SCHEDULED_JOB_NAMES = [
  MAINTENANCE_JOBS.OCI_CRITICAL_SYNC,
  MAINTENANCE_JOBS.OCI_RESOURCE_SYNC,
] as const;

/**
 * Check whether OCI sync is configured and whether scheduled OCI sync jobs are enabled.
 */
export async function getOciSyncOperationalStatusAction(): Promise<
  ActionResponse<OciSyncOperationalStatusDTO>
> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.OCI_SYNC_VIEW);

    const container = getContainer();
    const configService = container.get<IConfigService>(
      DI_TOKENS.IConfigService,
    );

    const rawSource = await configService.get(SETTING_KEYS.OCI_SYNC_SOURCE);
    let sourceMode = "webhook";
    let isConfigured = true;
    let configMessage: string | undefined;

    try {
      sourceMode = parseOciSyncSourceMode(rawSource);
      if (sourceMode === "webhook") {
        const token = await configService.get(SETTING_KEYS.OCI_WEBHOOK_TOKEN);
        if (!token || !token.trim()) {
          isConfigured = false;
          configMessage =
            "OCI_WEBHOOK_TOKEN is not configured. Set it in System Settings → Integrations or pause scheduled sync until ready.";
        }
      }
    } catch (err) {
      isConfigured = false;
      configMessage =
        err instanceof Error
          ? err.message
          : "Invalid OCI_SYNC_SOURCE configuration.";
    }

    const rawDisabled = await configService.get(
      SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    );
    const disabledJobs = parseDisabledScheduledJobs(rawDisabled);
    const scheduledSyncEnabled = OCI_SCHEDULED_JOB_NAMES.some(
      (name) => !disabledJobs.has(name),
    );

    return {
      success: true,
      data: {
        isConfigured,
        configMessage,
        sourceMode,
        scheduledSyncEnabled,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getOciSyncOperationalStatus" },
      "Failed to load OCI sync operational status",
    );
  }
}

/**
 * Enable or pause both scheduled OCI sync jobs (critical + full).
 */
export async function toggleOciScheduledSyncAction(
  enabled: boolean,
): Promise<ActionResponse<{ scheduledSyncEnabled: boolean }>> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.SETTINGS_MANAGE);

    const container = getContainer();
    const configService = container.get<IConfigService>(
      DI_TOKENS.IConfigService,
    );
    const updateSettingUseCase = container.get<UpdateSettingUseCase>(
      DI_TOKENS.UpdateSettingUseCase,
    );
    const jobQueue = container.get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );

    const rawDisabled = await configService.get(
      SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
    );
    const disabledJobs = parseDisabledScheduledJobs(rawDisabled);

    for (const jobName of OCI_SCHEDULED_JOB_NAMES) {
      if (enabled) {
        disabledJobs.delete(jobName);
      } else {
        disabledJobs.add(jobName);
      }
    }

    const { user } = await getSession();
    await updateSettingUseCase.execute({
      key: SETTING_KEYS.DISABLED_SCHEDULED_JOBS,
      value: JSON.stringify(Array.from(disabledJobs).sort()),
      userId: user?.id ?? "system",
      userEmail: user?.email ?? "system",
    });

    if (!enabled) {
      const repeatables = await jobQueue.getRepeatableJobs(
        QUEUE_NAMES.MAINTENANCE,
      );
      for (const item of repeatables) {
        if (
          OCI_SCHEDULED_JOB_NAMES.includes(
            item.name as (typeof OCI_SCHEDULED_JOB_NAMES)[number],
          )
        ) {
          await jobQueue.removeRepeatableJob(QUEUE_NAMES.MAINTENANCE, item.key);
        }
      }
    } else {
      for (const jobName of OCI_SCHEDULED_JOB_NAMES) {
        const def = findScheduledJobDefinition(
          QUEUE_NAMES.MAINTENANCE,
          jobName,
        );
        if (def) {
          await jobQueue.scheduleJob(
            def.queueName,
            def.jobName,
            def.getData(),
            {
              pattern: def.pattern,
              tz: def.timezone,
            },
          );
        }
      }
    }

    return { success: true, data: { scheduledSyncEnabled: enabled } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "toggleOciScheduledSync" },
      "Failed to update OCI scheduled sync state",
    );
  }
}

/**
 * Mark all stuck IN_PROGRESS OCI sync logs as FAILED.
 */
export async function markStuckOciRunsFailedAction(): Promise<
  ActionResponse<{ updatedCount: number }>
> {
  try {
    await requireFeature("OCI_SYNC");
    await requirePermission(PERMISSIONS.OCI_SYNC_TRIGGER);
    await ensureModuleLoaded("oci-sync");

    const container = getContainer();
    const syncLogRepository = container.get<IOciSyncLogRepository>(
      DI_TOKENS.IOciSyncLogRepository,
    );

    const updatedCount = await syncLogRepository.markStaleInProgressAsFailed(0);

    return { success: true, data: { updatedCount } };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "markStuckOciRunsFailed" },
      "Failed to clear stuck OCI sync runs",
    );
  }
}
