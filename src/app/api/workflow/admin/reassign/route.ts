import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import type { ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const schema = z.object({
  stepInstanceId: z.string().min(1),
  toUserId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_REQUESTS_REASSIGN,
  );
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const actor: ActorContext = { userId };

  try {
    const engine = getWorkflowEngine();
    await engine.reassign(
      parsed.data.stepInstanceId,
      parsed.data.toUserId,
      actor,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/admin/reassign",
      userId,
      stepInstanceId: parsed.data.stepInstanceId,
    });
  }
}
