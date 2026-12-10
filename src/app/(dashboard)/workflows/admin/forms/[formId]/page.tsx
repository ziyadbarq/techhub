import { notFound, redirect } from "next/navigation";

import { getFormBuilderContext } from "@/interface-adapters/queries/workflow-admin.query";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { PageBreadcrumbLabel } from "@/contexts/breadcrumb-context";
import { FormBuilderClient } from "./form-builder-client";

export const dynamic = "force-dynamic";

export default async function EditFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_UPDATE);

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");

  const { formId } = await params;

  const context = await getFormBuilderContext(formId);
  if (!context) notFound();
  const { form, siblingForms, accessServices, workflows } = context;

  return (
    <>
      <PageBreadcrumbLabel label={form.name} />
      <FormBuilderClient
        form={form as never}
        siblingForms={siblingForms}
        accessServiceNames={accessServices.map((s) => s.name)}
        workflows={workflows.map((w) => ({
          id: w.id,
          name: w.name,
          publishedVersionNumber: w.publishedVersion?.versionNumber ?? null,
        }))}
      />
    </>
  );
}
