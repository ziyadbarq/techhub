import { LinkButton } from "@/components/design";
import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminWorkflowsTable } from "./admin-workflows-table";

export const dynamic = "force-dynamic";

export default async function AdminWorkflowsListPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_VIEW);

  const definitions = await prisma.workflowDefinition.findMany({
    include: {
      publishedVersion: { select: { versionNumber: true } },
      _count: { select: { versions: true, forms: true } },
    },
    orderBy: { name: "asc" },
  });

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
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-h2 mt-1">Workflows</h1>
          <p className="text-subtitle text-slate mt-1">
            {definitions.length} workflow
            {definitions.length === 1 ? "" : "s"}.
          </p>
        </div>
        <LinkButton href="/workflows/designer/new" variant="primary">
          New workflow
        </LinkButton>
      </header>

      <AdminWorkflowsTable definitions={rows} />
    </div>
  );
}
