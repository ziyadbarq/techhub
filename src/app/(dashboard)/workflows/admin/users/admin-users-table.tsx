"use client";
"use no memo";

import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
  NumericCell,
} from "@/components/ui/data-table";
import { UserQuickCard } from "@/components/workflows/user-quick-card";
import { RolesEditor } from "./roles-editor";

export interface WorkflowAdminUserRow {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  roleIds: string[];
  roleNames: string[];
  openRequests: number;
  activeAssignments: number;
  delegationsFrom: number;
  delegationsTo: number;
}

export function AdminUsersTable({
  users,
  allRoles,
}: {
  users: WorkflowAdminUserRow[];
  allRoles: Array<{ id: string; name: string }>;
}) {
  const columns: ColumnDef<WorkflowAdminUserRow>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Member" />
      ),
      cell: ({ row }) => {
        const m = row.original;
        const initial = (m.name || m.email).slice(0, 1).toUpperCase();
        return (
          <div className="flex items-center gap-3">
            <span
              className="text-body-sm-medium text-ink flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "var(--color-yellow-light)" }}
            >
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium">
                <UserQuickCard userId={m.id} name={m.name || "(no name)"} />
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {m.email}
              </p>
            </div>
          </div>
        );
      },
      meta: { label: "Member" },
    },
    {
      id: "roles",
      accessorFn: (row) => row.roleNames.join(", "),
      header: "Roles",
      cell: ({ row }) => (
        <RolesEditor
          userId={row.original.id}
          initialRoleIds={row.original.roleIds}
          allRoles={allRoles}
          readOnly
        />
      ),
      meta: { label: "Roles" },
    },
    {
      accessorKey: "openRequests",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Open requests"
          align="right"
        />
      ),
      cell: ({ row }) => <NumericCell value={row.original.openRequests} />,
      meta: { label: "Open requests" },
    },
    {
      accessorKey: "activeAssignments",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Active assignments"
          align="right"
        />
      ),
      cell: ({ row }) => <NumericCell value={row.original.activeAssignments} />,
      meta: { label: "Active assignments" },
    },
    {
      id: "delegations",
      header: "Delegations",
      cell: ({ row }) => {
        const { delegationsFrom, delegationsTo } = row.original;
        if (delegationsFrom + delegationsTo === 0) {
          return <span className="text-muted-foreground text-sm">—</span>;
        }
        return (
          <span className="text-muted-foreground text-xs tabular-nums">
            {delegationsFrom > 0 ? `from ${delegationsFrom}` : null}
            {delegationsFrom > 0 && delegationsTo > 0 ? " · " : null}
            {delegationsTo > 0 ? `to ${delegationsTo}` : null}
          </span>
        );
      },
      meta: { label: "Delegations" },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Joined" />
      ),
      cell: ({ row }) => <DateCell value={row.original.createdAt} />,
      meta: { label: "Joined" },
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={users}
      searchable
      searchPlaceholder="Search by name, email or role..."
      showColumnToggle
      emptyMessage="No users yet."
    />
  );
}
