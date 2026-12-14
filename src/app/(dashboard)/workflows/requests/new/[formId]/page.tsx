import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { loadRequestFormData } from "@/lib/workflows/load-request-form";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { SubmitRequestForm } from "./submit-form";

export const dynamic = "force-dynamic";

export default async function NewRequestPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = await params;
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT);

  const {
    form,
    orgUsers,
    formNameToId,
    systemFieldValues,
    requesterIdentity,
    lineManagerRequirement,
  } = await loadRequestFormData(formId);
  // The loader rejects unpublished forms, but its return type cannot carry
  // that relation's narrowing across a function boundary.
  const publishedVersion = form.publishedVersion;
  if (!publishedVersion) notFound();

  return (
    // The form plus a side panel on wide screens; one column below.
    <div className="mx-auto max-w-6xl space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/workflows/forms">← Pick a different form</Link>
      </Button>

      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{form.name}</h1>
        {form.description ? (
          <p className="text-base text-muted-foreground max-w-2xl">
            {form.description}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Form version {publishedVersion.versionNumber}
        </p>
      </header>

      <SubmitRequestForm
        formId={form.id}
        schema={publishedVersion.schemaJson as never}
        users={orgUsers}
        formNameToId={formNameToId}
        systemFieldValues={systemFieldValues}
        requesterIdentity={requesterIdentity}
        lineManagerRequirement={lineManagerRequirement}
      />
    </div>
  );
}
