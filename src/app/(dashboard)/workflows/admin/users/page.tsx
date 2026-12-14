import { listAdminUserRows } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminUsersTable } from "./admin-users-table";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const { rows, allRoles, userCount } = await listAdminUserRows();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Workflow users
          </h1>
          <p className="text-muted-foreground mt-1 text-base">
            {userCount} user{userCount === 1 ? "" : "s"} in this organisation.
          </p>
        </div>
      </header>

      <AdminUsersTable users={rows} allRoles={allRoles} />

      <p className="text-muted-foreground text-xs">
        Role assignments are managed in the global RBAC admin area.
      </p>
    </div>
  );
}
