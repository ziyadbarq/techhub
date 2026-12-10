import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isWorkflowEmailKey } from "@/core/domain/workflow/workflow-email-catalog";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { setWorkflowEmailEnabled } from "@/interface-adapters/commands/workflow-email.command";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  enabled: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE);

  const { key } = await context.params;
  if (!isWorkflowEmailKey(key)) {
    return NextResponse.json({ error: "UNKNOWN_EMAIL" }, { status: 404 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const setting = await setWorkflowEmailEnabled(key, parsed.data.enabled);

  return NextResponse.json({ setting });
}
