import "server-only";

import { NextResponse } from "next/server";

import type { PermissionKey } from "@/core/domain/value-objects/permission-key";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { isFeatureEnabled } from "@/lib/features/server";
import { hasAny, hasPermission } from "@/lib/permissions/server";

export type WorkflowApiGuardResult =
  { ok: true; userId: string } | { ok: false; response: NextResponse };

/**
 * Standard guard for `/api/workflow/*` routes.
 *
 * Returns JSON error responses (503 / 401 / 403) instead of throwing
 * `InsufficientPermissionsError` (500) or triggering Next.js `redirect()` (307)
 * on XHR/API callers.
 */
export async function requireWorkflowApi(
  permission?: PermissionKey | readonly PermissionKey[],
): Promise<WorkflowApiGuardResult> {
  const enabled = await isFeatureEnabled(FEATURE_FLAGS.WORKFLOW_ENGINE);
  if (!enabled) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "ENGINE_DISABLED",
          message:
            "The workflow engine is currently disabled. Contact an administrator to enable it.",
        },
        { status: 503 },
      ),
    };
  }

  const userId = await getCurrentUserId();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }),
    };
  }

  if (permission) {
    const allowed = Array.isArray(permission)
      ? await hasAny([...permission])
      : await hasPermission(permission as PermissionKey);
    if (!allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "FORBIDDEN",
            message: "You don't have permission to perform this action.",
          },
          { status: 403 },
        ),
      };
    }
  }

  return { ok: true, userId };
}
