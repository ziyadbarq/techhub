"use client";

import { Inbox, RotateCcw, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

export interface DataTableEmptyProps {
  message: string;
  filtered?: boolean;
  onResetFilters?: () => void;
}

/**
 * Standardized empty state for DataTable.
 */
export function DataTableEmpty({
  message,
  filtered = false,
  onResetFilters,
}: DataTableEmptyProps) {
  const Icon = filtered ? SearchX : Inbox;

  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      <Icon className="text-muted-foreground/60 h-8 w-8" />
      <p className="text-muted-foreground text-sm">{message}</p>
      {filtered && onResetFilters && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onResetFilters}
          className="mt-1"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Clear filters
        </Button>
      )}
    </div>
  );
}
