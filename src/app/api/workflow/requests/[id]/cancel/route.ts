import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { canCancelRequest } from "@/lib/workflows/request-access";
import type { IWorkflowEngine } from "@/core/repositories/workflow";
import { WorkflowEngineError, type ActorContext } from "@/core/domain/workflow";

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
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await context.params;
  const target = await prisma.request.findUnique({
    where: { id },
    select: { id: true, requesterId: true },
  });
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
    const engine = getContainer().get<IWorkflowEngine>(
      DI_TOKENS.IWorkflowEngine,
    );
    await engine.cancel(
      id,
      parsed.data.outcome,
      parsed.data.note,
      actor,
      parsed.data.outcomeCodeId ?? null,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof WorkflowEngineError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: 400 },
      );
    }
    throw error;
  }
}
