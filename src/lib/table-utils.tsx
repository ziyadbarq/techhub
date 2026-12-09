/**
 * Table Utilities
 *
 * Reusable builders for common TanStack Table columns and row actions.
 * Eliminates repetitive boilerplate across table components.
 */

"use client";

import type * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { LucideIcon } from "lucide-react";
import { MoreHorizontal, Pencil, Trash2, Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CopyableCodeCell,
  DateCell,
  EntityTitleCell,
  StatusBadgeCell,
} from "@/components/ui/data-table/cells";
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header";
import { usePermissions } from "@/hooks/use-permissions";
import type { PermissionKey } from "@/core/domain/value-objects/permission-key";

/**
 * Build standard select checkbox column.
 */
export function buildSelectColumn<T>(): ColumnDef<T> {
  return {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
        onClick={(e) => e.stopPropagation()}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  };
}

/**
 * Build a primary entity title column with optional clamped subtitle.
 */
export function buildTitleColumn<T>(options: {
  accessorKey: keyof T & string;
  header: string;
  getSubtitle?: (item: T) => React.ReactNode;
  monoSubtitle?: boolean;
  label?: string;
}): ColumnDef<T> {
  return {
    accessorKey: options.accessorKey,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={options.header} />
    ),
    cell: ({ row }) => (
      <EntityTitleCell
        title={String(row.getValue(options.accessorKey) ?? "")}
        subtitle={options.getSubtitle?.(row.original)}
        monoSubtitle={options.monoSubtitle}
      />
    ),
    meta: { label: options.label ?? options.header },
  };
}

/**
 * Build a sortable monospace code/key column with click-to-copy.
 */
export function buildCodeColumn<T>(options: {
  accessorKey: keyof T & string;
  header: string;
  copyLabel?: string;
  fallback?: string;
  label?: string;
}): ColumnDef<T> {
  return {
    accessorKey: options.accessorKey,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={options.header} />
    ),
    cell: ({ row }) => (
      <CopyableCodeCell
        value={row.getValue(options.accessorKey) as string | null | undefined}
        label={options.copyLabel ?? options.header.toLowerCase()}
        fallback={options.fallback}
      />
    ),
    meta: { label: options.label ?? options.header },
  };
}

/**
 * Build a standardized status badge column.
 */
export function buildStatusColumn<T>(options: {
  accessorKey: keyof T & string;
  header?: string;
  getLabel?: (item: T) => string | undefined;
  label?: string;
}): ColumnDef<T> {
  const headerText = options.header ?? "Status";
  return {
    accessorKey: options.accessorKey,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={headerText} />
    ),
    cell: ({ row }) => (
      <StatusBadgeCell
        status={row.getValue(options.accessorKey) as string | null | undefined}
        label={options.getLabel?.(row.original)}
      />
    ),
    meta: { label: options.label ?? headerText },
  };
}

/**
 * Build a sortable date/datetime column using centralized `formatDate`/`formatDateTime`.
 */
export function buildDateColumn<T>(options: {
  accessorKey: keyof T & string;
  header: string;
  includeTime?: boolean;
  label?: string;
}): ColumnDef<T> {
  return {
    accessorKey: options.accessorKey,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={options.header} />
    ),
    cell: ({ row }) => (
      <DateCell
        value={
          row.getValue(options.accessorKey) as Date | string | null | undefined
        }
        includeTime={options.includeTime}
      />
    ),
    meta: { label: options.label ?? options.header },
  };
}

/**
 * Table action configuration
 */
export interface TableAction<T> {
  /** Action type (affects default icon and styling) */
  type: "view" | "edit" | "delete" | "custom";
  /** Action label */
  label: string;
  /** Optional icon override */
  icon?: LucideIcon;
  /** Permission required to show this action */
  permission?: PermissionKey;
  /** Variant styling */
  variant?: "default" | "destructive";
  /** Click handler */
  onClick: (item: T) => void;
  /** Optional function to hide action for specific items */
  hidden?: (item: T) => boolean;
  /** Optional function to disable action for specific items */
  disabled?: (item: T) => boolean;
  /** Whether to show a separator before this action */
  separator?: boolean;
}

const defaultIcons: Record<string, LucideIcon> = {
  view: Eye,
  edit: Pencil,
  delete: Trash2,
};

/**
 * Build actions column with dropdown menu.
 * Stops click propagation so row clicks never fire when opening/choosing actions.
 */
export function buildActionsColumn<T>(actions: TableAction<T>[]): ColumnDef<T> {
  return {
    id: "actions",
    enableSorting: false,
    enableHiding: false,
    cell: function ActionsCell({ row }) {
      const item = row.original;
      const { hasPermission } = usePermissions();

      const visibleActions = actions.filter((action) => {
        if (action.hidden && action.hidden(item)) return false;
        if (action.permission && !hasPermission(action.permission)) {
          return false;
        }
        return true;
      });

      if (visibleActions.length === 0) return null;

      return (
        <div
          className="flex justify-end"
          onClick={(e) => e.stopPropagation()}
          data-row-click-ignore
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              {visibleActions.map((action, idx) => {
                const Icon = action.icon || defaultIcons[action.type];
                const isDestructive = action.variant === "destructive";
                const isDisabled = action.disabled
                  ? action.disabled(item)
                  : false;
                const showSeparator =
                  action.separator || (action.type === "delete" && idx > 0);

                return (
                  <div key={`${action.label}-${idx}`}>
                    {showSeparator && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      disabled={isDisabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        action.onClick(item);
                      }}
                      className={isDestructive ? "text-destructive" : ""}
                    >
                      {Icon && <Icon className="mr-2 h-4 w-4" />}
                      {action.label}
                    </DropdownMenuItem>
                  </div>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  };
}
