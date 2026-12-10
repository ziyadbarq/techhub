import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { createWorkflowDefinitionWithDraft } from "@/interface-adapters/commands/workflow-admin.command";
import { listAdminWorkflowDefinitionSummaries } from "@/interface-adapters/queries/workflow-admin.query";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().optional(),
});

export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_VIEW);

  const definitions = await listAdminWorkflowDefinitionSummaries();

  return NextResponse.json({
    definitions: definitions.map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      publishedVersion: d.publishedVersion,
      versionCount: d._count.versions,
      formCount: d._count.forms,
      updatedAt: d.updatedAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_CREATE);

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { definition, draft } = await createWorkflowDefinitionWithDraft({
    name: parsed.data.name,
    description: parsed.data.description ?? null,
  });

  return NextResponse.json(
    { definition, draftVersionId: draft.id },
    { status: 201 },
  );
}
