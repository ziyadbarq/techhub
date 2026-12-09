/**
 * Maintenance Schedules Page
 * Lists all maintenance schedules with enriched asset and person data
 */

import { Calendar, Clock, AlertCircle } from "lucide-react";
import { listMaintenanceSchedulesAction } from "@/interface-adapters/controllers/maintenance-schedule.controller";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireFeatureAndPermission } from "@/lib/features/feature-permission-guard";
import { MaintenanceSchedulesTable } from "@/components/maintenance/maintenance-schedules-table";

export const dynamic = "force-dynamic";

export default async function MaintenanceSchedulesPage() {
  await requireFeatureAndPermission(
    "MAINTENANCE",
    PERMISSIONS.MAINTENANCE_SCHEDULES_VIEW,
    "/maintenance/schedules",
  );

  const result = await listMaintenanceSchedulesAction();
  const schedules = result.success ? result.data : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Maintenance Schedules
        </h1>
        <p className="text-muted-foreground">
          View and manage recurring maintenance schedules for assets
        </p>
      </div>

      {schedules.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4" />
              Total Schedules
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {schedules.length}
            </div>
          </div>
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4" />
              Active
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {schedules.filter((s) => s.isActive).length}
            </div>
          </div>
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <AlertCircle className="h-4 w-4" />
              Overdue
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {schedules.filter((s) => s.isOverdue).length}
            </div>
          </div>
        </div>
      )}

      {schedules.length === 0 ? (
        <div className="surface-card rounded-lg border">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Calendar className="text-muted-foreground/50 h-12 w-12" />
            <h3 className="mt-4 text-lg font-semibold">
              No maintenance schedules found
            </h3>
            <p className="text-muted-foreground mt-2 text-sm">
              Create a maintenance schedule to track recurring maintenance tasks
              for your assets.
            </p>
          </div>
        </div>
      ) : (
        <MaintenanceSchedulesTable schedules={schedules} />
      )}
    </div>
  );
}
