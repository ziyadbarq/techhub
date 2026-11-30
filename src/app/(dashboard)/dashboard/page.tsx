/**
 * Main Dashboard
 * Personal dashboard: what is waiting for you, your requests, and — for
 * people who work with them — the asset and maintenance numbers.
 */

import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handlePermissionRedirect } from "@/lib/permissions/handle-permission-redirect";
import { getCurrentUserId } from "@/lib/auth/session";
import { DashboardPageClient } from "@/components/dashboard/dashboard-page-client";

import { loadDashboardAccess, loadWorkflowSummary } from "./dashboard-data";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  try {
    await requirePermission(PERMISSIONS.DASHBOARD_VIEW);
  } catch (error) {
    handlePermissionRedirect(error, "/dashboard");
    throw error;
  }

  const userId = await getCurrentUserId();
  const access = await loadDashboardAccess(userId);
  const workflow =
    access.workflows && userId
      ? await loadWorkflowSummary(userId, access.canSubmitRequests)
      : null;

  return <DashboardPageClient access={access} workflow={workflow} />;
}
