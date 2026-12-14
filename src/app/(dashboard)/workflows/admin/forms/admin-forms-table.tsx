"use client";
"use no memo";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";

import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableColumnHeader,
  NumericCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { TableFilterSelect } from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import { useTableFilters } from "@/hooks/use-table-filters";

export interface AdminFormRow {
  id: string;
  name: string;
  isBuiltIn: boolean;
  statusLabel: string;
  statusTone: "outline" | "warning" | "success";
  workflowId: string;
  workflowName: string;
  liveVersion: string | null;
  requestCount: number;
}

const STATUS_OPTIONS = [
  { value: "Live", label: "Live" },
  { value: "Draft", label: "Draft" },
  { value: "Path not published", label: "Path not published" },
  { value: "Switched off", label: "Switched off" },
];

const columns: ColumnDef<AdminFormRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Name" />
    ),
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-2 font-medium">
        {row.original.name}
        {row.original.isBuiltIn ? (
          <Badge variant="outline">Built-in</Badge>
        ) : null}
      </span>
    ),
    meta: { label: "Name" },
  },
  {
    accessorKey: "statusLabel",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
    cell: ({ row }) => (
      <Badge variant={row.original.statusTone}>
        {row.original.statusLabel}
      </Badge>
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "workflowName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Approval path" />
    ),
    cell: ({ row }) => (
      <Link
        href={`/workflows/designer/${row.original.workflowId}`}
        className="text-muted-foreground hover:text-foreground text-sm hover:underline"
      >
        {row.original.workflowName}
      </Link>
    ),
    meta: { label: "Approval path" },
  },
  {
    accessorKey: "liveVersion",
    header: "Live version",
    cell: ({ row }) => (
      <span className="text-muted-foreground font-mono text-xs">
        {row.original.liveVersion ?? "—"}
      </span>
    ),
    meta: { label: "Live version" },
  },
  {
    accessorKey: "requestCount",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Requests" align="right" />
    ),
    cell: ({ row }) => <NumericCell value={row.original.requestCount} />,
    meta: { label: "Requests" },
  },
  {
    id: "actions",
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => (
      <div className="text-right">
        <Link
          href={`/workflows/admin/forms/${row.original.id}`}
          className="text-primary text-sm font-medium hover:underline"
        >
          Edit →
        </Link>
      </div>
    ),
  },
];

export function AdminFormsTable({ forms }: { forms: AdminFormRow[] }) {
  const router = useRouter();
  const filters = useTableFilters({
    initialFilters: { status: "all" },
    searchConfig: { debounceMs: 200 },
  });

  const filtered = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return forms.filter((f) => {
      if (
        filters.filters.status !== "all" &&
        f.statusLabel !== filters.filters.status
      ) {
        return false;
      }
      if (!term) return true;
      return [f.name, f.statusLabel, f.workflowName, f.liveVersion ?? ""].some(
        (v) => v.toLowerCase().includes(term),
      );
    });
  }, [forms, filters.debouncedSearchTerm, filters.filters.status]);

  return (
    <DataTable
      columns={columns}
      data={filtered}
      showColumnToggle
      hasActiveFilters={filters.hasActiveFilters}
      onResetFilters={filters.clearFilters}
      emptyMessage="No request types yet. Create one to get started."
      onRowClick={(f) => router.push(`/workflows/admin/forms/${f.id}`)}
      toolbarSlot={
        <TableToolbar
          hasActiveFilters={filters.hasActiveFilters}
          onResetFilters={filters.clearFilters}
        >
          <TableSearch
            value={filters.searchTerm}
            onChange={filters.setSearchTerm}
            placeholder="Search by name, status or approval path..."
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
  );
}
