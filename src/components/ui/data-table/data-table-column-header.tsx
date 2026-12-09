"use client";

import type { Column } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DataTableColumnHeaderProps<TData, TValue> {
  column: Column<TData, TValue>;
  title: string;
  className?: string;
  align?: "left" | "right";
}

/**
 * Sortable column header with hover-only unsorted indicator.
 */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
  align = "left",
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return (
      <div className={cn(align === "right" && "text-right", className)}>
        {title}
      </div>
    );
  }

  const sorted = column.getIsSorted();

  return (
    <div
      className={cn(
        "group flex items-center space-x-2",
        align === "right" && "justify-end",
        className,
      )}
    >
      <Button
        variant="ghost"
        size="sm"
        className={cn(
          "data-[state=open]:bg-accent h-8",
          align === "left" ? "-ml-3" : "-mr-3",
        )}
        onClick={() => column.toggleSorting(sorted === "asc")}
      >
        <span>{title}</span>
        {sorted === "desc" ? (
          <ArrowDown className="ml-1.5 h-3.5 w-3.5" />
        ) : sorted === "asc" ? (
          <ArrowUp className="ml-1.5 h-3.5 w-3.5" />
        ) : (
          <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100" />
        )}
      </Button>
    </div>
  );
}
