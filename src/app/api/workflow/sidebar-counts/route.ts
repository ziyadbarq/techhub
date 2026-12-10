import { NextResponse } from "next/server";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { countActiveInboxSteps } from "@/interface-adapters/queries/workflow-requests.query";
import { countUnreadInAppNotifications } from "@/interface-adapters/queries/workflow-notifications.query";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_INBOX_VIEW);

  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const [inbox, notifications] = await Promise.all([
    countActiveInboxSteps(userId),
    countUnreadInAppNotifications(userId),
  ]);

  return NextResponse.json({ inbox, notifications });
}
