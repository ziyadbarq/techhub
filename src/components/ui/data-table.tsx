/**
 * Generic DataTable Component
 *
 * Reusable table orchestrator built on TanStack Table v8.
 * Composes modular sub-components under `./data-table/` (SRP / SOLID):
 * - DataTableColumnHeader (hover-only sort indicator)
 * - DataTablePagination (tabular-nums footer)
 * - DataTableEmpty (icon + clear-filters CTA)
 * - DataTableColumnToggle & TableToolbar
 * - Shared cell primitives (CopyableCodeCell, EntityTitleCell, DateCell, StatusBadgeCell, NumericCell)
 */

"use client";
"use no memo";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type PaginationState,
  type FilterFn,
  type Row,
} from "@tanstack/react-table";
import { ChevronsRight as ScrollIndicator, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  matchesSearch,
  rowSearchText,
  searchTerms,
} from "@/components/ui/data-table-search";

import { DataTableColumnHeader } from "./data-table/data-table-column-header";
import { DataTableEmpty } from "./data-table/data-table-empty";
import {
  DataTablePagination,
  DEFAULT_PAGE_SIZE,
  VALID_PAGE_SIZES,
  type ValidPageSize,
} from "./data-table/data-table-pagination";
import {
  DataTableColumnToggle,
  TableToolbar,
} from "./data-table/data-table-toolbar";

export {
  DataTableColumnHeader,
  DataTableEmpty,
  DataTablePagination,
  DataTableColumnToggle,
  TableToolbar,
  DEFAULT_PAGE_SIZE,
  VALID_PAGE_SIZES,
  type ValidPageSize,
};
export {
  CopyableCodeCell,
  EntityTitleCell,
  DateCell,
  StatusBadgeCell,
  NumericCell,
} from "./data-table/cells";

