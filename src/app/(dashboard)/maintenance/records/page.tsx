/**
 * Maintenance Records Page
 * Lists all maintenance records with enriched asset and person data
 */

import { ClipboardList, Calendar, DollarSign } from "lucide-react";
import { listMaintenanceRecordsAction } from "@/interface-adapters/controllers/maintenance-record.controller";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireFeatureAndPermission } from "@/lib/features/feature-permission-guard";
import { MaintenanceRecordsTable } from "@/components/maintenance/maintenance-records-table";

export const dynamic = "force-dynamic";

function formatCurrency(amount: number | null): string {
  if (amount === null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export default async function MaintenanceRecordsPage() {
  await requireFeatureAndPermission(
    "MAINTENANCE",
    PERMISSIONS.MAINTENANCE_RECORDS_VIEW,
    "/maintenance/records",
  );

  const result = await listMaintenanceRecordsAction();
  const records = result.success ? result.data : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Maintenance Records
        </h1>
        <p className="text-muted-foreground">
          View and track maintenance activities and their completion status
        </p>
      </div>

      {records.length > 0 && (
        <div className="grid gap-4 md:grid-cols-4">
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <ClipboardList className="h-4 w-4" />
              Total Records
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {records.length}
            </div>
          </div>
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4" />
              Completed
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {records.filter((r) => r.isComplete).length}
            </div>
          </div>
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4" />
              In Progress
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {records.filter((r) => r.status === "IN_PROGRESS").length}
            </div>
          </div>
          <div className="surface-card rounded-lg border p-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <DollarSign className="h-4 w-4" />
              Total Cost
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums">
              {formatCurrency(
                records.reduce((sum, r) => sum + (r.cost || 0), 0),
              )}
            </div>
          </div>
        </div>
      )}

      {records.length === 0 ? (
        <div className="surface-card rounded-lg border">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <ClipboardList className="text-muted-foreground/50 h-12 w-12" />
            <h3 className="mt-4 text-lg font-semibold">
              No maintenance records found
            </h3>
            <p className="text-muted-foreground mt-2 text-sm">
              Create a maintenance record to track maintenance activities for
              your assets.
            </p>
          </div>
        </div>
      ) : (
        <MaintenanceRecordsTable records={records} />
      )}
    </div>
  );
}
