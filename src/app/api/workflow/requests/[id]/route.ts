import { NextResponse, type NextRequest } from "next/server";

import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { canSeeRequest } from "@/lib/workflows/request-access";
import {
  findRequestForApi,
  listRequestFieldValues,
  listStepInstancesWithAssignees,
} from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi();
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { id } = await context.params;
  if (!(await canSeeRequest(userId, id))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const req = await findRequestForApi(id);
  if (!req) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const stepInstances = await listStepInstancesWithAssignees(req.id);
  const fieldValues = await listRequestFieldValues(req.id);

  const valuesMap: Record<string, unknown> = {};
  for (const row of fieldValues) {
    const v = row.valueJson as { value?: unknown } | null;
    valuesMap[row.fieldKey] =
      v && typeof v === "object" && "value" in v ? v.value : v;
  }

  const activeStep = stepInstances.find((s) => s.status === "ACTIVE");
  const userIsAssignee =
    activeStep?.snapshots.some((s) => s.userId === userId) ?? false;

  return NextResponse.json({
    request: {
      id: req.id,
      referenceNumber: req.referenceNumber,
      status: req.status,
      outcome: req.outcome,
      holdReason: req.holdReason,
      createdAt: req.createdAt.toISOString(),
      submittedAt: req.submittedAt?.toISOString() ?? null,
      closedAt: req.closedAt?.toISOString() ?? null,
      currentStepInstanceId: req.currentStepInstanceId,
      form: req.form,
      requester: req.requester,
      formVersion: req.formVersion,
      workflowVersion: req.workflowVersion,
    },
    fieldValues: valuesMap,
    stepInstances: stepInstances.map((s) => ({
      id: s.id,
      stepKey: s.stepKey,
      status: s.status,
      activatedAt: s.activatedAt?.toISOString() ?? null,
      completedAt: s.completedAt?.toISOString() ?? null,
      assignees: s.snapshots.map((sn) => sn.user),
    })),
    permissions: {
      canActOnActiveStep: userIsAssignee,
      isRequester: req.requesterId === userId,
    },
  });
}
