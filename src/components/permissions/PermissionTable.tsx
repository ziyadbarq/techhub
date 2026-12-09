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
import { format } from "date-fns";

import { DataTable, DataTableColumnHeader } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { PermissionKeyChip } from "./permission-key-chip";

interface PermissionTableProps {
  data: PermissionDTO[];
  loading?: boolean;
}

const ALL = "all";

const formatResource = (resource: string) => resource.replace(/-/g, " ");
const formatAction = (action: string) => action.replace(/:/g, " ");

const columns: ColumnDef<PermissionDTO>[] = [
  {
    accessorKey: "displayName",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Permission" />
    ),
    cell: ({ row }) => (
      <div className="flex flex-col gap-1">
        <span className="font-medium">{row.original.displayName}</span>
        {row.original.description && (
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.description}
          </span>
        )}
      </div>
    ),
    meta: {
      label: "Permission",
    },
  },
  {
    accessorKey: "name",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Permission Key" />
    ),
    cell: ({ row }) => <PermissionKeyChip name={row.original.name} />,
    meta: {
      label: "Permission Key",
    },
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
    meta: {
      label: "Status",
    },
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
    meta: {
      label: "Resource",
    },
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
    meta: {
      label: "Action",
    },
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Created" />
    ),
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">
        {format(new Date(row.original.createdAt), "MMM d, yyyy")}
      </span>
    ),
    meta: {
      label: "Created",
    },
  },
];

interface FacetFilterProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allLabel: string;
  formatOption: (option: string) => string;
}

function FacetFilter({
  value,
  onChange,
  options,
  allLabel,
  formatOption,
}: FacetFilterProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-auto min-w-36" aria-label={allLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option} value={option} className="capitalize">
            {formatOption(option)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PermissionTable({
  data,
  loading = false,
}: PermissionTableProps) {
  const [resourceFilter, setResourceFilter] = React.useState(ALL);
  const [actionFilter, setActionFilter] = React.useState(ALL);
  const [selected, setSelected] = React.useState<PermissionDTO | null>(null);

  const filters = useTableFilters<Record<string, never>>({
    initialFilters: {},
    searchConfig: { debounceMs: 250 },
  });

  const resourceOptions = React.useMemo(
    () => Array.from(new Set(data.map((p) => p.resource))).sort(),
    [data],
  );

  const actionOptions = React.useMemo(
    () => Array.from(new Set(data.map((p) => p.action))).sort(),
    [data],
  );

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();

    return data.filter((p) => {
      if (resourceFilter !== ALL && p.resource !== resourceFilter) return false;
      if (actionFilter !== ALL && p.action !== actionFilter) return false;
      if (!term) return true;

      return [p.displayName, p.name, p.resource, p.action].some((value) =>
        value.toLowerCase().includes(term),
      );
    });
  }, [data, filters.debouncedSearchTerm, resourceFilter, actionFilter]);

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
        pagination={{
          pageSize: 10,
        }}
        onRowClick={(row) => setSelected(row)}
        toolbarSlot={
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <TableSearch
              value={filters.searchTerm}
              onChange={filters.setSearchTerm}
              placeholder="Search permissions..."
              loading={loading}
            />
            <FacetFilter
              value={resourceFilter}
              onChange={setResourceFilter}
              options={resourceOptions}
              allLabel="All resources"
              formatOption={formatResource}
            />
            <FacetFilter
              value={actionFilter}
              onChange={setActionFilter}
              options={actionOptions}
              allLabel="All actions"
              formatOption={formatAction}
            />
          </div>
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
