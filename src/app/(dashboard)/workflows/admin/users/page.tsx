import { LinkButton } from "@/components/design";
import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { AdminUsersTable } from "./admin-users-table";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      roles: { select: { role: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });

  const allRoles = await prisma.role.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const userIds = users.map((m) => m.id);

  const [activeAssignments, openRequests, delegationsFrom, delegationsTo] =
    await Promise.all([
      prisma.assigneeSnapshot.groupBy({
        by: ["userId"],
        where: {
          userId: { in: userIds },
          stepInstance: { status: "ACTIVE" },
        },
        _count: { _all: true },
      }),
      prisma.request.groupBy({
        by: ["requesterId"],
        where: {
          requesterId: { in: userIds },
          status: { notIn: ["CLOSED", "CANCELLED"] },
        },
        _count: { _all: true },
      }),
      prisma.delegation.groupBy({
        by: ["fromUserId"],
        where: { fromUserId: { in: userIds }, isActive: true },
        _count: { _all: true },
      }),
      prisma.delegation.groupBy({
        by: ["toUserId"],
        where: { toUserId: { in: userIds }, isActive: true },
        _count: { _all: true },
      }),
    ]);

  const assignmentCount = new Map(
    activeAssignments.map((g) => [g.userId, g._count._all]),
  );
  const openCount = new Map(
    openRequests.map((g) => [g.requesterId, g._count._all]),
  );
  const delegFromCount = new Map(
    delegationsFrom.map((g) => [g.fromUserId, g._count._all]),
  );
  const delegToCount = new Map(
    delegationsTo.map((g) => [g.toUserId, g._count._all]),
  );

  const rows = users.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    createdAt: m.createdAt.toISOString(),
    roleIds: m.roles.map((r) => r.role.id),
    roleNames: m.roles.map((r) => r.role.name),
    openRequests: openCount.get(m.id) ?? 0,
    activeAssignments: assignmentCount.get(m.id) ?? 0,
    delegationsFrom: delegFromCount.get(m.id) ?? 0,
    delegationsTo: delegToCount.get(m.id) ?? 0,
  }));

  return (
    <div className="space-y-6">
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-h2 mt-1">Workflow users</h1>
          <p className="text-subtitle text-slate mt-1">
            {users.length} user{users.length === 1 ? "" : "s"} in this
            organisation.
          </p>
        </div>
      </header>

      <AdminUsersTable users={rows} allRoles={allRoles} />

      <p className="text-caption text-stone">
        Role assignments are managed in the global RBAC admin area.
      </p>
    </div>
  );
}
