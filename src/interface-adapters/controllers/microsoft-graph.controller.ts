/**
 * Microsoft Graph Controller
 * Server actions for Microsoft Graph operations (user sync)
 */

"use server";

import { revalidatePath } from "next/cache";
import { getContainer, ensureModuleLoaded } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { ActionResponse } from "./types";
import { handleControllerError } from "./error-handler";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

import type { CreateOrganizationUnitUseCase } from "@/core/use-cases/foundation/organization-unit";
import { IMicrosoftGraphService } from "@/core/services/microsoft-graph.service.interface";
import type { IConfigService } from "@/core/services/config.service.interface";
import type { IOrganizationUnitRepository } from "@/core/repositories/organization-unit.repository.interface";
import type { IRoleRepository } from "@/core/repositories/role-repository.interface";
import type { IPersonRepository } from "@/core/repositories/person.repository.interface";
import { OrganizationUnitType } from "@/core/domain/value-objects/foundation-enums";
import { z } from "zod";
import type { IJobQueueService } from "@/core/services/job-queue.service.interface";
import { MAINTENANCE_JOBS, QUEUE_NAMES } from "@/core/domain/jobs/job-names";
import type { UserSyncFromGraphJobData } from "@/core/domain/jobs/job-data.types";

/**
 * Schema for sync options
 */
const SyncOptionsSchema = z.object({
  includeDisabled: z.boolean().optional().default(false),
  includeGuests: z.boolean().optional().default(false),
  defaultOrgUnitId: z.string().min(1, "Organization unit is required"),
  deactivateMissing: z.boolean().optional().default(true),
});

export type SyncOptionsDTO = z.infer<typeof SyncOptionsSchema>;

/**
 * Sync result presenter type
 */
export interface EnqueuedSyncResultDTO {
  jobId: string;
}

/**
 * Test Microsoft Graph connection
 *
 * Verifies that the Microsoft Graph credentials are configured correctly
 * and the application can authenticate.
 */
export async function testGraphConnectionAction(): Promise<
  ActionResponse<{ connected: boolean; message: string }>
> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);

    // Ensure Microsoft Graph module is loaded (HEAVY tier, lazy loaded)
    await ensureModuleLoaded("microsoft-graph");

    const container = getContainer();
    const graphService = container.get<IMicrosoftGraphService>(
      IMicrosoftGraphService,
    );

    try {
      await graphService.testConnection();

      return {
        success: true,
        data: {
          connected: true,
          message: "Successfully connected to Microsoft Graph",
        },
      };
    } catch (error) {
      return {
        success: true,
        data: {
          connected: false,
          message:
            error instanceof Error
              ? error.message
              : "Failed to connect to Microsoft Graph. Check credentials.",
        },
      };
    }
  } catch (error) {
    return handleControllerError(
      error,
      { function: "testGraphConnectionAction" },
      "Failed to test Microsoft Graph connection",
    );
  }
}

/**
 * Sync users from Microsoft Graph
 *
 * Synchronizes users from Microsoft Entra ID (Azure AD) to local Person records.
 * Uses azureAdId as the immutable source of truth for identity.
 */
async function queueUserSync(
  data: UserSyncFromGraphJobData,
): Promise<ActionResponse<EnqueuedSyncResultDTO>> {
  const queue = getContainer().get<IJobQueueService>(
    DI_TOKENS.IJobQueueService,
  );
  if (!(await queue.hasActiveWorkers(QUEUE_NAMES.USER_SYNC))) {
    return {
      success: false,
      error: "No user sync worker is available. Check the worker dashboard.",
    };
  }
  if (await queue.isQueuePaused(QUEUE_NAMES.USER_SYNC)) {
    return {
      success: false,
      error: "The user sync queue is paused. Check the worker dashboard.",
    };
  }
  const jobId = await queue.addJob(
    QUEUE_NAMES.USER_SYNC,
    MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH,
    data,
  );
  return { success: true, data: { jobId } };
}

export async function syncUsersFromGraphAction(
  options: SyncOptionsDTO,
): Promise<ActionResponse<EnqueuedSyncResultDTO>> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);
    const validated = SyncOptionsSchema.parse(options);
    return await queueUserSync({
      ...validated,
      triggeredBy: (await getCurrentUserId()) ?? undefined,
      createdAt: Date.now(),
    });
  } catch (error) {
    return handleControllerError(
      error,
      { function: "syncUsersFromGraphAction" },
      "Failed to queue users from Microsoft Graph",
    );
  }
}

/**
 * Start Microsoft Graph user sync in the background.
 *
 * The full sync can exceed the HTTP gateway timeout, so UI-triggered syncs
 * start the work without waiting for completion.
 */
export async function enqueueUsersFromGraphSyncAction(
  options: SyncOptionsDTO & { defaultPrimaryRoleId: string },
): Promise<ActionResponse<EnqueuedSyncResultDTO>> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);

    const validated = SyncOptionsSchema.extend({
      defaultPrimaryRoleId: z.string().min(1, "Primary role is required"),
    }).parse(options);

    const currentUserId = await getCurrentUserId();
    return await queueUserSync({
      includeDisabled: validated.includeDisabled,
      includeGuests: validated.includeGuests,
      defaultOrgUnitId: validated.defaultOrgUnitId,
      deactivateMissing: validated.deactivateMissing,
      triggeredBy: currentUserId ?? undefined,
      createdAt: Date.now(),
    });
  } catch (error) {
    return handleControllerError(
      error,
      { function: "enqueueUsersFromGraphSyncAction" },
      "Failed to queue Microsoft Graph user sync",
    );
  }
}

