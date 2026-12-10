import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import { WorkflowEngineError, type ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const actionSchema = z.object({
  action: z.enum([
    "APPROVE",
    "REJECT",
    "COMPLETE",
    "ACKNOWLEDGE",
    "REQUEST_INFO",
    "PROVIDE_INFO",
  ]),
  comment: z.string().optional(),
  fieldUpdates: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_REQUESTS_ACT);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const actor: ActorContext = { userId };
  const engine = getWorkflowEngine();
  try {
    await engine.takeAction(
      {
        stepInstanceId: id,
        action: parsed.data.action,
        comment: parsed.data.comment,
        fieldUpdates: parsed.data.fieldUpdates,
      },
      actor,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof WorkflowEngineError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.code === "NOT_FOUND" ? 404 : 400 },
      );
    }
    throw error;
  }
}
