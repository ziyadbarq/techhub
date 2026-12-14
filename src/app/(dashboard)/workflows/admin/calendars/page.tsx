import { listCalendars } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { CalendarsClient } from "./calendars-client";

export const dynamic = "force-dynamic";

export default async function CalendarsPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_CALENDARS_MANAGE);

  const calendars = await listCalendars();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">
          Business calendars
        </h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          Working hours and holidays used by SLA computations.
        </p>
      </header>

      <CalendarsClient
        initialCalendars={calendars.map((c) => ({
          id: c.id,
          name: c.name,
          timezone: c.timezone,
        }))}
      />
    </div>
  );
}
