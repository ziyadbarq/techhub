"use server";

/**
 * Demo Data Cleanup Controller
 *
 * Server actions allowing System Administrators to preview (dry-run) and
 * execute the seeded demo data cleanup from the Admin UI.
 */

import { revalidatePath } from "next/cache";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { getCurrentUserId } from "@/lib/auth/session";
import { handleControllerError } from "./error-handler";
import type { ActionResponse } from "./types";
import type {
  DemoDataCleanupPreview,
  DemoDataCleanupResult,
} from "@/core/repositories/demo-data-cleanup.repository.interface";
import type {
  PreviewDemoDataCleanupUseCase,
  CleanupDemoDataUseCase,
} from "@/core/use-cases/system-setup";

const CLEANUP_CONFIRM_PHRASE = "CLEANUP DEMO DATA";

/**
 * Dry-run scan for exact untouched seeded demo records and planned cleanup counts.
 */
export async function previewDemoDataCleanupAction(): Promise<
  ActionResponse<DemoDataCleanupPreview>
> {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    await requirePermission(PERMISSIONS.DATABASE_RESTORE);

    const useCase = getContainer().get<PreviewDemoDataCleanupUseCase>(
      DI_TOKENS.PreviewDemoDataCleanupUseCase,
    );
    const preview = await useCase.execute();

    return {
      success: true,
      data: preview,
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "previewDemoDataCleanupAction" },
      "Failed to scan seeded demo data",
    );
  }
}

/**
 * Permanently delete exact untouched seeded demo assets, demo persons, and their
 * dependent operational records in a single transaction.
 */
export async function runDemoDataCleanupAction(
  confirm: string,
): Promise<ActionResponse<DemoDataCleanupResult & { message: string }>> {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    await requirePermission(PERMISSIONS.DATABASE_RESTORE);

    if (confirm.trim() !== CLEANUP_CONFIRM_PHRASE) {
      return {
        success: false,
        error: `Type "${CLEANUP_CONFIRM_PHRASE}" to confirm. Nothing was deleted.`,
      };
    }

    const userId = (await getCurrentUserId()) ?? "unknown";
    const useCase = getContainer().get<CleanupDemoDataUseCase>(
      DI_TOKENS.CleanupDemoDataUseCase,
    );
    const result = await useCase.execute({ requestedBy: userId });

    revalidatePath("/admin/system-health");
    revalidatePath("/assets");
    revalidatePath("/persons");
    revalidatePath("/services");
    revalidatePath("/configuration-items");

    return {
      success: true,
      data: {
        ...result,
        message: `Cleaned up ${result.counts.assets} demo asset(s) and ${result.counts.persons} demo person(s).`,
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "runDemoDataCleanupAction" },
      "Demo data cleanup failed. Nothing was deleted.",
    );
  }
}
