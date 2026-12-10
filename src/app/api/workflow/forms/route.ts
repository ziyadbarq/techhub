import { NextResponse } from "next/server";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { listActiveFormsForApi } from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const forms = await listActiveFormsForApi();

  return NextResponse.json({
    forms: forms.map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      referenceNumberFormat: f.referenceNumberFormat,
      hasPublishedVersion: f.publishedVersionId !== null,
      updatedAt: f.updatedAt.toISOString(),
    })),
  });
}
