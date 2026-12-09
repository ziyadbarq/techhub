/**
 * PermissionTable Component
 *
 * Data table for permissions using TanStack Table.
 * Features: multi-field search, resource/action facet filters, sorting,
 * copyable permission keys, and a detail sheet showing the roles that grant
 * each permission.
 */

"use client";
"use no memo";

import * as React from "react";
import { type ColumnDef } from "@tanstack/react-table";
import { Lock } from "lucide-react";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
  EntityTitleCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import {
  TableFilterSelect,
  buildFacetOptions,
} from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { PermissionDTO } from "@/interface-adapters/presenters/permission.presenter";
import { useTableFilters } from "@/hooks/use-table-filters";

import { PermissionDetailSheet } from "./permission-detail-sheet";

interface PermissionTableProps {
  data: PermissionDTO[];
  loading?: boolean;
}

const formatResource = (resource: string) => resource.replace(/-/g, " ");
const formatAction = (action: string) => action.replace(/:/g, " ");

const columns: ColumnDef<PermissionDTO>[] = [
  {
    accessorKey: "displayName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Permission" />
    ),
    cell: ({ row }) => (
      <EntityTitleCell
        title={row.original.displayName}
        subtitle={row.original.description}
      />
    ),
    meta: { label: "Permission" },
  },
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Permission Key" />
    ),
    cell: ({ row }) => (
      <CopyableCodeCell value={row.original.name} label="permission key" />
    ),
    meta: { label: "Permission Key" },
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className="text-muted-foreground gap-1 font-normal"
            >
              <Lock className="h-3 w-3" />
              System
            </Badge>
          </TooltipTrigger>
          <TooltipContent>Built-in system permission</TooltipContent>
        </Tooltip>
        {!row.original.isActive && <Badge variant="secondary">Inactive</Badge>}
      </div>
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "resource",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Resource" />
    ),
    cell: ({ row }) => (
      <span className="font-medium capitalize">
        {formatResource(row.original.resource)}
      </span>
    ),
    meta: { label: "Resource" },
  },
  {
    accessorKey: "action",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Action" />
    ),
    cell: ({ row }) => (
      <span className="text-muted-foreground capitalize">
        {formatAction(row.original.action)}
      </span>
    ),
    meta: { label: "Action" },
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Created" />
    ),
    cell: ({ row }) => <DateCell value={row.original.createdAt} />,
    meta: { label: "Created" },
  },
];

export function PermissionTable({
  data,
  loading = false,
}: PermissionTableProps) {
  const [selected, setSelected] = React.useState<PermissionDTO | null>(null);

  const filters = useTableFilters({
    initialFilters: { resource: "all", action: "all" },
    searchConfig: { debounceMs: 250 },
  });

  const resourceOptions = React.useMemo(
    () => buildFacetOptions(data, (p) => p.resource, formatResource),
    [data],
  );

  const actionOptions = React.useMemo(
    () => buildFacetOptions(data, (p) => p.action, formatAction),
    [data],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();

    return data.filter((p) => {
      if (
        filters.filters.resource !== "all" &&
        p.resource !== filters.filters.resource
      ) {
        return false;
      }
      if (
        filters.filters.action !== "all" &&
        p.action !== filters.filters.action
      ) {
        return false;
      }
      if (!term) return true;

      return [p.displayName, p.name, p.resource, p.action].some((value) =>
        value.toLowerCase().includes(term),
      );
    });
  }, [data, filters.debouncedSearchTerm, filters.filters]);

  return (
    <TooltipProvider>
      <DataTable
        columns={columns}
        data={filteredData}
        loading={loading}
        showColumnToggle
        initialColumnVisibility={{
          resource: false,
          action: false,
          createdAt: false,
        }}
        emptyMessage="No permissions found."
        hasActiveFilters={filters.hasActiveFilters}
        onResetFilters={filters.clearFilters}
        pagination={{ pageSize: 10 }}
        onRowClick={setSelected}
        toolbarSlot={
          <TableToolbar
            hasActiveFilters={filters.hasActiveFilters}
            onResetFilters={filters.clearFilters}
          >
            <TableSearch
              value={filters.searchTerm}
              onChange={filters.setSearchTerm}
              placeholder="Search permissions..."
              loading={loading}
            />
            <TableFilterSelect
              value={filters.filters.resource}
              onChange={(value) => filters.setFilter("resource", value)}
              options={resourceOptions}
              placeholder="Resources"
              allLabel="All resources"
            />
            <TableFilterSelect
              value={filters.filters.action}
              onChange={(value) => filters.setFilter("action", value)}
              options={actionOptions}
              placeholder="Actions"
              allLabel="All actions"
            />
          </TableToolbar>
        }
      />
      <PermissionDetailSheet
        permission={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      />
    </TooltipProvider>
  );
}
