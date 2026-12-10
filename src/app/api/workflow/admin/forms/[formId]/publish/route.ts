import { NextResponse, type NextRequest } from "next/server";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { publishFormVersion } from "@/interface-adapters/commands/workflow-admin.command";
import {
  findFormWriteFlags,
  findLatestDraftVersion,
} from "@/interface-adapters/queries/workflow-admin.query";

export const dynamic = "force-dynamic";

/** Publish the current DRAFT version of a form. */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ formId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_PUBLISH);

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { formId } = await context.params;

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
    return NextResponse.json({ error: "NO_DRAFT" }, { status: 409 });
  }

  // Validate: at least one field
  const schema = draft.schemaJson as { fields?: Array<{ key: string }> };
  if (!schema.fields || schema.fields.length === 0) {
    return NextResponse.json(
      {
        error: "EMPTY_FORM",
        message: "Form must have at least one field before publishing",
      },
      { status: 400 },
    );
  }
  // Field keys must be unique
  const keys = schema.fields.map((f) => f.key);
  if (new Set(keys).size !== keys.length) {
    return NextResponse.json(
      {
        error: "DUPLICATE_FIELD_KEYS",
        message: "Duplicate field keys in the form",
      },
      { status: 400 },
    );
  }

  const published = await publishFormVersion({
    formId,
    draftId: draft.id,
    previousPublishedVersionId: form.publishedVersionId,
    publishedById: userId,
  });

  return NextResponse.json({ published });
}
