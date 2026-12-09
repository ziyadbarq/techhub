"use client";

import type { Table as TanStackTable } from "@tanstack/react-table";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  COMPACT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE,
  VALID_PAGE_SIZES,
  type ValidPageSize,
} from "@/lib/pagination";
import { cn } from "@/lib/utils";

export {
  COMPACT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE,
  VALID_PAGE_SIZES,
  type ValidPageSize,
};

export interface DataTablePaginationProps<TData> {
  table: TanStackTable<TData>;
  selectable: boolean;
  resultsLabel: string;
  canChangePageSize: boolean;
  pageIndex: number;
  pageCount: number;
}

/**
 * Pagination footer for DataTable with tabular numerals and responsive layout.
 */
export function DataTablePagination<TData>({
  table,
  selectable,
  resultsLabel,
  canChangePageSize,
  pageIndex,
  pageCount,
}: DataTablePaginationProps<TData>) {
  const currentPageSize = table.getState().pagination.pageSize;
  const pageSizeOptions = VALID_PAGE_SIZES.includes(
    currentPageSize as ValidPageSize,
  )
    ? VALID_PAGE_SIZES
    : [...VALID_PAGE_SIZES, currentPageSize].sort((a, b) => a - b);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
      <div className="text-muted-foreground flex-1 text-sm tabular-nums">
        {selectable ? (
          <span>
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </span>
        ) : (
          <span>{resultsLabel}</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 lg:gap-6">
        <div
          className={cn(
            "flex items-center space-x-2",
            !canChangePageSize && "hidden",
          )}
        >
          <p className="text-sm font-medium">Rows per page</p>
          <Select
            value={`${currentPageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger
              aria-label="Rows per page"
              className="h-8 w-[4.75rem] gap-1 px-2.5 py-0 shadow-none [&>svg]:size-3.5 [&>svg]:shrink-0"
            >
              <SelectValue placeholder={currentPageSize} />
            </SelectTrigger>
            <SelectContent side="top" align="end">
              {pageSizeOptions.map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex min-w-[100px] items-center justify-center text-sm font-medium tabular-nums">
          Page {pageIndex + 1} of {pageCount}
        </div>

        <div className="flex items-center space-x-1.5">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">Go to first page</span>
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">Go to previous page</span>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">Go to next page</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">Go to last page</span>
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
