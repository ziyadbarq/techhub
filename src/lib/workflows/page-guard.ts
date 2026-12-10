import "server-only";

import { redirect } from "next/navigation";

import type { PermissionKey } from "@/core/domain/value-objects/permission-key";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { hasAny, hasPermission } from "@/lib/permissions/server";

/**
 * Standard guard for `/workflows/*` Server Component pages.
 *
 * Checks the `WORKFLOW_ENGINE` feature flag first, then session, then
 * redirects to `/unauthorized` instead of throwing an unhandled error into
 * the dashboard error boundary.
 */
export async function requireWorkflowPage(
  permission?: PermissionKey | readonly PermissionKey[],
): Promise<{ userId: string }> {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const userId = await getCurrentUserId();
  if (!userId) {
    redirect("/login");
  }

  if (permission) {
    const allowed = Array.isArray(permission)
      ? await hasAny([...permission])
      : await hasPermission(permission as PermissionKey);
    if (!allowed) {
      redirect("/unauthorized");
    }
  }

  return { userId };
}
