import { NextResponse, type NextRequest } from "next/server";

import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { canSeeRequest } from "@/lib/workflows/request-access";
import {
  findRequestIdentity,
  listAuditEntriesWithActor,
  listFieldHistory,
} from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi();
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!(await canSeeRequest(guard.userId, id))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const req = await findRequestIdentity(id);
  if (!req) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const auditEntries = await listAuditEntriesWithActor(req.id);
  const fieldHistory = await listFieldHistory(req.id);

  return NextResponse.json({
    auditEntries: auditEntries.map((e) => ({
      id: e.id,
      action: e.action,
      payload: e.payloadJson,
      actor: e.actor,
      actorSystem: e.actorSystem,
      stepInstanceId: e.stepInstanceId,
      createdAt: e.createdAt.toISOString(),
    })),
    fieldHistory: fieldHistory.map((h) => ({
      id: h.id,
      fieldKey: h.fieldKey,
      value: (h.valueJson as { value?: unknown } | null)?.value ?? null,
      auditEntryId: h.auditEntryId,
      createdAt: h.createdAt.toISOString(),
    })),
  });
}
