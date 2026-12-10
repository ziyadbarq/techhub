import { NextResponse } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { listActiveInboxSteps } from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_INBOX_VIEW);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const steps = await listActiveInboxSteps(userId);

  return NextResponse.json({
    inbox: steps.map((s) => ({
      stepInstanceId: s.id,
      stepKey: s.stepKey,
      activatedAt: s.activatedAt?.toISOString() ?? null,
      request: {
        ...s.request,
        createdAt: s.request.createdAt.toISOString(),
      },
    })),
  });
}