export async function getUserSyncJobStatusAction(jobId: string): Promise<
  ActionResponse<{
    state: string;
    progress: number;
    error?: string;
    queuePaused?: boolean;
    workerAvailable?: boolean;
  }>
> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);
    const id = z.string().min(1).parse(jobId);
    const queue = getContainer().get<IJobQueueService>(
      DI_TOKENS.IJobQueueService,
    );
    const job = await queue.getJobStatus(QUEUE_NAMES.USER_SYNC, id);
    if (!job || job.name !== MAINTENANCE_JOBS.USER_SYNC_FROM_GRAPH) {
      return { success: false, error: "Sync job not found" };
    }
    if (job.state === "completed") {
      revalidatePath("/persons", "layout");
    }
    const pending = !["completed", "failed"].includes(job.state);
    const [queuePaused, workerAvailable] = pending
      ? await Promise.all([
          queue.isQueuePaused(QUEUE_NAMES.USER_SYNC),
          queue.hasActiveWorkers(QUEUE_NAMES.USER_SYNC),
        ])
      : [undefined, undefined];
    return {
      success: true,
      data: {
        state: job.state,
        progress: job.progress,
        error: job.failedReason,
        queuePaused,
        workerAvailable,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getUserSyncJobStatusAction" },
      "Failed to get sync status",
    );
  }
}

/**
 * Sync a single person from Microsoft Graph
 *
 * Refreshes a specific user using their Azure AD ID (person detail page)
 */
export async function syncPersonFromGraphAction(
  personId: string,
): Promise<ActionResponse<EnqueuedSyncResultDTO>> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);

    // Ensure Microsoft Graph module is loaded (HEAVY tier, lazy loaded)
    await ensureModuleLoaded("microsoft-graph");

    if (!personId) {
      return {
        success: false,
        error: "Person ID is required",
      };
    }

    const container = getContainer();
    const personRepo = container.get<IPersonRepository>(
      DI_TOKENS.IPersonRepository,
    );
    const person = await personRepo.findById(personId);

    if (!person) {
      return { success: false, error: "Person not found" };
    }

    if (!person.azureAdId) {
      return {
        success: false,
        error: "Person is not linked to Microsoft Entra ID",
      };
    }

    return await queueUserSync({
      targetAzureIds: [person.azureAdId],
      includeDisabled: true,
      includeGuests: false,
      defaultOrgUnitId: person.orgUnitId,
      deactivateMissing: false,
      triggeredBy: (await getCurrentUserId()) ?? undefined,
      createdAt: Date.now(),
    });
  } catch (error) {
    return handleControllerError(
      error,
      { function: "syncPersonFromGraphAction" },
      "Failed to sync person from Microsoft Graph",
    );
  }
}

/**
 * Get Microsoft Graph sync status
 *
 * Returns information about the last sync and current configuration status.
 */
export async function getGraphSyncStatusAction(): Promise<
  ActionResponse<{
    isConfigured: boolean;
    configErrors: string[];
  }>
> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);

    // Ensure Microsoft Graph module is loaded (HEAVY tier, lazy loaded)
    await ensureModuleLoaded("microsoft-graph");

    const configErrors: string[] = [];

    const config = getContainer().get<IConfigService>(DI_TOKENS.IConfigService);
    if (!(await config.get("AZURE_TENANT_ID"))) {
      configErrors.push("AZURE_TENANT_ID is not configured");
    }
    if (!(await config.get("AZURE_CLIENT_ID"))) {
      configErrors.push("AZURE_CLIENT_ID is not configured");
    }
    if (!(await config.get("AZURE_CLIENT_SECRET"))) {
      configErrors.push("AZURE_CLIENT_SECRET is not configured");
    }

    return {
      success: true,
      data: {
        isConfigured: configErrors.length === 0,
        configErrors,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getGraphSyncStatusAction" },
      "Failed to get Microsoft Graph sync status",
    );
  }
}

/**
 * Get default settings for person sync
 *
 * Returns the BARQ org unit and viewer role for new users.
 * Creates BARQ org unit if it doesn't exist.
 */
export async function getPersonSyncDefaultsAction(): Promise<
  ActionResponse<{ orgUnitId: string; roleId: string }>
> {
  try {
    await requirePermission(PERMISSIONS.PERSONS_SYNC);

    // Ensure Microsoft Graph module is loaded (HEAVY tier, lazy loaded)
    await ensureModuleLoaded("microsoft-graph");

    const container = getContainer();
    const orgUnitRepo = container.get<IOrganizationUnitRepository>(
      DI_TOKENS.IOrganizationUnitRepository,
    );
    const roleRepo = container.get<IRoleRepository>(DI_TOKENS.IRoleRepository);
    const createOrgUnitUseCase = container.get<CreateOrganizationUnitUseCase>(
      DI_TOKENS.CreateOrganizationUnitUseCase,
    );

    // Find or create BARQ org unit (root company)
    let orgUnit = await orgUnitRepo.findByCode("BARQ");
    if (!orgUnit) {
      // Create BARQ org unit
      orgUnit = await createOrgUnitUseCase.execute({
        name: "Barq",
        code: "BARQ",
        unitType: OrganizationUnitType.COMPANY,
        description: "Root organization unit",
      });
    }

    // Find viewer role (minimal access)
    const role = await roleRepo.findByName("viewer");
    if (!role) {
      return {
        success: false,
        error:
          "Default role (viewer) not found. Please seed the database first.",
      };
    }

    return {
      success: true,
      data: { orgUnitId: orgUnit.id, roleId: role.id },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "getPersonSyncDefaultsAction" },
      "Failed to get sync defaults",
    );
  }
}
