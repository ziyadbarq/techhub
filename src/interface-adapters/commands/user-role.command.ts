/**
 * User role assignment commands for workflow admin routes.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import {
  RoleConflictError,
  type AssignRoleToUserUseCase,
} from "@/core/use-cases/rbac/assign-role-to-user.use-case";
import type { RevokeRoleFromUserUseCase } from "@/core/use-cases/rbac/revoke-role-from-user.use-case";

export type ReplaceUserRolesResult =
  | { status: "NOT_FOUND" }
  | {
      status: "CONFLICT";
      message: string;
      conflicts: RoleConflictError["conflicts"];
    }
  | { status: "UPDATED"; added: number; removed: number };

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

/**
 * Replaces the full set of roles on a user. Computes the diff against the
 * current assignments so unchanged roles keep their audit timestamps. Role
 * ids that do not exist are ignored.
 */
export async function replaceUserRoles(input: {
  userId: string;
  actorUserId: string;
  roleIds: string[];
}): Promise<ReplaceUserRolesResult> {
  const { userId, actorUserId } = input;
  const prisma = getPrisma();

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!target) return { status: "NOT_FOUND" };

  const currentRoleRows = await prisma.userRole.findMany({
    where: { userId },
    select: { roleId: true },
  });

  // Validate every requested role exists (defence-in-depth)
  const validRoles = await prisma.role.findMany({
    where: { id: { in: input.roleIds } },
    select: { id: true },
  });
  const validIds = new Set(validRoles.map((r) => r.id));
  const requested = input.roleIds.filter((id) => validIds.has(id));

  const currentSet = new Set(currentRoleRows.map((r) => r.roleId));
  const requestedSet = new Set(requested);

  const toAdd = requested.filter((id) => !currentSet.has(id));
  const toRemove = currentRoleRows
    .map((r) => r.roleId)
    .filter((id) => !requestedSet.has(id));

  const container = getContainer();
  const revokeRole = container.get<RevokeRoleFromUserUseCase>(
    DI_TOKENS.RevokeRoleFromUserUseCase,
  );
  const assignRole = container.get<AssignRoleToUserUseCase>(
    DI_TOKENS.AssignRoleToUserUseCase,
  );

  try {
    for (const roleId of toRemove) {
      await revokeRole.execute({
        userId,
        roleId,
        revokedBy: actorUserId,
      });
    }
    for (const roleId of toAdd) {
      await assignRole.execute({
        userId,
        roleId,
        assignedBy: actorUserId,
      });
    }
  } catch (error) {
    if (error instanceof RoleConflictError) {
      return {
        status: "CONFLICT",
        message: error.message,
        conflicts: error.conflicts,
      };
    }
    throw error;
  }

  return { status: "UPDATED", added: toAdd.length, removed: toRemove.length };
}
