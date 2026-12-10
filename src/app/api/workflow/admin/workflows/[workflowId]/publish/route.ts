import { NextResponse, type NextRequest } from "next/server";

import { Prisma } from "@/generated/prisma";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import type { WorkflowGraph } from "@/core/domain/workflow";
import {
  validateWorkflowForPublish,
  type LinkedFormField,
} from "@/core/use-cases/workflow/validation/publish-workflow.validator";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";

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

  const def = await prisma.workflowDefinition.findUnique({
    where: { id: workflowId },
    select: { id: true, publishedVersionId: true, isBuiltIn: true },
  });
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

  const draft = await prisma.workflowVersion.findFirst({
    where: { workflowDefinitionId: workflowId, status: "DRAFT" },
    orderBy: { versionNumber: "desc" },
  });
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

  // Load fields from all linked forms (latest draft or published version) so
  // publish validation can verify ACCESS_SERVICE_ROLE, FALLBACK, and service gates.
  const linkedForms = await prisma.form.findMany({
    where: { workflowDefinitionId: workflowId },
    select: {
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        select: { schemaJson: true },
      },
    },
  });
  const linkedFormFields: LinkedFormField[] = [];
  for (const form of linkedForms) {
    const schema = form.versions[0]?.schemaJson as
      { fields?: LinkedFormField[] } | undefined;
    if (schema?.fields) {
      linkedFormFields.push(...schema.fields);
    }
  }

  const validation = validateWorkflowForPublish(
    graph as WorkflowGraph,
    linkedFormFields,
  );
  if (!validation.isValid) {
    return NextResponse.json(
      {
        error: "VALIDATION_FAILED",
        message: validation.errors.join(" "),
        errors: validation.errors,
      },
      { status: 400 },
    );
  }

  const published = await prisma.$transaction(async (tx) => {
    if (def.publishedVersionId) {
      await tx.workflowVersion.update({
        where: { id: def.publishedVersionId },
        data: { status: "ARCHIVED" },
      });
    }
    const nextPublished = await tx.workflowVersion.update({
      where: { id: draft.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedById: userId,
      },
    });
    await tx.workflowDefinition.update({
      where: { id: workflowId },
      data: { publishedVersionId: nextPublished.id },
    });
    // Materialize WorkflowStep rows
    const steps =
      (
        nextPublished.graphJson as {
          steps?: Array<{
            key: string;
            type: string;
            position: number;
            config?: object;
          }>;
        }
      ).steps ?? [];
    for (const s of steps) {
      const cfg = s.config
        ? (s.config as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull;
      await tx.workflowStep.upsert({
        where: {
          workflowVersionId_key: {
            workflowVersionId: nextPublished.id,
            key: s.key,
          },
        },
        update: { type: s.type as never, position: s.position, config: cfg },
        create: {
          workflowVersionId: nextPublished.id,
          key: s.key,
          type: s.type as never,
          position: s.position,
          config: cfg,
        },
      });
    }
    return nextPublished;
  });

  return NextResponse.json({ published });
}
