import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { prepareRequesterLineManager } from "@/lib/workflows/prepare-line-manager";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import type { ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const schema = z.object({
  fieldUpdates: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    await prepareRequesterLineManager(userId, { ensureAccount: true });

    const actor: ActorContext = { userId };
    const engine = getWorkflowEngine();
    await engine.resubmit(id, parsed.data.fieldUpdates, actor);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/requests/[id]/resubmit",
      userId,
      workflowRequestId: id,
    });
  }
}
