import { beforeEach, describe, expect, it, vi } from "vitest";

import { DI_TOKENS } from "@/di/types";
import { RoleConflictError } from "@/core/use-cases/rbac/assign-role-to-user.use-case";

const { mockPrisma, mockAssignRole, mockRevokeRole } = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn() },
    userRole: { findMany: vi.fn() },
    role: { findMany: vi.fn() },
  },
  mockAssignRole: { execute: vi.fn() },
  mockRevokeRole: { execute: vi.fn() },
}));

vi.mock("@/di/container", () => ({
  getContainer: () => ({
    get: (token: symbol) => {
      if (token === DI_TOKENS.PrismaClient) return mockPrisma;
      if (token === DI_TOKENS.AssignRoleToUserUseCase) return mockAssignRole;
      if (token === DI_TOKENS.RevokeRoleFromUserUseCase) return mockRevokeRole;
      throw new Error(`Unexpected DI token: ${String(token)}`);
    },
  }),
}));

import { replaceUserRoles } from "../user-role.command";

describe("replaceUserRoles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns NOT_FOUND when the target user does not exist", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await replaceUserRoles({
      userId: "missing",
      actorUserId: "admin-1",
      roleIds: ["r1"],
    });

    expect(res).toEqual({ status: "NOT_FOUND" });
    expect(mockAssignRole.execute).not.toHaveBeenCalled();
    expect(mockRevokeRole.execute).not.toHaveBeenCalled();
  });

  it("diffs current vs valid requested roles and only adds/removes changed ones", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1" });
    mockPrisma.userRole.findMany.mockResolvedValue([
      { roleId: "keep" },
      { roleId: "remove-me" },
    ]);
    mockPrisma.role.findMany.mockResolvedValue([
      { id: "keep" },
      { id: "add-me" },
    ]);

    const res = await replaceUserRoles({
      userId: "u1",
      actorUserId: "admin-1",
      roleIds: ["keep", "add-me", "non-existent"],
    });

    expect(res).toEqual({ status: "UPDATED", added: 1, removed: 1 });
    expect(mockRevokeRole.execute).toHaveBeenCalledTimes(1);
    expect(mockRevokeRole.execute).toHaveBeenCalledWith({
      userId: "u1",
      roleId: "remove-me",
      revokedBy: "admin-1",
    });
    expect(mockAssignRole.execute).toHaveBeenCalledTimes(1);
    expect(mockAssignRole.execute).toHaveBeenCalledWith({
      userId: "u1",
      roleId: "add-me",
      assignedBy: "admin-1",
    });
  });

  it("maps RoleConflictError into a CONFLICT result", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1" });
    mockPrisma.userRole.findMany.mockResolvedValue([]);
    mockPrisma.role.findMany.mockResolvedValue([{ id: "r1" }]);

    const conflicts = [
      {
        role1: "r1",
        role2: "r2",
        reason: "SoD violation",
        severity: "critical" as const,
      },
    ];
    mockAssignRole.execute.mockRejectedValue(
      new RoleConflictError(conflicts as never, "Conflict detected"),
    );

    const res = await replaceUserRoles({
      userId: "u1",
      actorUserId: "admin-1",
      roleIds: ["r1"],
    });

    expect(res).toEqual({
      status: "CONFLICT",
      message: "Conflict detected",
      conflicts,
    });
  });
});
