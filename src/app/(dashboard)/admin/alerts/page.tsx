/**
 * System Alerts Page
 *
 * Inbox of warnings and errors recorded by the application. Administrators
 * review each alert, see the exact issues behind it, and acknowledge it.
 */

import { AdminAlertsClient } from "@/components/admin/alerts/admin-alerts-client";
import { listAdminAlertsAction } from "@/interface-adapters/controllers/admin-alerts.controller";
import { requirePermission } from "@/lib/permissions/server";
import { handlePermissionRedirect } from "@/lib/permissions/handle-permission-redirect";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function AdminAlertsPage() {
  try {
    await requirePermission(PERMISSIONS.SYSTEM_ALERTS_VIEW);
  } catch (error) {
    handlePermissionRedirect(error, "/admin/alerts");
    throw error;
  }

  const result = await listAdminAlertsAction({
    page: 1,
    pageSize: PAGE_SIZE,
    status: "OPEN",
  });
  const initialData = result.success
    ? result.data
    : { data: [], total: 0, page: 1, pageSize: PAGE_SIZE, totalPages: 0 };

  return (
    <div className="bg-background min-h-screen">
      <div className="container mx-auto space-y-6 px-4 py-8">
        <div>
          <h1 className="mb-2 text-3xl font-bold">System Alerts</h1>
          <p className="text-muted-foreground">
            Warnings and errors raised by the application. Repeats of the same
            problem update one alert instead of adding new ones.
          </p>
        </div>
        <AdminAlertsClient initialData={initialData} />
      </div>
    </div>
  );
}
