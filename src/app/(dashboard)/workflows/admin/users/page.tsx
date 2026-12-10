import { LinkButton } from "@/components/design";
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
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-h2 mt-1">Workflow users</h1>
          <p className="text-subtitle text-slate mt-1">
            {userCount} user{userCount === 1 ? "" : "s"} in this organisation.
          </p>
        </div>
      </header>

      <AdminUsersTable users={rows} allRoles={allRoles} />

      <p className="text-caption text-stone">
        Role assignments are managed in the global RBAC admin area.
      </p>
    </div>
  );
}
