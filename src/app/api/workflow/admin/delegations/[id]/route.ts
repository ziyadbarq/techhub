import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { deactivateDelegation } from "@/interface-adapters/commands/workflow-admin.command";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE,
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;

  const deactivated = await deactivateDelegation(id);
  if (!deactivated) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
