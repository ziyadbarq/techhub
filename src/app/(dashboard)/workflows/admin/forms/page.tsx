import { LinkButton } from "@/components/design";
import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminFormsTable, type AdminFormRow } from "./admin-forms-table";

export const dynamic = "force-dynamic";

export default async function AdminFormsListPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const forms = await prisma.form.findMany({
    include: {
      workflowDefinition: {
        select: { id: true, name: true, publishedVersionId: true },
      },
      publishedVersion: { select: { id: true, versionNumber: true } },
      _count: { select: { versions: true, requests: true } },
    },
    orderBy: { name: "asc" },
  });

  const rows: AdminFormRow[] = forms.map((f) => {
    const status = !f.isActive
      ? { tone: "neutral" as const, label: "Switched off" }
      : !f.publishedVersion
        ? { tone: "neutral" as const, label: "Draft" }
        : !f.workflowDefinition.publishedVersionId
          ? { tone: "yellow" as const, label: "Path not published" }
          : { tone: "success" as const, label: "Live" };

    return {
      id: f.id,
      name: f.name,
      isBuiltIn: f.isBuiltIn,
      statusLabel: status.label,
      statusTone: status.tone,
      workflowId: f.workflowDefinition.id,
      workflowName: f.workflowDefinition.name,
      liveVersion: f.publishedVersion
        ? `v${f.publishedVersion.versionNumber}`
        : null,
      requestCount: f._count.requests,
    };
  });

  return (
    <div className="space-y-6">
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-h2 mt-1">Forms</h1>
          <p className="text-subtitle text-slate mt-1">
            Request types employees can submit. {forms.length} in total.
          </p>
        </div>
        <LinkButton href="/workflows/admin/forms/new" variant="primary">
          New request type
        </LinkButton>
      </header>

      <AdminFormsTable forms={rows} />
    </div>
  );
}
