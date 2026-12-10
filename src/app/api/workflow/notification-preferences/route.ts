import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import {
  deleteWatcherChannelPreference,
  upsertWatcherChannelPreference,
} from "@/interface-adapters/commands/workflow-notifications.command";
import { formExists } from "@/interface-adapters/queries/workflow-admin.query";
import { getNotificationPreferenceRows } from "@/interface-adapters/queries/workflow-notifications.query";

export const dynamic = "force-dynamic";

const putSchema = z.object({
  formId: z.string().min(1),
  channel: z.enum(["DEFAULT", "IN_APP", "EMAIL", "BOTH", "MUTED"]),
});

export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_NOTIFICATIONS_VIEW);

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { forms, prefs } = await getNotificationPreferenceRows(userId);

  const prefMap = new Map(prefs.map((p) => [p.formId, p.channel]));

  return NextResponse.json({
    preferences: forms.map((f) => ({
      formId: f.id,
      formName: f.name,
      channel: prefMap.get(f.id) ?? "DEFAULT",
    })),
  });
}

export async function PUT(request: NextRequest) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_NOTIFICATIONS_VIEW);

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (!(await formExists(parsed.data.formId))) {
    return NextResponse.json({ error: "FORM_NOT_FOUND" }, { status: 404 });
  }

  if (parsed.data.channel === "DEFAULT") {
    await deleteWatcherChannelPreference(userId, parsed.data.formId);
    return NextResponse.json({
      preference: { formId: parsed.data.formId, channel: "DEFAULT" },
    });
  }

  const saved = await upsertWatcherChannelPreference(
    userId,
    parsed.data.formId,
    parsed.data.channel,
  );

  return NextResponse.json({ preference: saved });
}
