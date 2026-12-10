import { notFound } from "next/navigation";

import { getWorkflowBuilderContext } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { PageBreadcrumbLabel } from "@/contexts/breadcrumb-context";
import { WorkflowBuilderClient } from "./workflow-builder-client";

export const dynamic = "force-dynamic";

export default async function EditWorkflowPage({
  params,
}: {
  params: Promise<{ workflowId: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_UPDATE);

  const { workflowId } = await params;

  const context = await getWorkflowBuilderContext(workflowId);
  if (!context) notFound();
  const { def, users, roles, accessServices, emailTemplates, forms } = context;

  const linkedForms = def.forms.map((f) => ({ id: f.id, name: f.name }));

  return (
    <>
      <PageBreadcrumbLabel label={def.name} />
      <WorkflowBuilderClient
        definition={{
          id: def.id,
          name: def.name,
          description: def.description,
          publishedVersionNumber: def.publishedVersion?.versionNumber ?? null,
          formCount: def.forms.length,
          // Opening the builder creates a draft copy, so "a draft exists" is
          // not "there are changes": the client compares contents instead.
          publishedGraph: def.publishedVersion?.graphJson ?? null,
        }}
        users={users}
        roles={roles}
        accessServiceNames={accessServices.map((s) => s.name)}
        linkedForms={linkedForms}
        emailTemplates={emailTemplates}
        forms={forms}
      />
    </>
  );
}
