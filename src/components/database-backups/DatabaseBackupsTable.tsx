"use client";
"use no memo";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
  NumericCell,
  TableToolbar,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TableFilterSelect } from "@/components/ui/table-filter-select";
import { TableSearch } from "@/components/ui/table-search";
import { useTableFilters } from "@/hooks/use-table-filters";
import { cn } from "@/lib/utils";
import type { DatabaseBackupDto } from "@/interface-adapters/dtos/database-backup.dto";

import { BackupStatusBadge } from "./BackupStatusBadge";
import { BackupActionsMenu } from "./BackupActionsMenu";

interface Props {
  backups: DatabaseBackupDto[];
  onDownload: (backup: DatabaseBackupDto) => void;
  onRestore: (backup: DatabaseBackupDto) => void;
  onDelete: (backup: DatabaseBackupDto) => void;
  disableMutations?: boolean;
}

const STATUS_OPTIONS = [
  { value: "SUCCESS", label: "Success" },
  { value: "RUNNING", label: "In Progress" },
  { value: "FAILED", label: "Failed" },
];

function formatBytes(bytes: number): string {
  if (!bytes || Number.isNaN(bytes)) return "—";
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    sizes.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / 1024 ** i;
  return `${value.toFixed(1)} ${sizes[i]}`;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}m ${remaining}s`;
}

function formatStage(stage?: string | null): string {
  if (!stage) return "—";
  return stage
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function DatabaseBackupsTable({
  backups,
  onDelete,
  onDownload,
  onRestore,
  disableMutations = false,
}: Props) {
  const filters = useTableFilters({
    initialFilters: { status: "all" },
    searchConfig: { debounceMs: 200 },
  });

  const filteredData = React.useMemo(() => {
    const term = filters.debouncedSearchTerm.toLowerCase();
    return backups.filter((b) => {
      if (filters.filters.status !== "all") {
        const normalized = b.status === "PENDING" ? "RUNNING" : b.status;
        if (normalized !== filters.filters.status) return false;
      }
      if (!term) return true;
      return [
        b.filename,
        b.stage ?? "",
        b.currentStep ?? "",
        b.errorMessage ?? "",
        b.notes ?? "",
        b.status,
      ].some((v) => v.toLowerCase().includes(term));
    });
  }, [backups, filters.debouncedSearchTerm, filters.filters.status]);

  const columns: ColumnDef<DatabaseBackupDto>[] = [
    {
      accessorKey: "filename",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Filename" />
      ),
      cell: ({ row }) => (
        <CopyableCodeCell value={row.original.filename} label="filename" />
      ),
      meta: { label: "Filename" },
    },
    {
      id: "progress",
      header: "Progress",
      cell: ({ row }) => {
        const backup = row.original;
        return (
          <div className="min-w-[160px] space-y-1">
            <Progress
              value={Math.min(100, Math.max(0, backup.percentage ?? 0))}
            />
            <div className="text-muted-foreground flex items-center justify-between text-xs tabular-nums">
              <span>{formatStage(backup.stage)}</span>
              <span>{Math.round(backup.percentage ?? 0)}%</span>
            </div>
            {backup.currentStep && (
              <div
                className="text-muted-foreground truncate text-xs"
                title={backup.currentStep}
              >
                {backup.currentStep}
              </div>
            )}
          </div>
        );
      },
      meta: { label: "Progress" },
    },
    {
      accessorKey: "fileSize",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Size" align="right" />
      ),
      cell: ({ row }) => (
        <NumericCell value={formatBytes(row.original.fileSize)} />
      ),
      meta: { label: "Size" },
    },
    {
      accessorKey: "durationSeconds",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Duration" align="right" />
      ),
      cell: ({ row }) => (
        <NumericCell value={formatDuration(row.original.durationSeconds)} />
      ),
      meta: { label: "Duration" },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => (
        <DateCell value={row.original.createdAt} includeTime />
      ),
      meta: { label: "Created" },
    },
    {
      id: "notes",
      header: "Notes / Errors",
      cell: ({ row }) => {
        const backup = row.original;
        return (
          <div
            className={cn(
              "line-clamp-2 max-w-[220px] text-sm break-all",
              backup.errorMessage
                ? "text-destructive"
                : "text-muted-foreground",
            )}
            title={backup.errorMessage || backup.notes || undefined}
          >
            {backup.errorMessage || backup.notes || "—"}
          </div>
        );
      },
      meta: { label: "Notes / Errors" },
    },
    {
      id: "integrity",
      header: "Integrity",
      cell: ({ row }) => {
        const backup = row.original;
        return (
          <div className="flex max-w-[240px] flex-col gap-1">
            {backup.checksum && (
              <CopyableCodeCell
                value={backup.checksum}
                label="SHA-256 checksum"
                className="max-w-[140px]"
              />
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-xs">
                DB: {backup.dbSchemaVersion ?? "unknown"}
              </Badge>
              <Badge variant="outline" className="text-xs">
                Code: {backup.codeSchemaVersion ?? "unknown"}
              </Badge>
              {backup.schemaDrift ? (
                <Badge variant="destructive" className="text-xs">
                  Drift detected
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-xs">
                  In sync
                </Badge>
              )}
            </div>
            {backup.verificationStatus && (
              <div className="text-muted-foreground text-xs">
                Verify: {backup.verificationStatus}
                {backup.verificationError
                  ? ` (${backup.verificationError})`
                  : ""}
              </div>
            )}
          </div>
        );
      },
      meta: { label: "Integrity" },
    },
    {
      accessorKey: "status",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      cell: ({ row }) => <BackupStatusBadge status={row.original.status} />,
      meta: { label: "Status" },
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <BackupActionsMenu
            backup={row.original}
            onDownload={onDownload}
            onRestore={onRestore}
            onDelete={onDelete}
            disableMutations={disableMutations}
          />
        </div>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={filteredData}
      showColumnToggle
      initialColumnVisibility={{ integrity: false }}
      hasActiveFilters={filters.hasActiveFilters}
      onResetFilters={filters.clearFilters}
      emptyMessage="No backups found. Create your first backup to get started."
      toolbarSlot={
        <TableToolbar
          hasActiveFilters={filters.hasActiveFilters}
          onResetFilters={filters.clearFilters}
        >
          <TableSearch
            value={filters.searchTerm}
            onChange={filters.setSearchTerm}
            placeholder="Search by filename, status or notes..."
          />
          <TableFilterSelect
            value={filters.filters.status}
            onChange={(v) => filters.setFilter("status", v)}
            options={STATUS_OPTIONS}
            placeholder="Status"
            allLabel="All statuses"
          />
        </TableToolbar>
      }
    />
  );
}
