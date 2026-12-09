/**
 * User Table Component
 *
 * Data table for users with roles using TanStack Table.
 * Features: search, verified & role facet filters, inline role editor, bulk role assignment.
 */

"use client";
"use no memo";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";
import {
  MoreHorizontal,
  Shield,
  ShieldOff,
  Mail,
  Users,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";

import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
  StatusBadgeCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableFilterSelect } from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import { UserAvatar } from "@/components/shared/user-avatar";
import { BulkRoleAssignmentModal } from "@/components/users/BulkRoleAssignmentModal";
import { InlineRoleEditor } from "@/components/users/InlineRoleEditor";
import { UserRoleHistory } from "@/components/users/UserRoleHistory";
import { PasswordResetDialog } from "@/components/user-provisioning/PasswordResetDialog";
import { useTableFilters } from "@/hooks/use-table-filters";
import {
  adminResetUserTwoFactorAction,
  type UserWithRolesDTO,
} from "@/interface-adapters/controllers/user-role.controller";

interface UserTableProps {
  data: UserWithRolesDTO[];
  availableRoles: { id: string; name: string; displayName: string }[];
  loading?: boolean;
  onUpdate?: () => void;
}

const VERIFIED_OPTIONS = [
  { value: "verified", label: "Verified" },
  { value: "unverified", label: "Not Verified" },
];

export function UserTable({
  data,
  availableRoles,
  loading = false,
  onUpdate,
}: UserTableProps) {
  const [selectedUsers, setSelectedUsers] = React.useState<UserWithRolesDTO[]>(
    [],
  );
  const [bulkModalOpen, setBulkModalOpen] = React.useState(false);
  const [passwordResetUser, setPasswordResetUser] = React.useState<{
    id: string;
    email: string;
  } | null>(null);

  const filters = useTableFilters({
    initialFilters: { verified: "all", role: "all" },
    searchConfig: { debounceMs: 250 },
  });

  const roleOptions = React.useMemo(
    () =>
      availableRoles.map((r) => ({
        value: r.id,
        label: r.displayName,
      })),
    [availableRoles],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return data.filter((user) => {
      if (filters.filters.verified === "verified" && !user.emailVerified) {
        return false;
      }
      if (filters.filters.verified === "unverified" && user.emailVerified) {
        return false;
      }
      if (
        filters.filters.role !== "all" &&
        !user.roles.some((r) => r.roleId === filters.filters.role)
      ) {
        return false;
      }
      if (!term) return true;
      return [
        user.name ?? "",
        user.email,
        ...user.roles.map((r) => r.roleDisplayName),
      ].some((v) => v.toLowerCase().includes(term));
    });
  }, [data, filters.debouncedSearchTerm, filters.filters]);

  const columns: ColumnDef<UserWithRolesDTO>[] = [
    {
      accessorKey: "user",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="User" />
      ),
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div className="flex items-center gap-3">
            <UserAvatar
              name={user.name || undefined}
              email={user.email}
              image={user.image || undefined}
              size="sm"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">
                {user.name || "Unnamed User"}
              </span>
              <span className="text-muted-foreground flex items-center gap-1 truncate text-xs">
                <Mail className="h-3 w-3 shrink-0" />
                {user.email}
              </span>
            </div>
          </div>
        );
      },
      meta: { label: "User" },
    },
    {
      accessorKey: "roles",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Roles" />
      ),
      cell: ({ row }) => {
        const user = row.original;
        return (
          <InlineRoleEditor
            userId={user.id}
            userEmail={user.email}
            roles={user.roles}
            availableRoles={availableRoles}
            onUpdate={onUpdate}
          />
        );
      },
      enableSorting: false,
      meta: { label: "Roles" },
    },
    {
      accessorKey: "emailVerified",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Verified" />
      ),
      cell: ({ row }) => (
        <StatusBadgeCell
          status={row.original.emailVerified ? "active" : "inactive"}
          label={row.original.emailVerified ? "Verified" : "Not Verified"}
        />
      ),
      meta: { label: "Verified" },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => <DateCell value={row.original.createdAt} />,
      meta: { label: "Created" },
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const user = row.original;

        return (
          <div className="flex justify-end" data-row-click-ignore>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" forceMount>
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link
                    href={`/admin/users/${encodeURIComponent(user.email)}/roles`}
                  >
                    <Shield className="mr-2 h-4 w-4" />
                    Manage Roles
                  </Link>
                </DropdownMenuItem>
                <UserRoleHistory
                  userId={user.id}
                  userEmail={user.email}
                  trigger={
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                      <Mail className="mr-2 h-4 w-4" />
                      View Role History
                    </DropdownMenuItem>
                  }
                />
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() =>
                    setPasswordResetUser({ id: user.id, email: user.email })
                  }
                >
                  <KeyRound className="mr-2 h-4 w-4" />
                  Reset Password
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={async () => {
                    const res = await adminResetUserTwoFactorAction(user.id);
                    if (res.success) {
                      toast.success(`2FA reset for ${user.email}`);
                    } else {
                      toast.error("Failed to reset 2FA", {
                        description: res.error,
                      });
                    }
                  }}
                >
                  <ShieldOff className="mr-2 h-4 w-4" />
                  Reset 2FA
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(user.id);
                      toast.success("User ID copied");
                    } catch {
                      toast.error("Could not copy user ID");
                    }
                  }}
                >
                  Copy User ID
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={filteredData}
        loading={loading}
        showColumnToggle
        selectable
        onSelectionChange={setSelectedUsers}
        hasActiveFilters={filters.hasActiveFilters}
        onResetFilters={filters.clearFilters}
        emptyMessage="No users found."
        toolbarSlot={
          <TableToolbar
            hasActiveFilters={filters.hasActiveFilters}
            onResetFilters={filters.clearFilters}
            actions={
              selectedUsers.length > 0 ? (
                <Button
                  onClick={() => setBulkModalOpen(true)}
                  variant="default"
                  size="sm"
                >
                  <Users className="mr-2 h-4 w-4" />
                  Assign Roles ({selectedUsers.length})
                </Button>
              ) : null
            }
          >
            <TableSearch
              value={filters.searchTerm}
              onChange={filters.setSearchTerm}
              placeholder="Search users by name or email..."
              loading={loading}
            />
            <TableFilterSelect
              value={filters.filters.verified}
              onChange={(v) => filters.setFilter("verified", v)}
              options={VERIFIED_OPTIONS}
              placeholder="Verification"
              allLabel="All verification"
            />
            {roleOptions.length > 0 && (
              <TableFilterSelect
                value={filters.filters.role}
                onChange={(v) => filters.setFilter("role", v)}
                options={roleOptions}
                placeholder="Role"
                allLabel="All roles"
              />
            )}
          </TableToolbar>
        }
      />

      <BulkRoleAssignmentModal
        open={bulkModalOpen}
        onOpenChange={setBulkModalOpen}
        selectedUsers={selectedUsers}
        availableRoles={availableRoles}
        onSuccess={() => {
          setSelectedUsers([]);
          onUpdate?.();
        }}
      />

      {passwordResetUser ? (
        <PasswordResetDialog
          userId={passwordResetUser.id}
          userEmail={passwordResetUser.email}
          trigger={null}
          open
          onOpenChange={(open) => {
            if (!open) {
              setPasswordResetUser(null);
              onUpdate?.();
            }
          }}
        />
      ) : null}
    </>
  );
}