const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, [role="button"], [role="menuitem"], [role="checkbox"], [data-row-click-ignore]';

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(INTERACTIVE_SELECTOR));
}

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  // Pagination
  pagination?: {
    pageSize?: number;
    pageIndex?: number;
    pageCount?: number;
    total?: number;
    onPageChange?: (pageIndex: number) => void;
    onPaginationChange?: (pagination: PaginationState) => void;
    manualPagination?: boolean;
  };
  /** Hide the pagination footer when all rows fit on a single page. */
  hidePaginationIfSinglePage?: boolean;
  // Built-in search (on by default for client-paginated tables without toolbarSlot)
  searchable?: boolean;
  searchPlaceholder?: string;
  // Selection
  selectable?: boolean;
  onSelectionChange?: (selectedRows: TData[]) => void;
  // Column visibility
  showColumnToggle?: boolean;
  initialColumnVisibility?: VisibilityState;
  // Loading & empty states
  loading?: boolean;
  emptyMessage?: string;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  // Additional toolbar actions & slots
  toolbarActions?: React.ReactNode;
  presetFilters?: React.ReactNode;
  toolbarSlot?: React.ReactNode;
  filtersSlot?: React.ReactNode;
  // Expandable & clickable rows
  renderExpandedRow?: (row: { original: TData }) => React.ReactNode | null;
  onRowClick?: (row: TData) => void;
  // Layout & styling
  stickyHeader?: boolean;
  className?: string;
  // Controlled state support
  controlledState?: {
    sorting?: SortingState;
    columnFilters?: ColumnFiltersState;
    pagination?: PaginationState;
    columnVisibility?: VisibilityState;
    rowSelection?: Record<string, boolean>;
  };
  onSortingChange?: (sorting: SortingState) => void;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  onPaginationChange?: (pagination: PaginationState) => void;
  onColumnVisibilityChange?: (visibility: VisibilityState) => void;
  onRowSelectionChange?: (selection: Record<string, boolean>) => void;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  pagination,
  hidePaginationIfSinglePage = false,
  searchable,
  searchPlaceholder = "Search...",
  selectable = false,
  onSelectionChange,
  showColumnToggle = true,
  initialColumnVisibility,
  loading = false,
  emptyMessage = "No results.",
  hasActiveFilters = false,
  onResetFilters,
  toolbarActions,
  renderExpandedRow,
  onRowClick,
  stickyHeader = false,
  className,
  controlledState,
  onSortingChange: onSortingChangeProp,
  onColumnFiltersChange: onColumnFiltersChangeProp,
  onPaginationChange: onPaginationChangeProp,
  onColumnVisibilityChange: onColumnVisibilityChangeProp,
  onRowSelectionChange: onRowSelectionChangeProp,
  presetFilters,
  toolbarSlot,
  filtersSlot,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>(
    controlledState?.sorting ?? [],
  );
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    controlledState?.columnFilters ?? [],
  );
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>(
      controlledState?.columnVisibility ?? initialColumnVisibility ?? {},
    );
  const [rowSelection, setRowSelection] = React.useState(
    controlledState?.rowSelection ?? {},
  );
  const [globalFilterValue, setGlobalFilterValue] = React.useState("");

  // Pick up ?q= query param on mount so Global Search deep-links pre-filter list tables
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (q) {
      setGlobalFilterValue(q);
    }
  }, []);
  const [internalPagination, setInternalPagination] =
    React.useState<PaginationState>(
      controlledState?.pagination ?? {
        pageIndex: pagination?.pageIndex ?? 0,
        pageSize: pagination?.pageSize ?? DEFAULT_PAGE_SIZE,
      },
    );

  const isManual =
    pagination?.manualPagination ?? !!pagination?.onPaginationChange;
  const parentPagination: PaginationState | undefined =
    controlledState?.pagination ??
    (pagination?.pageIndex !== undefined &&
    (pagination.onPaginationChange || pagination.onPageChange)
      ? {
          pageIndex: pagination.pageIndex,
          pageSize: pagination.pageSize ?? DEFAULT_PAGE_SIZE,
        }
      : undefined);
  const paginationState = parentPagination ?? internalPagination;
  const canChangePageSize =
    !parentPagination ||
    !!onPaginationChangeProp ||
    !!pagination?.onPaginationChange;
  const showSearch = searchable ?? (!isManual && !toolbarSlot);

  const searchTextCache = React.useRef(new WeakMap<Row<TData>, string>());
  const searchRows: FilterFn<TData> = (row, _columnId, terms: string[]) => {
    let text = searchTextCache.current.get(row);
    if (text === undefined) {
      text = rowSearchText(
        row.original,
        row.getAllCells().map((cell) => cell.getValue()),
      );
      searchTextCache.current.set(row, text);
    }
    return matchesSearch(text, terms);
  };
  searchRows.resolveFilterValue = (value) => searchTerms(value);
  searchRows.autoRemove = (terms?: string[]) => !terms || terms.length === 0;

  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const [showScrollIndicator, setShowScrollIndicator] = React.useState(false);

  React.useEffect(() => {
    const checkScroll = () => {
      if (tableContainerRef.current) {
        const { scrollWidth, clientWidth } = tableContainerRef.current;
        setShowScrollIndicator(scrollWidth > clientWidth);
      }
    };

    checkScroll();
    window.addEventListener("resize", checkScroll);
    return () => window.removeEventListener("resize", checkScroll);
  }, [data]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: (updaterOrValue) => {
      const next =
        typeof updaterOrValue === "function"
          ? updaterOrValue(sorting)
          : updaterOrValue;
      setSorting(next);
      onSortingChangeProp?.(next);
    },
    onColumnFiltersChange: (updaterOrValue) => {
      const next =
        typeof updaterOrValue === "function"
          ? updaterOrValue(columnFilters)
          : updaterOrValue;
      setColumnFilters(next);
      onColumnFiltersChangeProp?.(next);
    },
    onColumnVisibilityChange: (updaterOrValue) => {
      const next =
        typeof updaterOrValue === "function"
          ? updaterOrValue(columnVisibility)
          : updaterOrValue;
      setColumnVisibility(next);
      onColumnVisibilityChangeProp?.(next);
    },
    onRowSelectionChange: (updaterOrValue) => {
      const next =
        typeof updaterOrValue === "function"
          ? updaterOrValue(rowSelection)
          : updaterOrValue;
      setRowSelection(next);
      onRowSelectionChangeProp?.(next);
    },
    onPaginationChange: (updaterOrValue) => {
      const next =
        typeof updaterOrValue === "function"
          ? updaterOrValue(paginationState)
          : updaterOrValue;

      if (!parentPagination) setInternalPagination(next);
      if (onPaginationChangeProp) {
        onPaginationChangeProp(next);
      } else if (pagination?.onPaginationChange) {
        pagination.onPaginationChange(next);
      } else if (
        pagination?.onPageChange &&
        next.pageIndex !== paginationState.pageIndex
      ) {
        pagination.onPageChange(next.pageIndex);
      }
    },
    onGlobalFilterChange: setGlobalFilterValue,
    globalFilterFn: searchRows,
    getColumnCanGlobalFilter: () => true,
    state: {
      sorting: controlledState?.sorting ?? sorting,
      columnFilters: controlledState?.columnFilters ?? columnFilters,
      columnVisibility: controlledState?.columnVisibility ?? columnVisibility,
      rowSelection: controlledState?.rowSelection ?? rowSelection,
      globalFilter: showSearch ? globalFilterValue : undefined,
      pagination: paginationState,
    },
    manualPagination: isManual,
    pageCount:
      pagination?.pageCount ??
      (pagination?.total
        ? Math.ceil(
            pagination.total / (pagination.pageSize ?? DEFAULT_PAGE_SIZE),
          )
        : undefined),
  });

  const showSkeleton = loading && data.length === 0;
  const visibleColumns = table.getVisibleLeafColumns();
  const visibleColumnCount = Math.max(1, visibleColumns.length);

  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const totalRows = isManual
    ? pagination?.total
    : table.getFilteredRowModel().rows.length;
  const searching = showSearch && searchTerms(globalFilterValue).length > 0;
  const isFiltered = searching || hasActiveFilters;

  const resultsLabel =
    totalRows === undefined
      ? `${table.getRowModel().rows.length} on this page`
      : totalRows === 0
        ? isFiltered
          ? "No matches"
          : "No results"
        : `Showing ${pageIndex * pageSize + 1}–${Math.min(
            (pageIndex + 1) * pageSize,
            totalRows,
          )} of ${totalRows}${
            searching && !isManual ? ` (filtered from ${data.length})` : ""
          }`;

  const handleReset = React.useCallback(() => {
    if (globalFilterValue) setGlobalFilterValue("");
    onResetFilters?.();
  }, [globalFilterValue, onResetFilters]);

  React.useEffect(() => {
    if (onSelectionChange) {
      const selectedRows = table
        .getFilteredSelectedRowModel()
        .rows.map((row) => row.original);
      onSelectionChange(selectedRows);
    }
  }, [rowSelection, onSelectionChange, table]);

  const showPagination =
    !hidePaginationIfSinglePage ||
    pageCount > 1 ||
    (totalRows !== undefined &&
      totalRows > Math.min(pageSize, VALID_PAGE_SIZES[0]));

  return (
    <div className={cn("space-y-3", className)}>
      {(showSearch || showColumnToggle || toolbarActions || toolbarSlot) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {toolbarSlot ? (
            toolbarSlot
          ) : (
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {showSearch && (
                <div role="search" className="relative w-full max-w-sm">
                  <Search
                    aria-hidden="true"
                    className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                  />
                  <Input
                    type="search"
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    value={globalFilterValue}
                    onChange={(event) =>
                      setGlobalFilterValue(event.target.value)
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && globalFilterValue) {
                        event.preventDefault();
                        setGlobalFilterValue("");
                      }
                    }}
                    className="pr-8 pl-9 [&::-webkit-search-cancel-button]:hidden"
                  />
                  {globalFilterValue && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setGlobalFilterValue("")}
                      className="absolute top-1/2 right-1 h-7 w-7 -translate-y-1/2"
                      aria-label="Clear search"
                      title="Clear search (Esc)"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {toolbarActions}
            </div>
          )}

          {showColumnToggle && <DataTableColumnToggle table={table} />}
        </div>
      )}

      {(presetFilters || filtersSlot) && (
        <div className="flex flex-wrap gap-2">
          {presetFilters}
          {filtersSlot}
        </div>
      )}

      <div className="relative">
        <div
          ref={tableContainerRef}
          className={cn(
            "surface-card overflow-x-auto rounded-lg border",
            stickyHeader && "max-h-[70vh] overflow-y-auto",
          )}
        >
          <Table>
            <TableHeader
              className={cn(
                stickyHeader && "bg-card/95 sticky top-0 z-10 backdrop-blur-sm",
              )}
            >
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {showSkeleton ? (
                Array.from({
                  length: Math.min(pagination?.pageSize ?? 5, 10),
                }).map((_, i) => (
                  <TableRow key={i}>
                    {visibleColumns.map((col) => (
                      <TableCell key={col.id}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <React.Fragment key={row.id}>
                    <TableRow
                      data-state={row.getIsSelected() && "selected"}
                      className={onRowClick ? "cursor-pointer" : undefined}
                      onClick={
                        onRowClick
                          ? (event) => {
                              if (isInteractiveTarget(event.target)) return;
                              onRowClick(row.original);
                            }
                          : undefined
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                    {renderExpandedRow && renderExpandedRow(row) && (
                      <TableRow>
                        <TableCell colSpan={visibleColumnCount} className="p-0">
                          {renderExpandedRow(row)}
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={visibleColumnCount} className="p-0">
                    <DataTableEmpty
                      message={emptyMessage}
                      filtered={isFiltered}
                      onResetFilters={
                        isFiltered && (globalFilterValue || onResetFilters)
                          ? handleReset
                          : undefined
                      }
                    />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {loading && data.length > 0 && (
          <div className="bg-background/80 pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg">
            <div className="text-muted-foreground text-sm">Loading…</div>
          </div>
        )}

        {showScrollIndicator && (
          <div className="pointer-events-none absolute top-0 right-0 flex h-full items-center pr-2 md:hidden">
            <div className="bg-background/80 flex items-center rounded-full p-1 shadow-lg backdrop-blur-sm">
              <ScrollIndicator className="text-muted-foreground h-4 w-4 animate-pulse" />
            </div>
          </div>
        )}
      </div>

      {showSearch && (
        <div className="sr-only" role="status" aria-live="polite">
          {searching ? resultsLabel : ""}
        </div>
      )}

      {showPagination && (
        <DataTablePagination
          table={table}
          selectable={selectable}
          resultsLabel={resultsLabel}
          canChangePageSize={canChangePageSize}
          pageIndex={pageIndex}
          pageCount={pageCount}
        />
      )}
    </div>
  );
}
