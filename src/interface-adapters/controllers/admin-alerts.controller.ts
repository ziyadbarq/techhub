/**
 * Admin Alerts Controller
 *
 * Server actions for the admin alerts inbox. Warnings and errors are recorded
 * by the logger sink; this controller lists and acknowledges them.
 */

"use server";

import type { ActionResponse } from "./types";
import { handleControllerError } from "./error-handler";
import {
  AdminAlertFilterSchema,
  AdminAlertIdSchema,
  type AdminAlertFilterDTO,
} from "../dtos/admin-alert.dto";
import {
  presentAdminAlert,
  type AdminAlertDTO,
  type PaginatedAdminAlertsDTO,
} from "../presenters/admin-alert.presenter";
import { listAdminAlerts } from "../queries/admin-alerts.query";
import { acknowledgeAdminAlert } from "../commands/admin-alerts.command";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { NotFoundError } from "@/core/domain/errors";

/**
 * List recorded system alerts, newest first, with optional filters.
 */
export async function listAdminAlertsAction(
  filter?: AdminAlertFilterDTO,
): Promise<ActionResponse<PaginatedAdminAlertsDTO>> {
  try {
    await requirePermission(PERMISSIONS.SYSTEM_ALERTS_VIEW);

    const validated = AdminAlertFilterSchema.parse(filter ?? {});
    const page = validated.page ?? 1;
    const pageSize = validated.pageSize ?? DEFAULT_PAGE_SIZE;

    const { rows, total } = await listAdminAlerts({
      status: validated.status,
      level: validated.level,
      search: validated.search || undefined,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      success: true,
      data: {
        data: rows.map(presentAdminAlert),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "listAdminAlertsAction" },
      "Failed to load system alerts",
    );
  }
}

/**
 * Acknowledge a system alert. Idempotent.
 */
export async function acknowledgeAdminAlertAction(
  id: string,
): Promise<ActionResponse<AdminAlertDTO>> {
  try {
    await requirePermission(PERMISSIONS.SYSTEM_ALERTS_MANAGE);

    const alertId = AdminAlertIdSchema.parse(id);
    const userId = await getCurrentUserId();
    if (!userId) throw new Error("Not authenticated");

    const alert = await acknowledgeAdminAlert({ id: alertId, userId });
    if (!alert) throw new NotFoundError("System alert not found");

    return { success: true, data: presentAdminAlert(alert) };
  } catch (error) {
    return handleControllerError(
      error,
      { function: "acknowledgeAdminAlertAction" },
      "Failed to acknowledge system alert",
    );
  }
}
