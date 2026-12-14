import Link from "next/link";

import { Button } from "@/components/ui/button";
import { listAdminWorkflowDefinitions } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminWorkflowsTable } from "./admin-workflows-table";

export const dynamic = "force-dynamic";

export default async function AdminWorkflowsListPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_VIEW);

  const definitions = await listAdminWorkflowDefinitions();

  const rows = definitions.map((d) => ({
    id: d.id,
    name: d.name,
    isBuiltIn: d.isBuiltIn,
    publishedVersion: d.publishedVersion?.versionNumber ?? null,
    versionCount: d._count.versions,
    formCount: d._count.forms,
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Workflows</h1>
          <p className="text-muted-foreground mt-1 text-base">
            {definitions.length} workflow
            {definitions.length === 1 ? "" : "s"}.
          </p>
        </div>
        <Button asChild>
          <Link href="/workflows/designer/new">New workflow</Link>
        </Button>
      </header>

      <AdminWorkflowsTable definitions={rows} />
    </div>
  );
}
