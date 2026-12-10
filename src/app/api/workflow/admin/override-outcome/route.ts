import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import type { IWorkflowEngine } from "@/core/repositories/workflow";
import { WorkflowEngineError, type ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const schema = z.object({
  requestId: z.string().min(1),
  outcome: z.enum([
    "SUCCESSFUL",
    "SUCCESSFUL_WITH_ISSUES",
    "UNSUCCESSFUL",
    "WITHDRAWN",
    "REJECTED",
    "SUPERSEDED",
    "ABANDONED",
    "EXPIRED",
  ]),
  notes: z.string().optional(),
  outcomeCodeId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_REQUESTS_OVERRIDE,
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
    const engine = getContainer().get<IWorkflowEngine>(
      DI_TOKENS.IWorkflowEngine,
    );
    await engine.overrideOutcome(
      parsed.data.requestId,
      parsed.data.outcome,
      actor,
      parsed.data.notes,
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
