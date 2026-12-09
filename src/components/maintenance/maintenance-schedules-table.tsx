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
  getMaintenancePriorityLabel,
  getPriorityBadgeColor,
  type MaintenancePriority,
} from "@/core/domain/value-objects/maintenance-priority";
import {
  getScheduleDescription,
  type ScheduleType,
} from "@/core/domain/value-objects/schedule-type";

export interface MaintenanceScheduleRow {
  id: string;
  title: string;
  description?: string | null;
  assetTag?: string | null;
  scheduleType: ScheduleType;
  intervalValue: number;
  nextDueDate: Date | string;
  isOverdue: boolean;
  priority: MaintenancePriority;
  isActive: boolean;
  assignedToName?: string | null;
}

const ACTIVE_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "overdue", label: "Overdue" },
];

const columns: ColumnDef<MaintenanceScheduleRow>[] = [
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
    id: "schedule",
    accessorFn: (row) =>
      getScheduleDescription(row.scheduleType, row.intervalValue),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Schedule" />
    ),
    cell: ({ row }) => (
      <span className="text-sm">
        {getScheduleDescription(
          row.original.scheduleType,
          row.original.intervalValue,
        )}
      </span>
    ),
    meta: { label: "Schedule" },
  },
  {
    accessorKey: "nextDueDate",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Next Due Date" />
    ),
    cell: ({ row }) => (
      <div className="flex flex-col gap-1">
        <DateCell value={row.original.nextDueDate} />
        {row.original.isOverdue && (
          <StatusBadgeCell status="overdue" label="Overdue" className="w-fit" />
        )}
      </div>
    ),
    meta: { label: "Next Due Date" },
  },
  {
    accessorKey: "priority",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Priority" />
    ),
    cell: ({ row }) => (
      <Badge
        variant="outline"
        className={getPriorityBadgeColor(row.original.priority)}
      >
        {getMaintenancePriorityLabel(row.original.priority)}
      </Badge>
    ),
    meta: { label: "Priority" },
  },
  {
    accessorKey: "isActive",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
    cell: ({ row }) => (
      <StatusBadgeCell status={row.original.isActive ? "active" : "inactive"} />
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "assignedToName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Assigned To" />
    ),
    cell: ({ row }) =>
      row.original.assignedToName ? (
        <span className="text-sm">{row.original.assignedToName}</span>
      ) : (
        <span className="text-muted-foreground text-sm">Unassigned</span>
      ),
    meta: { label: "Assigned To" },
  },
];

export function MaintenanceSchedulesTable({
  schedules,
}: {
  schedules: MaintenanceScheduleRow[];
}) {
  const filters = useTableFilters({
    initialFilters: { priority: "all", state: "all" },
    searchConfig: { debounceMs: 200 },
  });

  const priorityOptions = React.useMemo(
    () =>
      buildFacetOptions(
        schedules,
        (s) => s.priority,
        (p) => getMaintenancePriorityLabel(p as MaintenancePriority),
      ),
    [schedules],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return schedules.filter((s) => {
      if (
        filters.filters.priority !== "all" &&
        s.priority !== filters.filters.priority
      ) {
        return false;
      }
      if (filters.filters.state === "active" && !s.isActive) return false;
      if (filters.filters.state === "inactive" && s.isActive) return false;
      if (filters.filters.state === "overdue" && !s.isOverdue) return false;
      if (!term) return true;
      return [
        s.title,
        s.description ?? "",
        s.assetTag ?? "",
        s.assignedToName ?? "",
      ].some((v) => v.toLowerCase().includes(term));
    });
  }, [schedules, filters.debouncedSearchTerm, filters.filters]);

  return (
    <DataTable
      columns={columns}
      data={filteredData}
      showColumnToggle
      hasActiveFilters={filters.hasActiveFilters}
      onResetFilters={filters.clearFilters}
      emptyMessage="No maintenance schedules found."
      toolbarSlot={
        <TableToolbar
          hasActiveFilters={filters.hasActiveFilters}
          onResetFilters={filters.clearFilters}
        >
          <TableSearch
            value={filters.searchTerm}
            onChange={filters.setSearchTerm}
            placeholder="Search by title, asset or assignee..."
          />
          {priorityOptions.length > 0 && (
            <TableFilterSelect
              value={filters.filters.priority}
              onChange={(v) => filters.setFilter("priority", v)}
              options={priorityOptions}
              placeholder="Priority"
              allLabel="All priorities"
            />
          )}
          <TableFilterSelect
            value={filters.filters.state}
            onChange={(v) => filters.setFilter("state", v)}
            options={ACTIVE_OPTIONS}
            placeholder="Status"
            allLabel="All statuses"
          />
        </TableToolbar>
      }
    />
  );
}
