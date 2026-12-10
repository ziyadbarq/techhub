import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import type { Prisma } from "@/generated/prisma";
import {
  getOrCreateDraftVersion,
  updateDraftSchema,
} from "@/interface-adapters/commands/workflow-admin.command";
import {
  findFormWriteFlags,
  findLatestDraftVersion,
  formExists,
} from "@/interface-adapters/queries/workflow-admin.query";

export const dynamic = "force-dynamic";

const fieldSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9_]+$/i, "Field key must be alphanumeric/underscore"),
  label: z.string().min(1).max(200),
  type: z.string().min(1),
  required: z.boolean().optional(),
  position: z.number().int(),
  config: z.record(z.string(), z.unknown()).optional(),
  visibilityRules: z.unknown().optional(),
  computedFormula: z.unknown().optional(),
  visibility: z.enum(["VISIBLE", "HIDDEN", "ADMINISTRATIVE"]).optional(),
});

const draftSchema = z.object({
  fields: z.array(fieldSchema),
  perStepFieldState: z
    .record(
      z.string(),
      z.record(z.string(), z.enum(["EDITABLE", "READ_ONLY", "HIDDEN"])),
    )
    .optional(),
});

/** GET the current draft version (latest non-PUBLISHED) — creating one if all are published. */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ formId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const { formId } = await context.params;

  if (!(await formExists(formId))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const draft = await getOrCreateDraftVersion(formId);
  return NextResponse.json({ draft });
}

/** Save the current draft schema. */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ formId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_UPDATE);

  const { formId } = await context.params;

  const parsed = draftSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const form = await findFormWriteFlags(formId);
  if (!form) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (form.isBuiltIn) {
    return NextResponse.json(
      {
        error: "BUILT_IN_READ_ONLY",
        message: "Built-in forms cannot be modified.",
      },
      { status: 403 },
    );
  }

  const draft = await findLatestDraftVersion(formId);
  if (!draft) {
    return NextResponse.json(
      {
        error: "NO_DRAFT_VERSION",
        message: "Open the editor with GET /draft first to create a draft",
      },
      { status: 409 },
    );
  }

  const updated = await updateDraftSchema(
    draft.id,
    parsed.data as unknown as Prisma.InputJsonValue,
  );

  return NextResponse.json({ draft: updated });
}
