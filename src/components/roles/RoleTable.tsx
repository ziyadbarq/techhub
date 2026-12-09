/**
 * Roles Table Component
 *
 * Data table for roles using TanStack Table.
 * Features: sorting, search, status facet filter, copyable role key, and standardized actions.
 */

"use client";
"use no memo";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { Shield, Copy, Lock } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
  EntityTitleCell,
  StatusBadgeCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { TableFilterSelect } from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buildActionsColumn } from "@/lib/table-utils";
import { useTableFilters } from "@/hooks/use-table-filters";
import type { RoleDTO } from "@/interface-adapters/presenters/role.presenter";
import { deleteRoleAction } from "@/interface-adapters/controllers/role.controller";

interface RoleTableProps {
  data: RoleDTO[];
  loading?: boolean;
  onRefresh: () => void;
}

const STATUS_OPTIONS = [
  { value: "system", label: "System" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export function RoleTable({
  data,
  loading = false,
  onRefresh,
}: RoleTableProps) {
  const router = useRouter();
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [roleToDelete, setRoleToDelete] = React.useState<RoleDTO | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const filters = useTableFilters({
    initialFilters: { status: "all" },
    searchConfig: { debounceMs: 250 },
  });

  const handleDelete = async (role: RoleDTO) => {
    setIsDeleting(true);
    try {
      const result = await deleteRoleAction(role.id);
      if (result.success) {
        toast.success("Role deleted successfully");
        onRefresh();
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error("Failed to delete role");
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setRoleToDelete(null);
    }
  };

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return data.filter((role) => {
      if (filters.filters.status === "system" && !role.isSystem) return false;
      if (
        filters.filters.status === "active" &&
        (role.isSystem || !role.isActive)
      ) {
        return false;
      }
      if (
        filters.filters.status === "inactive" &&
        (role.isSystem || role.isActive)
      ) {
        return false;
      }
      if (!term) return true;
      return [role.displayName, role.name, role.description ?? ""].some((v) =>
        v.toLowerCase().includes(term),
      );
    });
  }, [data, filters.debouncedSearchTerm, filters.filters.status]);

  const columns: ColumnDef<RoleDTO>[] = [
    {
      accessorKey: "displayName",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Role" />
      ),
      cell: ({ row }) => (
        <EntityTitleCell
          title={row.original.displayName}
          subtitle={row.original.description}
        />
      ),
      meta: { label: "Role" },
    },
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Role Key" />
      ),
      cell: ({ row }) => (
        <CopyableCodeCell value={row.original.name} label="role key" />
      ),
      meta: { label: "Role Key" },
    },
    {
      accessorKey: "isSystem",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      cell: ({ row }) => {
        const { isSystem, isActive } = row.original;
        if (isSystem) {
          return (
            <Badge
              variant="outline"
              className="text-muted-foreground gap-1 font-normal"
            >
              <Lock className="h-3 w-3" />
              System
            </Badge>
          );
        }
        return <StatusBadgeCell status={isActive ? "active" : "inactive"} />;
      },
      meta: { label: "Status" },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => <DateCell value={row.original.createdAt} />,
      meta: { label: "Created" },
    },
    buildActionsColumn<RoleDTO>([
      {
        type: "edit",
        label: "Edit",
        onClick: (role) =>
          router.push(`/admin/roles/${encodeURIComponent(role.name)}`),
      },
      {
        type: "custom",
        label: "Manage Permissions",
        icon: Shield,
        onClick: (role) =>
          router.push(
            `/admin/roles/${encodeURIComponent(role.name)}/permissions`,
          ),
      },
      {
        type: "custom",
        label: "Clone Role",
        icon: Copy,
        onClick: (role) =>
          router.push(
            `/admin/roles/new?clone=${encodeURIComponent(role.name)}`,
          ),
      },
      {
        type: "delete",
        label: "Delete",
        variant: "destructive",
        separator: true,
        disabled: (role) => role.isSystem,
        onClick: (role) => {
          setRoleToDelete(role);
          setDeleteDialogOpen(true);
        },
      },
    ]),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={filteredData}
        loading={loading}
        showColumnToggle
        initialColumnVisibility={{ createdAt: false }}
        hasActiveFilters={filters.hasActiveFilters}
        onResetFilters={filters.clearFilters}
        emptyMessage="No roles found. Create one to get started!"
        onRowClick={(role) =>
          router.push(`/admin/roles/${encodeURIComponent(role.name)}`)
        }
        toolbarSlot={
          <TableToolbar
            hasActiveFilters={filters.hasActiveFilters}
            onResetFilters={filters.clearFilters}
          >
            <TableSearch
              value={filters.searchTerm}
              onChange={filters.setSearchTerm}
              placeholder="Search roles..."
              loading={loading}
            />
            <TableFilterSelect
              value={filters.filters.status}
              onChange={(v) => filters.setFilter("status", v)}
              options={STATUS_OPTIONS}
              placeholder="Status"
              allLabel="All statuses"
            />
          </TableToolbar>
        }
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the role &quot;
              {roleToDelete?.displayName}&quot;. This action cannot be undone.
              Users with this role will lose their permissions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => roleToDelete && handleDelete(roleToDelete)}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
