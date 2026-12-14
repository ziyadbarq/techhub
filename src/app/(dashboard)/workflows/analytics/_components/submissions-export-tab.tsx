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
import {
  ArrowUpDown,
  Bookmark,
  Columns3,
  FileSpreadsheet,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { ReportScheduleDialog } from "@/components/reports/report-schedule-dialog";
import { RequestPreviewDrawer } from "./request-preview-drawer";
import { ExportMenu, SeverityBadge } from "./shared";

const PRESET_PREFIX = "analytics:export:";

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

interface SavedExportPreset {
  id: string;
  name: string;
  filter: {
    range?: string;
    formId?: string;
    status?: string;
    outcome?: string;
    bucket?: string;
    q?: string;
    fields?: string[];
  };
}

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
  const [isPending, startTransition] = useTransition();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null);

  // Selected dynamic columns (default: all dynamic columns for the selected form)
  const [selectedFieldKeys, setSelectedFieldKeys] = useState<string[]>(() =>
    dynamicColumns.map((c) => c.key),
  );
  useEffect(() => {
    setSelectedFieldKeys(dynamicColumns.map((c) => c.key));
  }, [dynamicColumns]);

  // Saved export presets (backed by /api/workflow/saved-filters)
  const [presets, setPresets] = useState<SavedExportPreset[]>([]);
  const [presetName, setPresetName] = useState("");

  useEffect(() => {
    fetch("/api/workflow/saved-filters")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            filters?: Array<{
              id: string;
              name: string;
              filterJson: SavedExportPreset["filter"];
            }>;
          } | null,
        ) => {
          if (!data?.filters) return;
          const loaded = data.filters
            .filter((f) => f.name.startsWith(PRESET_PREFIX))
            .map((f) => ({
              id: f.id,
              name: f.name.slice(PRESET_PREFIX.length),
              filter: f.filterJson ?? {},
            }));
          setPresets(loaded);
        },
      )
      .catch(() => {});
  }, []);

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
    startTransition(() => {
      router.push(`/workflows/analytics?${params.toString()}`);
    });
  };

  const handleSavePreset = async () => {
    const trimmed = presetName.trim();
    if (!trimmed) {
      toast.error("Enter a preset name first");
      return;
    }
    const filter: SavedExportPreset["filter"] = {
      range,
      ...(selectedFormId ? { formId: selectedFormId } : {}),
      ...(selectedStatus !== "all" ? { status: selectedStatus } : {}),
      ...(selectedOutcome !== "all" ? { outcome: selectedOutcome } : {}),
      ...(selectedBucket !== "all" ? { bucket: selectedBucket } : {}),
      ...(searchInput.trim() ? { q: searchInput.trim() } : {}),
      ...(dynamicColumns.length > 0 &&
      selectedFieldKeys.length < dynamicColumns.length
        ? { fields: selectedFieldKeys }
        : {}),
    };

    try {
      const res = await fetch("/api/workflow/saved-filters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: `${PRESET_PREFIX}${trimmed}`,
          filter,
        }),
      });
      if (!res.ok) throw new Error("Failed to save preset");
      const saved = (await res.json()) as { id?: string };
      setPresets((prev) => [
        ...prev.filter((p) => p.name !== trimmed),
        { id: saved.id ?? trimmed, name: trimmed, filter },
      ]);
      setPresetName("");
      toast.success(`Saved preset "${trimmed}"`);
    } catch {
      toast.error("Could not save export preset");
    }
  };

  const handleDeletePreset = async (preset: SavedExportPreset) => {
    try {
      const res = await fetch(
        `/api/workflow/saved-filters/${encodeURIComponent(preset.id)}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Failed to delete preset");
      setPresets((prev) => prev.filter((p) => p.id !== preset.id));
      toast.success(`Deleted preset "${preset.name}"`);
    } catch {
      toast.error("Could not delete preset");
    }
  };

  const applyPreset = (preset: SavedExportPreset) => {
    const f = preset.filter;
    const params = new URLSearchParams({
      tab: "submissions",
      range: f.range ?? range,
    });
    if (f.formId) params.set("formId", f.formId);
    if (f.status) params.set("status", f.status);
    if (f.outcome) params.set("outcome", f.outcome);
    if (f.bucket) params.set("bucket", f.bucket);
    if (f.q) {
      params.set("q", f.q);
      setSearchInput(f.q);
    } else {
      setSearchInput("");
    }
    if (f.fields && f.fields.length > 0) {
      setSelectedFieldKeys(f.fields);
    }
    startTransition(() => {
      router.push(`/workflows/analytics?${params.toString()}`);
    });
  };

  const toggleFieldKey = (key: string) => {
    setSelectedFieldKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const isSubsetFields =
    dynamicColumns.length > 0 &&
    selectedFieldKeys.length > 0 &&
    selectedFieldKeys.length < dynamicColumns.length;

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
      if (isSubsetFields) params.set("fields", selectedFieldKeys.join(","));
    }
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  const activeDynamicCols = useMemo(
    () => dynamicColumns.filter((c) => selectedFieldKeys.includes(c.key)),
    [dynamicColumns, selectedFieldKeys],
  );
  // Preview up to 6 selected dynamic columns in the UI table; all selected columns are included in XLSX/CSV
  const previewDynamicCols = activeDynamicCols.slice(0, 6);

  const columns = useMemo<ColumnDef<SubmissionExportRow>[]>(() => {
    const base: ColumnDef<SubmissionExportRow>[] = [
      {
        accessorKey: "referenceNumber",
        header: "Reference #",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setPreviewRequestId(row.original.requestId)}
            className="font-mono text-xs font-semibold hover:underline"
          >
            {row.original.referenceNumber}
          </button>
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
            variant={
              row.original.status === "CLOSED"
                ? "success"
                : row.original.status === "CANCELLED"
                  ? "danger"
                  : row.original.status === "ON_HOLD"
                    ? "warning"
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

  const hasActiveFilters =
    Boolean(selectedFormId) ||
    selectedStatus !== "all" ||
    selectedOutcome !== "all" ||
    selectedBucket !== "all" ||
    Boolean(initialQuery);

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-foreground text-sm font-medium">
              Workflow Submissions Data & Export Builder
            </h3>
            <p className="text-muted-foreground text-xs">
              Filter and export full submission records. Select a specific form
              to choose custom form fields as columns.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isPending ? (
              <LoaderCircle className="text-muted-foreground h-4 w-4 animate-spin" />
            ) : null}

            {/* Dynamic Form Field Column Picker */}
            {dynamicColumns.length > 0 ? (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="bg-card hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors"
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    Fields ({selectedFieldKeys.length}/{dynamicColumns.length})
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                    <span>Form field columns</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFieldKeys(
                          selectedFieldKeys.length === dynamicColumns.length
                            ? []
                            : dynamicColumns.map((c) => c.key),
                        )
                      }
                      className="text-muted-foreground hover:text-foreground font-normal underline"
                    >
                      {selectedFieldKeys.length === dynamicColumns.length
                        ? "Clear all"
                        : "Select all"}
                    </button>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {dynamicColumns.map((col) => (
                      <label
                        key={col.key}
                        className="hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded px-1.5 py-1"
                      >
                        <input
                          type="checkbox"
                          checked={selectedFieldKeys.includes(col.key)}
                          onChange={() => toggleFieldKey(col.key)}
                        />
                        <span className="truncate">{col.label}</span>
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            ) : null}

            {/* Saved Presets Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="bg-card hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Presets{presets.length > 0 ? ` (${presets.length})` : ""}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3 p-3">
                <div className="text-xs font-semibold">
                  Saved export presets
                </div>
                {presets.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    No saved presets yet. Save your current filters below.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {presets.map((p) => (
                      <div
                        key={p.id}
                        className="hover:bg-muted/50 flex items-center justify-between gap-2 rounded px-2 py-1 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => applyPreset(p)}
                          className="truncate text-left font-medium hover:underline"
                        >
                          {p.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(p)}
                          aria-label={`Delete preset ${p.name}`}
                          className="text-muted-foreground hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5 border-t pt-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name..."
                    className="bg-background h-7 flex-1 rounded border px-2 text-xs outline-none focus:ring-1"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="bg-foreground text-background h-7 rounded px-2.5 text-xs font-medium hover:opacity-90"
                  >
                    Save
                  </button>
                </div>
              </PopoverContent>
            </Popover>

            <ExportMenu
              label="Export"
              variant="primary"
              options={[
                {
                  label: "Submissions (XLSX)",
                  description:
                    activeDynamicCols.length > 0
                      ? `Includes ${activeDynamicCols.length} selected form fields`
                      : "All matching submission rows",
                  href: buildExportHref("submissions", "xlsx"),
                },
                {
                  label: "Submissions (CSV)",
                  description: "UTF-8 CSV for spreadsheets & BI tools",
                  href: buildExportHref("submissions", "csv"),
                },
                {
                  label: "Executive Multi-Sheet (XLSX)",
                  description:
                    "Overview, Bottlenecks, Pending, Approvers, Depts",
                  href: buildExportHref("executive", "xlsx"),
                },
              ]}
            />
            <ReportScheduleDialog
              reportId="workflow-form-submissions"
              reportName={(() => {
                const name = forms.find((f) => f.id === selectedFormId)?.name;
                return name
                  ? `${name} Submissions`
                  : "All Workflow Form Submissions";
              })()}
              currentFilters={{
                range,
                ...(selectedFormId ? { formId: selectedFormId } : {}),
                ...(selectedStatus !== "all" ? { status: selectedStatus } : {}),
                ...(selectedBucket !== "all" ? { bucket: selectedBucket } : {}),
                ...(isSubsetFields
                  ? { fields: selectedFieldKeys.join(",") }
                  : {}),
              }}
            />
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-t pt-3">
          <select
            value={selectedFormId ?? "all"}
            disabled={isPending}
            onChange={(e) => navigateWith({ formId: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs disabled:opacity-60"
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
            disabled={isPending}
            onChange={(e) => navigateWith({ status: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs disabled:opacity-60"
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
            disabled={isPending}
            onChange={(e) => navigateWith({ outcome: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs disabled:opacity-60"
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
            disabled={isPending}
            onChange={(e) => navigateWith({ bucket: e.target.value })}
            className="bg-background h-8 rounded-md border px-2.5 text-xs disabled:opacity-60"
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
              disabled={isPending}
              className="bg-muted hover:bg-muted/80 h-8 rounded-md border px-3 text-xs font-medium disabled:opacity-60"
            >
              Apply
            </button>
          </form>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                navigateWith({
                  formId: null,
                  status: null,
                  outcome: null,
                  bucket: null,
                  q: null,
                });
              }}
              className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2"
            >
              Reset filters
            </button>
          ) : null}
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            Showing <strong>{rows.length}</strong> of{" "}
            <strong>{totalMatched}</strong> matching submission
            {totalMatched === 1 ? "" : "s"}
            {activeDynamicCols.length > 0 ? (
              <>
                {" "}
                ·{" "}
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {activeDynamicCols.length} dynamic form field column
                  {activeDynamicCols.length === 1 ? "" : "s"} selected for
                  export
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
            <p className="text-foreground text-sm">No matching submissions</p>
            <p className="text-muted-foreground mt-1 text-xs">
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

      <RequestPreviewDrawer
        requestId={previewRequestId}
        onClose={() => setPreviewRequestId(null)}
      />
    </div>
  );
}
