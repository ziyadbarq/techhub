/**
 * POST /api/workflow/requests/[id]/fields
 *
 * A form manager (or owner) corrects field values of a submitted request.
 * Who may is decided by the engine from the form's people (Form → People);
 * the change is audited with the previous values.
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";

export const dynamic = "force-dynamic";

const schema = z.object({
  updates: z.record(z.string(), z.unknown()),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi();
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const engine = getWorkflowEngine();
  try {
    await engine.correctFields(id, parsed.data.updates, { userId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/requests/[id]/fields",
      userId,
      workflowRequestId: id,
    });
  }
}
