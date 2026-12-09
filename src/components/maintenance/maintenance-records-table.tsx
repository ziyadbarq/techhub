"use client";
"use no memo";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";

import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
  EntityTitleCell,
  NumericCell,
  StatusBadgeCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import {
  TableFilterSelect,
  buildFacetOptions,
} from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import { useTableFilters } from "@/hooks/use-table-filters";
import {
  getMaintenanceStatusLabel,
  getStatusBadgeColor,
  type MaintenanceStatus,
} from "@/core/domain/value-objects/maintenance-status";

export interface MaintenanceRecordRow {
  id: string;
  title: string;
  description?: string | null;
  assetTag?: string | null;
  status: MaintenanceStatus;
  scheduledDate: Date | string;
  completedDate?: Date | string | null;
  isOverdue: boolean;
  isComplete: boolean;
  performedByName?: string | null;
  cost?: number | null;
}

function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

const columns: ColumnDef<MaintenanceRecordRow>[] = [
  {
    accessorKey: "title",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Title" />
    ),
    cell: ({ row }) => (
      <EntityTitleCell
        title={row.original.title}
        subtitle={row.original.description}
      />
    ),
    meta: { label: "Title" },
  },
  {
    accessorKey: "assetTag",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Asset Tag" />
    ),
    cell: ({ row }) =>
      row.original.assetTag ? (
        <Link
          href={`/assets/${encodeURIComponent(row.original.assetTag)}`}
          className="text-primary font-medium hover:underline"
        >
          {row.original.assetTag}
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    meta: { label: "Asset Tag" },
  },
  {
    accessorKey: "status",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
    cell: ({ row }) => (
      <Badge
        variant="outline"
        className={getStatusBadgeColor(row.original.status)}
      >
        {getMaintenanceStatusLabel(row.original.status)}
      </Badge>
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "scheduledDate",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Scheduled Date" />
    ),
    cell: ({ row }) => (
      <div className="flex flex-col gap-1">
        <DateCell value={row.original.scheduledDate} />
        {row.original.isOverdue && !row.original.isComplete && (
          <StatusBadgeCell status="overdue" label="Overdue" className="w-fit" />
        )}
      </div>
    ),
    meta: { label: "Scheduled Date" },
  },
  {
    accessorKey: "completedDate",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Completed Date" />
    ),
    cell: ({ row }) => <DateCell value={row.original.completedDate} />,
    meta: { label: "Completed Date" },
  },
  {
    accessorKey: "performedByName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Performed By" />
    ),
    cell: ({ row }) =>
      row.original.performedByName ? (
        <span className="text-sm">{row.original.performedByName}</span>
      ) : (
        <span className="text-muted-foreground text-sm">Unassigned</span>
      ),
    meta: { label: "Performed By" },
  },
  {
    accessorKey: "cost",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Cost" align="right" />
    ),
    cell: ({ row }) => (
      <NumericCell
        value={formatCurrency(row.original.cost)}
        className="font-medium"
      />
    ),
    meta: { label: "Cost" },
  },
];

export function MaintenanceRecordsTable({
  records,
}: {
  records: MaintenanceRecordRow[];
}) {
  const filters = useTableFilters({
    initialFilters: { status: "all" },
    searchConfig: { debounceMs: 200 },
  });

  const statusOptions = React.useMemo(
    () =>
      buildFacetOptions(
        records,
        (r) => r.status,
        (s) => getMaintenanceStatusLabel(s as MaintenanceStatus),
      ),
    [records],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return records.filter((r) => {
      if (
        filters.filters.status !== "all" &&
        r.status !== filters.filters.status
      ) {
        return false;
      }
      if (!term) return true;
      return [
        r.title,
        r.description ?? "",
        r.assetTag ?? "",
        r.performedByName ?? "",
      ].some((v) => v.toLowerCase().includes(term));
    });
  }, [records, filters.debouncedSearchTerm, filters.filters.status]);

  return (
    <DataTable
      columns={columns}
      data={filteredData}
      showColumnToggle
      hasActiveFilters={filters.hasActiveFilters}
      onResetFilters={filters.clearFilters}
      emptyMessage="No maintenance records found."
      toolbarSlot={
        <TableToolbar
          hasActiveFilters={filters.hasActiveFilters}
          onResetFilters={filters.clearFilters}
        >
          <TableSearch
            value={filters.searchTerm}
            onChange={filters.setSearchTerm}
            placeholder="Search by title, asset or person..."
          />
          {statusOptions.length > 0 && (
            <TableFilterSelect
              value={filters.filters.status}
              onChange={(v) => filters.setFilter("status", v)}
              options={statusOptions}
              placeholder="Status"
              allLabel="All statuses"
            />
          )}
        </TableToolbar>
      }
    />
  );
}
