import { NextResponse, type NextRequest } from "next/server";

import type { WorkflowGraph } from "@/core/domain/workflow";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { publishWorkflowDraft } from "@/interface-adapters/commands/workflow-admin.command";
import {
  findLatestDraftWorkflowVersion,
  findWorkflowWriteFlags,
} from "@/interface-adapters/queries/workflow-admin.query";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ workflowId: string }> },
) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_DEFINITIONS_PUBLISH,
  );
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const { workflowId } = await context.params;

  const def = await findWorkflowWriteFlags(workflowId);
  if (!def) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (def.isBuiltIn) {
    return NextResponse.json(
      {
        error: "BUILT_IN_READ_ONLY",
        message: "Built-in workflows cannot be modified.",
      },
      { status: 403 },
    );
  }

  const draft = await findLatestDraftWorkflowVersion(workflowId);
  if (!draft) return NextResponse.json({ error: "NO_DRAFT" }, { status: 409 });

  const graph = draft.graphJson as unknown as Partial<WorkflowGraph>;
  if (!graph.start || !graph.steps || graph.steps.length === 0) {
    return NextResponse.json(
      {
        error: "EMPTY_WORKFLOW",
        message: "Workflow must have a start step and at least one step",
      },
      { status: 400 },
    );
  }

  const result = await publishWorkflowDraft({
    workflowId,
    draft,
    previousPublishedVersionId: def.publishedVersionId,
    publishedById: userId,
  });
  if (!result.ok) {
    return NextResponse.json(
      {
        error: "VALIDATION_FAILED",
        message: result.errors.join(" "),
        errors: result.errors,
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ published: result.published });
}
