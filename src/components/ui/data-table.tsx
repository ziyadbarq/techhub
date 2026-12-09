/**
 * Generic DataTable Component
 *
 * Reusable table component built with TanStack Table v9.
 * Supports pagination, sorting, filtering, row selection, and column visibility.
 *
 * @example
 * ```tsx
 * const columns: ColumnDef<User>[] = [
 *   {
 *     accessorKey: "name",
 *     header: "Name",
 *     cell: ({ row }) => row.getValue("name"),
 *   },
 * ];
 *
 * <DataTable
 *   columns={columns}
 *   data={users}
 *   // pagination prop is optional - defaults to pageSize: 10
 * />
 * ```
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
  type Column,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type PaginationState,
  type FilterFn,
  type Row,
} from "@tanstack/react-table";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronsRight as ScrollIndicator,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

// Pagination constants following SOLID principles
export const VALID_PAGE_SIZES = [10, 50, 100, 500] as const;
export const DEFAULT_PAGE_SIZE = 10;
export type ValidPageSize = (typeof VALID_PAGE_SIZES)[number];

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
  // Search: one box that finds a row by anything it shows (every column
  // and the record's own text). On by default for tables that hold all
  // their rows; off for server-paginated ones (they only hold one page).
  // Pass false when the page has its own search.
  searchable?: boolean;
  searchPlaceholder?: string;
  /** @deprecated The search covers every column; kept for old callers. */
  searchKey?: string;
  /** @deprecated The search always covers every column. */
  globalFilter?: boolean;
  // Selection
  selectable?: boolean;
  onSelectionChange?: (selectedRows: TData[]) => void;
  // Column visibility
  showColumnToggle?: boolean;
  initialColumnVisibility?: VisibilityState;
  // Loading state
  loading?: boolean;
  // Empty state
  emptyMessage?: string;
  // Additional toolbar actions
  toolbarActions?: React.ReactNode;
  // Expandable rows
  renderExpandedRow?: (row: { original: TData }) => React.ReactNode | null;
  // Makes rows clickable (e.g. to open a detail sheet)
  onRowClick?: (row: TData) => void;
  // Custom className
  className?: string;
  // NEW: Controlled state support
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
  // NEW: Preset filters slot
  presetFilters?: React.ReactNode;
  // NEW: Toolbar slots for advanced layouts
  toolbarSlot?: React.ReactNode;
  filtersSlot?: React.ReactNode;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  pagination,
  searchable,
  searchPlaceholder = "Search...",
  selectable = false,
  onSelectionChange,
  showColumnToggle = true,
  initialColumnVisibility,
  loading = false,
  emptyMessage = "No results.",
  toolbarActions,
  renderExpandedRow,
  onRowClick,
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
  // Use controlled state if provided, otherwise use internal state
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
  const [internalPagination, setInternalPagination] =
    React.useState<PaginationState>(
      controlledState?.pagination ?? {
        pageIndex: pagination?.pageIndex ?? 0,
        pageSize: pagination?.pageSize ?? DEFAULT_PAGE_SIZE,
      },
    );

  // The server holds the rows and sends one page at a time.
  const isManual =
    pagination?.manualPagination ?? !!pagination?.onPaginationChange;
  // The page is the parent's only when it says which page and listens for
  // changes. Given just a page size, the table pages through on its own
  // (it used to stay on the first page).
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
  // A parent that only hears the page index can't change the page size.
  const canChangePageSize =
    !parentPagination ||
    !!onPaginationChangeProp ||
    !!pagination?.onPaginationChange;
  const showSearch = searchable ?? (!isManual && !toolbarSlot);

  // Each row's searchable text, worked out once per row.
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

  // Track horizontal scroll availability for mobile indicator
  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const [showScrollIndicator, setShowScrollIndicator] = React.useState(false);

  // Check if table needs horizontal scroll on mobile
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
      const newSorting =
        typeof updaterOrValue === "function"
          ? updaterOrValue(sorting)
          : updaterOrValue;
      setSorting(newSorting);
      if (onSortingChangeProp) {
        onSortingChangeProp(newSorting);
      }
    },
    onColumnFiltersChange: (updaterOrValue) => {
      const newFilters =
        typeof updaterOrValue === "function"
          ? updaterOrValue(columnFilters)
          : updaterOrValue;
      setColumnFilters(newFilters);
      if (onColumnFiltersChangeProp) {
        onColumnFiltersChangeProp(newFilters);
      }
    },
    onColumnVisibilityChange: (updaterOrValue) => {
      const newVisibility =
        typeof updaterOrValue === "function"
          ? updaterOrValue(columnVisibility)
          : updaterOrValue;
      setColumnVisibility(newVisibility);
      if (onColumnVisibilityChangeProp) {
        onColumnVisibilityChangeProp(newVisibility);
      }
    },
    onRowSelectionChange: (updaterOrValue) => {
      const newSelection =
        typeof updaterOrValue === "function"
          ? updaterOrValue(rowSelection)
          : updaterOrValue;
      setRowSelection(newSelection);
      if (onRowSelectionChangeProp) {
        onRowSelectionChangeProp(newSelection);
      }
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

  // "Showing 11–20 of 44": the server's total when it pages, else the rows
  // left after the search. Never "11 to 10" or "Page 1 of 0".
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const totalRows = isManual
    ? pagination?.total
    : table.getFilteredRowModel().rows.length;
  const searching = showSearch && searchTerms(globalFilterValue).length > 0;
  const resultsLabel =
    totalRows === undefined
      ? `${table.getRowModel().rows.length} on this page`
      : totalRows === 0
        ? searching
          ? "No matches"
          : "No results"
        : `Showing ${pageIndex * pageSize + 1}–${Math.min(
            (pageIndex + 1) * pageSize,
            totalRows,
          )} of ${totalRows}${
            searching && !isManual ? ` (filtered from ${data.length})` : ""
          }`;

  // Notify parent of selection changes
  React.useEffect(() => {
    if (onSelectionChange) {
      const selectedRows = table
        .getFilteredSelectedRowModel()
        .rows.map((row) => row.original);
      onSelectionChange(selectedRows);
    }
  }, [rowSelection, onSelectionChange, table]);

  return (
    <div className={cn("space-y-4", className)}>
      {/* Toolbar */}
      {(showSearch || showColumnToggle || toolbarActions || toolbarSlot) && (
        <div className="flex items-center justify-between gap-2">
          {/* Custom toolbar slot takes priority if provided */}
          {toolbarSlot ? (
            toolbarSlot
          ) : (
            <div className="flex flex-1 items-center gap-2">
              {showSearch && (
                <Input
                  type="search"
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={globalFilterValue}
                  onChange={(event) => setGlobalFilterValue(event.target.value)}
                  className="max-w-sm"
                />
              )}
              {toolbarActions}
            </div>
          )}

          {showColumnToggle && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="ml-auto">
                  Columns <ChevronDown className="ml-2 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {table
                  .getAllColumns()
                  .filter((column) => column.getCanHide())
                  .map((column) => {
                    const label =
                      (column.columnDef.meta as { label?: string })?.label ||
                      column.id;
                    return (
                      <DropdownMenuCheckboxItem
                        key={column.id}
                        className="capitalize"
                        checked={column.getIsVisible()}
                        onCheckedChange={(value) =>
                          column.toggleVisibility(!!value)
                        }
                      >
                        {label}
                      </DropdownMenuCheckboxItem>
                    );
                  })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}

      {/* Preset Filters Slot */}
      {(presetFilters || filtersSlot) && (
        <div className="flex flex-wrap gap-2">
          {presetFilters}
          {filtersSlot}
        </div>
      )}

      {/* Table */}
      <div className="relative">
        <div
          ref={tableContainerRef}
          className="overflow-x-auto rounded-md border"
        >
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    return (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {showSkeleton ? (
                Array.from({ length: pagination?.pageSize ?? 5 }).map(
                  (_, i) => (
                    <TableRow key={i}>
                      {columns.map((_, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-6 w-full" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ),
                )
              ) : table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <React.Fragment key={row.id}>
                    <TableRow
                      data-state={row.getIsSelected() && "selected"}
                      className={onRowClick ? "cursor-pointer" : undefined}
                      onClick={
                        onRowClick ? () => onRowClick(row.original) : undefined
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
                        <TableCell colSpan={columns.length} className="p-0">
                          {renderExpandedRow(row)}
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center"
                  >
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {loading && data.length > 0 && (
          <div className="bg-background/80 pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="text-muted-foreground text-sm">Loading…</div>
          </div>
        )}

        {/* Horizontal Scroll Indicator (Mobile) */}
        {showScrollIndicator && (
          <div className="pointer-events-none absolute top-0 right-0 flex h-full items-center pr-2 md:hidden">
            <div className="bg-background/80 flex items-center rounded-full p-1 shadow-lg backdrop-blur-sm">
              <ScrollIndicator className="text-muted-foreground h-4 w-4 animate-pulse" />
            </div>
          </div>
        )}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-2">
        <div className="text-muted-foreground flex-1 text-sm">
          {selectable ? (
            <span>
              {table.getFilteredSelectedRowModel().rows.length} of{" "}
              {table.getFilteredRowModel().rows.length} row(s) selected.
            </span>
          ) : (
            <span>{resultsLabel}</span>
          )}
        </div>
        <div className="flex items-center space-x-6 lg:space-x-8">
          <div
            className={cn(
              "flex items-center space-x-2",
              !canChangePageSize && "hidden",
            )}
          >
            <p className="text-sm font-medium">Rows per page</p>
            <Select
              value={`${table.getState().pagination.pageSize}`}
              onValueChange={(value) => {
                table.setPageSize(Number(value));
              }}
            >
              <SelectTrigger
                aria-label="Rows per page"
                className="h-8 w-[4.75rem] gap-1 px-2.5 py-0 shadow-none [&>svg]:size-3.5 [&>svg]:shrink-0"
              >
                <SelectValue
                  placeholder={table.getState().pagination.pageSize}
                />
              </SelectTrigger>
              <SelectContent side="top" align="end">
                {VALID_PAGE_SIZES.map((pageSize) => (
                  <SelectItem key={pageSize} value={`${pageSize}`}>
                    {pageSize}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex w-[100px] items-center justify-center text-sm font-medium">
            Page {pageIndex + 1} of {pageCount}
          </div>
          <div className="flex items-center space-x-2">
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
    </div>
  );
}

/**
 * Helper component for sortable column headers
 */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: {
  column: Column<TData, TValue>;
  title: string;
  className?: string;
}) {
  if (!column.getCanSort()) {
    return <div className={className}>{title}</div>;
  }

  return (
    <div className={cn("group flex items-center space-x-2", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="data-[state=open]:bg-accent -ml-3 h-8"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
      >
        <span>{title}</span>
        {column.getIsSorted() === "desc" ? (
          <ArrowDown className="ml-2 h-4 w-4" />
        ) : column.getIsSorted() === "asc" ? (
          <ArrowUp className="ml-2 h-4 w-4" />
        ) : (
          <ArrowUpDown className="ml-2 h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100" />
        )}
      </Button>
    </div>
  );
}
