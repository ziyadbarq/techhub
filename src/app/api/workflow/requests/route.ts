import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { RequestStatus } from "@/generated/prisma";

import { prepareRequesterLineManager } from "@/lib/workflows/prepare-line-manager";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { handleApiError } from "@/lib/api/error-handler";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { parseLimitParam } from "@/lib/pagination";
import { getWorkflowEngine } from "@/interface-adapters/commands/workflow-engine.command";
import { listRequestsForApi } from "@/interface-adapters/queries/workflow-requests.query";
import type { ActorContext } from "@/core/domain/workflow";

export const dynamic = "force-dynamic";

const submitSchema = z.object({
  formId: z.string().min(1),
  fieldValues: z.record(z.string(), z.unknown()),
});

export async function GET(request: NextRequest) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") ?? "all"; // all | mine
  const statusParam = url.searchParams.get("status"); // optional
  const limit = parseLimitParam(url.searchParams.get("limit"), 50, 200);

  let validatedStatus: RequestStatus | undefined;
  if (statusParam) {
    const parsedStatus = z.nativeEnum(RequestStatus).safeParse(statusParam);
    if (!parsedStatus.success) {
      return NextResponse.json(
        { error: "INVALID_STATUS", message: `Invalid status: ${statusParam}` },
        { status: 400 },
      );
    }
    validatedStatus = parsedStatus.data;
  }

  const requests = await listRequestsForApi({
    requesterId: scope === "mine" ? userId : undefined,
    status: validatedStatus,
    limit,
  });

  return NextResponse.json({
    requests: requests.map((r) => ({
      id: r.id,
      referenceNumber: r.referenceNumber,
      status: r.status,
      outcome: r.outcome,
      createdAt: r.createdAt.toISOString(),
      submittedAt: r.submittedAt?.toISOString() ?? null,
      closedAt: r.closedAt?.toISOString() ?? null,
      form: r.form,
      requester: r.requester,
    })),
  });
}

export async function POST(request: NextRequest) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const parsed = submitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    // The line manager from Active Directory, with an account, so a
    // "line manager" approval reaches them.
    await prepareRequesterLineManager(userId, { ensureAccount: true });

    const actor: ActorContext = { userId };
    const engine = getWorkflowEngine();
    const r = await engine.submit(
      { formId: parsed.data.formId, fieldValues: parsed.data.fieldValues },
      actor,
    );
    return NextResponse.json(r, { status: 201 });
  } catch (error) {
    return handleApiError(error, {
      route: "POST /api/workflow/requests",
      userId,
      formId: parsed.data.formId,
    });
  }
}
