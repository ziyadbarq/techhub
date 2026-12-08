/**
 * Admin Users Page
 *
 * Lists all users with their roles.
 * Protected by USERS_MANAGE permission.
 */

import { Suspense } from "react";
import { UserTableWrapper } from "@/components/users/UserTableWrapper";
import { RepairSsoUsersButton } from "@/components/users/RepairSsoUsersButton";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { listUsersWithRolesAction } from "@/interface-adapters/controllers/user-role.controller";
import { listRolesAction } from "@/interface-adapters/controllers/role.controller";
import { requireFeatureAndPermission } from "@/lib/features/feature-permission-guard";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

async function UsersTableContent() {
  const [usersResult, rolesResult] = await Promise.all([
    listUsersWithRolesAction(),
    listRolesAction(),
  ]);

  if (!usersResult.success) {
    return (
      <div className="flex min-h-[400px] items-center justify-center rounded-lg border border-dashed p-8">
        <div className="text-center">
          <p className="text-muted-foreground text-sm">{usersResult.error}</p>
        </div>
      </div>
    );
  }

  if (!rolesResult.success) {
    return (
      <div className="flex min-h-[400px] items-center justify-center rounded-lg border border-dashed p-8">
        <div className="text-center">
          <p className="text-muted-foreground text-sm">{rolesResult.error}</p>
        </div>
      </div>
    );
  }

  const availableRoles = rolesResult.data.map((role) => ({
    id: role.id,
    name: role.name,
    displayName: role.displayName,
  }));

  return (
    <UserTableWrapper data={usersResult.data} availableRoles={availableRoles} />
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-[400px] w-full" />
    </div>
  );
}

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requireFeatureAndPermission(
    "RBAC",
    PERMISSIONS.USERS_MANAGE,
    "/admin/users",
  );

  return (
    <PermissionGuard
      permission={PERMISSIONS.USERS_MANAGE}
      fallback={
        <div className="flex min-h-[600px] items-center justify-center">
          <div className="text-center">
            <h2 className="text-2xl font-semibold">Access Denied</h2>
            <p className="text-muted-foreground mt-2">
              You don&apos;t have permission to manage users.
            </p>
          </div>
        </div>
      }
    >
      <div className="container mx-auto space-y-6 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              User Management
            </h1>
            <p className="text-muted-foreground mt-2">
              Manage user accounts and role assignments
            </p>
          </div>
          <RepairSsoUsersButton />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Users</CardTitle>
            <CardDescription>
              View and manage user accounts and their assigned roles
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<LoadingSkeleton />}>
              <UsersTableContent />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </PermissionGuard>
  );
}
