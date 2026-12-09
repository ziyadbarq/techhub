"use client";

import * as React from "react";
import type { Table as TanStackTable } from "@tanstack/react-table";
import { ChevronDown, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface TableToolbarProps {
  children: React.ReactNode;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Composable toolbar wrapper for DataTable `toolbarSlot`.
 * Lays out search + facet filters + automatic "Reset" button + trailing actions.
 */
export function TableToolbar({
  children,
  hasActiveFilters = false,
  onResetFilters,
  actions,
  className,
}: TableToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-wrap items-center justify-between gap-2",
        className,
      )}
    >
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {children}
        {hasActiveFilters && onResetFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="text-muted-foreground hover:text-foreground h-9 px-2.5"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Column visibility dropdown for DataTable.
 */
export function DataTableColumnToggle<TData>({
  table,
}: {
  table: TanStackTable<TData>;
}) {
  const hideableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide());

  if (hideableColumns.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="ml-auto shrink-0">
          Columns <ChevronDown className="ml-2 h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {hideableColumns.map((column) => {
          const label =
            (column.columnDef.meta as { label?: string } | undefined)?.label ||
            column.id;
          return (
            <DropdownMenuCheckboxItem
              key={column.id}
              className="capitalize"
              checked={column.getIsVisible()}
              onCheckedChange={(value) => column.toggleVisibility(!!value)}
            >
              {label}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
