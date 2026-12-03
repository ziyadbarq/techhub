"use client";

/**
 * Search and pages for lists drawn as plain tables (not DataTable).
 *
 * The same search as DataTable: a row matches when every word typed
 * appears somewhere in its text, ignoring case and accents. Pages of 25,
 * with "Showing 1–25 of 140" and Previous / Next.
 *
 * - Client lists: `useListControls(rows, { text })`, then
 *   `<ListSearchInput>` above the table and `<ListFooter>` under it.
 * - Server-rendered lists: `<SearchableRows>` takes each row already drawn
 *   (a `<tr>`) with its text, so the page can stay a server component.
 */

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { matchesSearch, rowSearchText, searchTerms } from "./data-table-search";

export const LIST_PAGE_SIZE = 25;

export interface ListControls<T> {
  query: string;
  setQuery: (query: string) => void;
  /** The rows to draw: this page of the matches. */
  pageRows: T[];
  /** Rows matching the search (all rows when there is none). */
  matchCount: number;
  total: number;
  page: number;
  pageCount: number;
  setPage: (page: number) => void;
  pageSize: number;
  isSearching: boolean;
}

export function useListControls<T>(
  rows: readonly T[],
  options: {
    /** The row's searchable text; the row itself (all its text) by default. */
    text?: (row: T) => unknown;
    pageSize?: number;
  } = {},
): ListControls<T> {
  const { text, pageSize = LIST_PAGE_SIZE } = options;
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);

  const indexed = useMemo(
    () =>
      rows.map((row) => ({ row, text: rowSearchText(text ? text(row) : row) })),
    [rows, text],
  );
  const isSearching = searchTerms(query).length > 0;
  const matches = useMemo(() => {
    const terms = searchTerms(query);
    return terms.length === 0
      ? indexed
      : indexed.filter((entry) => matchesSearch(entry.text, terms));
  }, [indexed, query]);

  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  // A search or a shorter list never leaves the page past the end.
  const current = Math.min(page, pageCount - 1);
  const pageRows = matches
    .slice(current * pageSize, current * pageSize + pageSize)
    .map((entry) => entry.row);

  return {
    query,
    setQuery: (next) => {
      setQueryState(next);
      setPage(0);
    },
    pageRows,
    matchCount: matches.length,
    total: rows.length,
    page: current,
    pageCount,
    setPage,
    pageSize,
    isSearching,
  };
}

export function ListSearchInput({
  controls,
  placeholder = "Search…",
  className,
}: {
  controls: Pick<ListControls<unknown>, "query" | "setQuery">;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full sm:max-w-sm", className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
      <Input
        type="search"
        value={controls.query}
        onChange={(event) => controls.setQuery(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pl-9"
      />
    </div>
  );
}

/** "Showing 1–25 of 140" and Previous / Next when there is more than a page. */
export function ListFooter({
  controls,
  className,
}: {
  controls: Omit<ListControls<unknown>, "pageRows" | "setQuery" | "query">;
  className?: string;
}) {
  const { matchCount, total, page, pageCount, pageSize, setPage, isSearching } =
    controls;
  if (total === 0) return null;
  const from = matchCount === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(matchCount, (page + 1) * pageSize);
  const label =
    matchCount === 0
      ? `No matches in ${total}`
      : `Showing ${from}–${to} of ${matchCount}${isSearching ? ` (filtered from ${total})` : ""}`;

  return (
    <div
      className={cn(
        "text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-sm",
        className,
      )}
    >
      <span aria-live="polite">{label}</span>
      {pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page - 1)}
            disabled={page === 0}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <span className="tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page + 1)}
            disabled={page >= pageCount - 1}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

export interface SearchableRow {
  key: string;
  /** Everything the row shows, as text, for the search. */
  text: string;
  /** The row, a `<tr>`. */
  row: ReactNode;
}

/**
 * A server-rendered table with search and pages: the page draws its rows
 * and header, this shows the ones that match, a page at a time.
 */
export function SearchableRows({
  rows,
  head,
  colSpan,
  placeholder,
  emptyText = "Nothing here yet.",
  frameClassName,
  tableClassName,
  cellClassName = "px-5 py-10 text-center",
}: {
  rows: SearchableRow[];
  head: ReactNode;
  colSpan: number;
  placeholder?: string;
  emptyText?: ReactNode;
  /** The box around the table (border, card…). */
  frameClassName?: string;
  tableClassName?: string;
  /** The cell that says there is nothing to show. */
  cellClassName?: string;
}) {
  const controls = useListControls(rows, { text: textOf });
  return (
    <div className="space-y-3">
      {rows.length > 0 ? (
        <ListSearchInput controls={controls} placeholder={placeholder} />
      ) : null}
      <div className={frameClassName}>
        <div className="overflow-x-auto">
          <table className={tableClassName}>
            {head}
            <tbody>
              {controls.pageRows.map((entry) => (
                <Fragment key={entry.key}>{entry.row}</Fragment>
              ))}
              {controls.pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={colSpan}
                    // Joined, not merged: tailwind-merge takes the design
                    // system's type sizes (text-body-md) for colours.
                    className={`text-muted-foreground ${cellClassName}`}
                  >
                    {rows.length === 0 ? emptyText : "No matches."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
      <ListFooter controls={controls} />
    </div>
  );
}

const textOf = (row: SearchableRow) => row.text;
