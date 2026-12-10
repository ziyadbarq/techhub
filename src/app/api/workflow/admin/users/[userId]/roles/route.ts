import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { replaceUserRoles } from "@/interface-adapters/commands/user-role.command";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  roleIds: z.array(z.string().min(1)),
});

/**
 * PATCH replaces the full set of roles attached to the given user.
 * Computes diff and adds/removes only the changed roles so audit
 * timestamps on roles that didn't change are preserved.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  // Only super-admin / role-manager scope can modify role assignments.
  await requirePermission(PERMISSIONS.ROLES_MANAGE);

  const actorUserId = await getCurrentUserId();
  if (!actorUserId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { userId } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const result = await replaceUserRoles({
    userId,
    actorUserId,
    roleIds: parsed.data.roleIds,
  });

  if (result.status === "NOT_FOUND") {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (result.status === "CONFLICT") {
    return NextResponse.json(
      {
        error: "ROLE_CONFLICT",
        message: result.message,
        conflicts: result.conflicts,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    added: result.added,
    removed: result.removed,
  });
}
