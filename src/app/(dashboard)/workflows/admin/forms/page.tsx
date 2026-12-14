import Link from "next/link";

import { Button } from "@/components/ui/button";
import { listAdminForms } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminFormsTable, type AdminFormRow } from "./admin-forms-table";

export const dynamic = "force-dynamic";

export default async function AdminFormsListPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const forms = await listAdminForms();

  const rows: AdminFormRow[] = forms.map((f) => {
    const status = !f.isActive
      ? { tone: "outline" as const, label: "Switched off" }
      : !f.publishedVersion
        ? { tone: "outline" as const, label: "Draft" }
        : !f.workflowDefinition.publishedVersionId
          ? { tone: "warning" as const, label: "Path not published" }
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Forms</h1>
          <p className="text-muted-foreground mt-1 text-base">
            Request types employees can submit. {forms.length} in total.
          </p>
        </div>
        <Button asChild>
          <Link href="/workflows/admin/forms/new">New request type</Link>
        </Button>
      </header>

      <AdminFormsTable forms={rows} />
    </div>
  );
}
