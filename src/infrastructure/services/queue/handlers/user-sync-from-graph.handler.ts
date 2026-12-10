/**
 * Microsoft Graph User Sync Handler
 *
 * Processes user sync jobs to synchronize users from Microsoft Entra ID (Azure AD).
 * Uses azureAdId as the immutable source of truth for user identity.
 */

import type { Job } from "bullmq";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { SyncUsersFromGraphUseCase } from "@/core/use-cases/foundation/person";
import type { ILoggerService } from "@/core/services";
import type { UserSyncFromGraphJobData } from "@/core/domain/jobs/job-data.types";
import type { GraphSyncProgress } from "@/lib/schemas/graph-sync-progress.types";
import type { SyncResult } from "@/lib/schemas/graph-user.schema";
import type { IOrganizationUnitRepository } from "@/core/repositories/organization-unit.repository.interface";

/**
 * Phase weights for calculating overall job progress (0-100)
 */
const PHASE_WEIGHTS = {
  initializing: { start: 0, end: 5 },
  "fetching-users": { start: 5, end: 15 },
  "syncing-users": { start: 15, end: 70 },
  "deactivating-removed": { start: 70, end: 80 },
  "linking-managers": { start: 80, end: 98 },
  complete: { start: 100, end: 100 },
} as const;

/**
 * Handles Microsoft Graph user sync job.
 *
 * Responsibilities:
 * - Fetch users from Microsoft Graph API
 * - Create/update Person records based on azureAdId
 * - Link manager relationships using azureAdId
 * - Optionally deactivate users no longer in Graph
 * - Log sync summary with statistics
 *
 * @param job - BullMQ job instance
 */
export async function handleUserSyncFromGraph(
  job: Job<UserSyncFromGraphJobData>,
): Promise<SyncResult> {
  // Get services from DI container
  const container = getContainer();
  const syncUsersUseCase = container.get<SyncUsersFromGraphUseCase>(
    DI_TOKENS.SyncUsersFromGraphUseCase,
  );
  const logger = container.get<ILoggerService>(DI_TOKENS.ILoggerService);

  logger.info("Starting Microsoft Graph user sync", {
    jobId: job.id,
    triggeredBy: job.data.triggeredBy,
    includeDisabled: job.data.includeDisabled,
    includeGuests: job.data.includeGuests,
    deactivateMissing: job.data.deactivateMissing,
  });

  await job.updateProgress(5);

  try {
    const orgUnits = container.get<IOrganizationUnitRepository>(
      DI_TOKENS.IOrganizationUnitRepository,
    );
    const defaultOrgUnitId =
      job.data.defaultOrgUnitId ?? (await orgUnits.findByCode("BARQ"))?.id;
    // Progress callback that updates BullMQ job progress
    let progressUpdates = Promise.resolve();
    const onProgress = (progress: GraphSyncProgress): void => {
      const phaseWeight = PHASE_WEIGHTS[progress.phase];
      const phaseRange = phaseWeight.end - phaseWeight.start;

      // Calculate progress within phase
      const phaseProgress =
        progress.totalItems > 0
          ? progress.currentIndex / progress.totalItems
          : progress.currentIndex > 0
            ? 1
            : 0;

      // Calculate overall progress
      const overallProgress = Math.round(
        phaseWeight.start + phaseRange * phaseProgress,
      );

      progressUpdates = progressUpdates
        .then(() => job.updateProgress(overallProgress))
        .catch((error: unknown) => {
          logger.warn("Could not update user sync job progress", {
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error),
          });
        });
    };

    // Execute user sync with progress callback
    const result = await syncUsersUseCase.execute({
      includeDisabled: job.data.includeDisabled ?? false,
      includeGuests: job.data.includeGuests ?? false,
      defaultOrgUnitId,
      deactivateMissing: job.data.deactivateMissing ?? true,
      targetAzureIds: job.data.targetAzureIds,
      dryRun: job.data.dryRun,
      onProgress,
    });

    await progressUpdates;
    await job.updateProgress(98);

    // Log summary
    const summary = {
      created: result.created,
      updated: result.updated,
      deactivated: result.deactivated,
      errors: result.errors.length,
    };

    logger.info("Microsoft Graph user sync completed", {
      jobId: job.id,
      summary,
    });

    // Log per-user errors as warnings without failing/retrying the entire BullMQ job.
    // Partial record errors are deterministic data issues; retrying the whole Graph sync
    // 3x every hour only duplicates API load and clutters the failed-jobs queue.
    if (result.errors.length > 0) {
      logger.warn("User sync completed with partial per-user errors", {
        jobId: job.id,
        errorCount: result.errors.length,
        errors: result.errors.slice(0, 20).map((e) => ({
          azureAdId: e.azureAdId,
          email: e.email,
          error: e.error,
        })),
      });
    }

    await job.updateProgress(100);

    logger.info("Microsoft Graph user sync job completed", {
      jobId: job.id,
      created: result.created,
      updated: result.updated,
      deactivated: result.deactivated,
      errorCount: result.errors.length,
    });
    return {
      ...result,
      errors: result.errors.slice(0, 100),
    };
  } catch (error) {
    logger.error(
      "Microsoft Graph user sync failed",
      error instanceof Error ? error : new Error(String(error)),
      {
        jobId: job.id,
      },
    );
    throw error; // Let BullMQ handle retries
  }
}
