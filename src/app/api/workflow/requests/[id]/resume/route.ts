import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import type { ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_REQUESTS_HOLD);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;

  const actor: ActorContext = { userId };

  try {
    const engine = getWorkflowEngine();
    await engine.resume(id, actor);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/requests/[id]/resume",
      userId,
      workflowRequestId: id,
    });
  }
}
