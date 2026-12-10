import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import { retryFailedWorkflowEmail } from "@/interface-adapters/commands/workflow-email.command";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ notificationId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE);

  const { notificationId } = await context.params;
  const result = await retryFailedWorkflowEmail(notificationId);

  if (result.status === "NOT_FOUND") {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (result.status === "NOT_FAILED") {
    return NextResponse.json(
      { error: "NOT_FAILED", message: "Only failed emails can be retried." },
      { status: 400 },
    );
  }
  if (result.status === "NO_RECIPIENT") {
    return NextResponse.json(
      { error: "NO_RECIPIENT", message: "Recipient has no email address." },
      { status: 400 },
    );
  }
  if (result.status === "CONFIG_ERROR") {
    return NextResponse.json(
      { error: "CONFIG_ERROR", message: result.message },
      { status: 500 },
    );
  }
  if (result.status === "FAILED") {
    return NextResponse.json(
      { ok: false, status: "FAILED", error: result.error },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true, status: "SENT" });
}
