"use no memo";
"use client";

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDown, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Badge, Card } from "@/components/design";
import type {
  SubmissionExportColumn,
  SubmissionExportRow,
  WorkflowFormOption,
} from "@/interface-adapters/queries/workflow-analytics.query";
import {
  SLA_BUCKET_LABELS,
  formatBusinessDaysCompact,
  formatRiyadhDateTime,
  type SlaBucket,
} from "@/lib/workflows/analytics";
import { ExportLinkButton, SeverityBadge } from "./shared";

const STATUS_OPTIONS = [
  "SUBMITTED",
  "IN_REVIEW",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "ON_HOLD",
  "CLOSED",
  "CANCELLED",
  "DRAFT",
];

const OUTCOME_OPTIONS = [
  "SUCCESSFUL",
  "SUCCESSFUL_WITH_ISSUES",
  "UNSUCCESSFUL",
  "REJECTED",
  "WITHDRAWN",
  "ABANDONED",
  "EXPIRED",
];

export function SubmissionsExportTab({
  rows,
  dynamicColumns,
  totalMatched,
  forms,
  range,
  selectedFormId,
  selectedStatus,
  selectedOutcome,
  selectedBucket,
  initialQuery,
}: {
  rows: SubmissionExportRow[];
  dynamicColumns: SubmissionExportColumn[];
  totalMatched: number;
  forms: WorkflowFormOption[];
  range: string;
  selectedFormId: string | null;
  selectedStatus: string;
  selectedOutcome: string;
  selectedBucket: SlaBucket | "all";
  initialQuery: string;
}) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchInput, setSearchInput] = useState(initialQuery);

  const navigateWith = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams({
      tab: "submissions",
      range,
    });
    if (selectedFormId) params.set("formId", selectedFormId);
    if (selectedStatus && selectedStatus !== "all") {
      params.set("status", selectedStatus);
    }
    if (selectedOutcome && selectedOutcome !== "all") {
      params.set("outcome", selectedOutcome);
    }
    if (selectedBucket && selectedBucket !== "all") {
      params.set("bucket", selectedBucket);
    }
    if (searchInput.trim()) params.set("q", searchInput.trim());

    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") params.delete(k);
      else params.set(k, v);
    }
    router.push(`/workflows/analytics?${params.toString()}`);
  };

  const buildExportHref = (
    type: "submissions" | "executive",
    format: "xlsx" | "csv",
  ) => {
    const params = new URLSearchParams({ type, format, range });
    if (selectedFormId) params.set("formId", selectedFormId);
    if (type === "submissions") {
      if (selectedStatus && selectedStatus !== "all") {
        params.set("status", selectedStatus);
      }
      if (selectedOutcome && selectedOutcome !== "all") {
        params.set("outcome", selectedOutcome);
      }
      if (selectedBucket && selectedBucket !== "all") {
        params.set("bucket", selectedBucket);
      }
      if (searchInput.trim()) params.set("q", searchInput.trim());
    }
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  // Preview up to 6 dynamic form columns in the UI table; all columns are included in XLSX/CSV
  const previewDynamicCols = dynamicColumns.slice(0, 6);

  const columns = useMemo<ColumnDef<SubmissionExportRow>[]>(() => {
    const base: ColumnDef<SubmissionExportRow>[] = [
      {
        accessorKey: "referenceNumber",
        header: "Reference #",
        cell: ({ row }) => (
          <Link
            href={`/workflows/requests/${row.original.requestId}`}
            className="font-mono text-xs font-semibold hover:underline"
          >
            {row.original.referenceNumber}
          </Link>
        ),
      },
      {
        accessorKey: "formName",
        header: "Form",
        cell: ({ getValue }) => (
          <span className="text-xs font-medium">{String(getValue())}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.status === "CLOSED"
                ? "success"
                : row.original.status === "CANCELLED"
                  ? "danger"
                  : row.original.status === "ON_HOLD"
                    ? "yellow"
                    : "purple"
            }
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "requesterName",
        header: "Requester",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.requesterName}</div>
            {row.original.requesterDepartment ? (
              <div className="text-muted-foreground text-[11px]">
                {row.original.requesterDepartment}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: "currentStepName",
        header: "Current Step",
        cell: ({ row }) => (
          <div className="text-xs">
            <div>{row.original.currentStepName || "—"}</div>
            {row.original.assignees ? (
              <div className="text-muted-foreground max-w-[180px] truncate text-[11px]">
                {row.original.assignees}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: "pendingBusinessDays",
        header: "Pending / Cycle",
        cell: ({ row }) =>
          row.original.pendingBusinessDays !== null ? (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold tabular-nums">
                {formatBusinessDaysCompact(row.original.pendingBusinessDays)}
              </span>
              {row.original.severity ? (
                <SeverityBadge severity={row.original.severity} />
              ) : null}
            </div>
          ) : row.original.cycleBusinessDays !== null ? (
            <span className="text-muted-foreground text-xs tabular-nums">
              Closed in{" "}
              {formatBusinessDaysCompact(row.original.cycleBusinessDays)}
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          ),
      },
      {
        accessorKey: "submittedAt",
        header: "Submitted",
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
            {formatRiyadhDateTime(
              row.original.submittedAt ?? row.original.createdAt,
            )}
          </span>
        ),
      },
    ];

    const dyn: ColumnDef<SubmissionExportRow>[] = previewDynamicCols.map(
      (col) => ({
        id: `dyn_${col.key}`,
        header: col.label,
        accessorFn: (r) => r.dynamicFields[col.key] ?? "",
        cell: ({ getValue }) => (
          <span className="block max-w-[180px] truncate text-xs">
            {String(getValue() || "—")}
          </span>
        ),
      }),
    );

    return [...base, ...dyn];
  }, [previewDynamicCols]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-body-md-medium text-ink">
              Workflow Submissions Data & Export Builder
            </h3>
            <p className="text-caption text-stone">
              Filter and export full submission records. Select a specific form
              to automatically include all of its custom form fields as columns.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportLinkButton
              href={buildExportHref("submissions", "xlsx")}
              label="Export Submissions (XLSX)"
              variant="primary"
            />
            <ExportLinkButton
              href={buildExportHref("submissions", "csv")}
              label="Export CSV"
            />
            <ExportLinkButton
              href={buildExportHref("executive", "xlsx")}
              label="Executive Multi-Sheet (XLSX)"
            />
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-t pt-3">
          <select
            value={selectedFormId ?? "all"}
            onChange={(e) => navigateWith({ formId: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by form"
          >
            <option value="all">All forms (core columns)</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.totalCount})
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => navigateWith({ status: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={selectedOutcome}
            onChange={(e) => navigateWith({ outcome: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by outcome"
          >
            <option value="all">All outcomes</option>
            {OUTCOME_OPTIONS.map((out) => (
              <option key={out} value={out}>
                {out}
              </option>
            ))}
          </select>

          <select
            value={selectedBucket}
            onChange={(e) => navigateWith({ bucket: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by SLA bucket"
          >
            <option value="all">All SLA buckets</option>
            <option value="1-3">{SLA_BUCKET_LABELS["1-3"]}</option>
            <option value="4-7">{SLA_BUCKET_LABELS["4-7"]}</option>
            <option value="7+">{SLA_BUCKET_LABELS["7+"]}</option>
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateWith({ q: searchInput });
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search reference or requester..."
              className="bg-background h-8 w-52 rounded-md border px-2.5 text-xs outline-none focus:ring-1"
            />
            <button
              type="submit"
              className="bg-muted hover:bg-muted/80 h-8 rounded-md border px-3 text-xs font-medium"
            >
              Apply
            </button>
          </form>
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            Showing <strong>{rows.length}</strong> of{" "}
            <strong>{totalMatched}</strong> matching submission
            {totalMatched === 1 ? "" : "s"}
            {dynamicColumns.length > 0 ? (
              <>
                {" "}
                ·{" "}
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {dynamicColumns.length} dynamic form field column
                  {dynamicColumns.length === 1 ? "" : "s"} included in export
                </span>
              </>
            ) : null}
          </span>
        </div>
      </Card>

      {/* Live Preview Table */}
      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-body-md text-ink">No matching submissions</p>
            <p className="text-caption text-stone mt-1">
              Try widening the date range or clearing filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr
                    key={hg.id}
                    className="text-muted-foreground bg-muted/30 border-b text-[11px] tracking-wider uppercase"
                  >
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-3.5 py-2.5 font-medium">
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="hover:text-foreground inline-flex items-center gap-1"
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        </button>
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3.5 py-2.5">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
