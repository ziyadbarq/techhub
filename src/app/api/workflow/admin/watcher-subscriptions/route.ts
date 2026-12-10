import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { createWatcherSubscription } from "@/interface-adapters/commands/workflow-admin.command";
import { listWatcherSubscriptions } from "@/interface-adapters/queries/workflow-admin.query";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  formId: z.string().min(1),
  roleId: z.string().min(1),
});

export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_WATCHERS_MANAGE);

  const subs = await listWatcherSubscriptions();
  return NextResponse.json({ subscriptions: subs });
}

export async function POST(request: NextRequest) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_WATCHERS_MANAGE);

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const created = await createWatcherSubscription(parsed.data);
  if (!created) {
    return NextResponse.json(
      { error: "FORM_OR_ROLE_NOT_FOUND" },
      { status: 400 },
    );
  }
  return NextResponse.json({ subscription: created }, { status: 201 });
}
