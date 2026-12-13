import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { findRequestRequesterSummary } from "@/interface-adapters/queries/workflow-requests.query";
import { canCancelRequest } from "@/lib/workflows/request-access";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import type { ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const schema = z.object({
  outcome: z
    .enum(["WITHDRAWN", "REJECTED", "SUPERSEDED", "ABANDONED", "EXPIRED"])
    .default("WITHDRAWN"),
  note: z.string().min(1, "Notes are required when cancelling (PRD §10.2)"),
  outcomeCodeId: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi();
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;
  const target = await findRequestRequesterSummary(id);
  if (!target) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Request not found." },
      { status: 404 },
    );
  }
  // Any-request cancel, the requester's own, or the current step's people.
  if (!(await canCancelRequest(userId, target))) {
    return NextResponse.json(
      {
        error: "FORBIDDEN",
        message:
          "You can cancel only your own requests or requests waiting on you.",
      },
      { status: 403 },
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const actor: ActorContext = { userId };

  try {
    const engine = getWorkflowEngine();
    await engine.cancel(
      id,
      parsed.data.outcome,
      parsed.data.note,
      actor,
      parsed.data.outcomeCodeId ?? null,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/requests/[id]/cancel",
      userId,
      workflowRequestId: id,
    });
  }
}
