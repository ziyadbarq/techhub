/**
 * Audit Log Table Component
 *
 * Server-paginated data table for audit logs using TanStack Table.
 * Features: expandable rows (click row or chevron), copyable entity IDs,
 * centralized date/status cells, and CSV export.
 */

"use client";
"use no memo";

import * as React from "react";
import { type ColumnDef, type PaginationState } from "@tanstack/react-table";
import { ChevronDown, ChevronRight, Download } from "lucide-react";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
  EntityTitleCell,
} from "@/components/ui/data-table";
import { useColumnVisibilityEnhanced } from "@/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableSearch } from "@/components/ui/table-search";
import type { AuditLogDTO } from "@/interface-adapters/presenters/audit-log.presenter";
import { AuditLogDetails } from "./audit-log-details";

interface AuditLogTableProps {
  data: AuditLogDTO[];
  loading?: boolean;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onPaginationChange: (pagination: PaginationState) => void;
  onExport: () => void;
  isExporting?: boolean;
}

function getActionBadge(action: string) {
  const upper = action.toUpperCase();
  if (upper.includes("CREATE")) {
    return (
      <Badge variant="default" className="bg-success text-white">
        {action}
      </Badge>
    );
  }
  if (upper.includes("UPDATE")) {
    return <Badge variant="default">{action}</Badge>;
  }
  if (upper.includes("DELETE")) {
    return (
      <Badge variant="default" className="bg-destructive text-white">
        {action}
      </Badge>
    );
  }
  return <Badge variant="outline">{action}</Badge>;
}

export function AuditLogTable({
  data,
  loading = false,
  totalPages,
  currentPage,
  pageSize,
  searchTerm,
  onSearchChange,
  onPaginationChange,
  onExport,
  isExporting = false,
}: AuditLogTableProps) {
  const [expandedRows, setExpandedRows] = React.useState<Set<string>>(
    new Set(),
  );

  const toggleRowExpansion = (id: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const columns: ColumnDef<AuditLogDTO>[] = [
    {
      id: "expander",
      header: () => null,
      cell: ({ row }) => {
        const isExpanded = expandedRows.has(row.original.id);
        return (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => toggleRowExpansion(row.original.id)}
            className="h-6 w-6"
            aria-label={isExpanded ? "Collapse row" : "Expand row"}
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </Button>
        );
      },
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Date & Time" />
      ),
      cell: ({ row }) => (
        <DateCell value={row.original.createdAt} includeTime />
      ),
      meta: { label: "Date & Time" },
    },
    {
      accessorKey: "userId",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="User" />
      ),
      cell: ({ row }) => {
        const { userId, userName } = row.original;
        if (!userId) {
          return <span className="text-muted-foreground text-sm">System</span>;
        }
        return (
          <EntityTitleCell
            title={userName || userId}
            subtitle={userName ? userId : undefined}
            monoSubtitle
          />
        );
      },
      meta: { label: "User", hiddenByDefault: true },
    },
    {
      accessorKey: "action",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Action" />
      ),
      cell: ({ row }) => getActionBadge(row.original.action),
      meta: { label: "Action" },
    },
    {
      accessorKey: "entityType",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Entity Type" />
      ),
      cell: ({ row }) => (
        <Badge variant="secondary">{row.original.entityType}</Badge>
      ),
      meta: { label: "Entity Type" },
    },
    {
      accessorKey: "entityId",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Entity ID" />
      ),
      cell: ({ row }) => (
        <CopyableCodeCell
          value={row.original.entityId}
          label="entity ID"
          className="max-w-[160px]"
        />
      ),
      meta: { label: "Entity ID", hiddenByDefault: true },
    },
  ];

  const { visibility, onVisibilityChange } =
    useColumnVisibilityEnhanced<AuditLogDTO>({
      storageKey: "audit-log-table-columns",
      columns,
    });

  return (
    <DataTable
      initialColumnVisibility={visibility}
      onColumnVisibilityChange={onVisibilityChange}
      columns={columns}
      data={data}
      loading={loading}
      searchable={false}
      toolbarSlot={
        <TableSearch
          value={searchTerm}
          onChange={onSearchChange}
          placeholder="Search actions, entities, IDs, or IP..."
          loading={loading}
        />
      }
      showColumnToggle
      emptyMessage="No audit logs found."
      onRowClick={(log) => toggleRowExpansion(log.id)}
      pagination={{
        pageSize,
        pageIndex: currentPage - 1,
        pageCount: totalPages,
        onPaginationChange,
        manualPagination: true,
      }}
      toolbarActions={
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          disabled={isExporting || data.length === 0}
        >
          <Download className="mr-2 h-4 w-4" />
          {isExporting ? "Exporting..." : "Export CSV"}
        </Button>
      }
      renderExpandedRow={(row) => {
        if (!expandedRows.has(row.original.id)) {
          return null;
        }
        return <AuditLogDetails log={row.original} />;
      }}
    />
  );
}
