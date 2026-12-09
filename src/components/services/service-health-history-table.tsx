/**
 * Service Health History Table Component
 *
 * Displays health status change history for a service using DataTable.
 */

"use client";
"use no memo";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableColumnHeader,
  DateCell,
  NumericCell,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { ServiceHealthBadge } from "./service-health-badge";
import type { ServiceHealthHistoryDTO } from "@/interface-adapters/presenters/service.presenter";

interface ServiceHealthHistoryTableProps {
  histories: ServiceHealthHistoryDTO[];
}

function getStatusChangeBadge(isImprovement: boolean, isDegradation: boolean) {
  if (isImprovement) {
    return (
      <Badge variant="outline" className="bg-success/10 text-success">
        Improved
      </Badge>
    );
  }
  if (isDegradation) {
    return (
      <Badge variant="outline" className="bg-destructive/10 text-destructive">
        Degraded
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="bg-muted">
      No Change
    </Badge>
  );
}

const columns: ColumnDef<ServiceHealthHistoryDTO>[] = [
  {
    accessorKey: "checkTimestamp",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Timestamp" />
    ),
    cell: ({ row }) => (
      <DateCell value={row.original.checkTimestamp} includeTime />
    ),
    meta: { label: "Timestamp" },
  },
  {
    accessorKey: "previousStatus",
    header: "Previous Status",
    cell: ({ row }) => (
      <ServiceHealthBadge
        status={row.original.previousStatus}
        showIcon={false}
      />
    ),
    meta: { label: "Previous Status" },
  },
  {
    accessorKey: "newStatus",
    header: "New Status",
    cell: ({ row }) => (
      <ServiceHealthBadge status={row.original.newStatus} showIcon={false} />
    ),
    meta: { label: "New Status" },
  },
  {
    id: "change",
    header: "Change",
    cell: ({ row }) =>
      getStatusChangeBadge(
        row.original.isImprovement,
        row.original.isDegradation,
      ),
    meta: { label: "Change" },
  },
  {
    accessorKey: "responseTime",
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title="Response Time"
        align="right"
      />
    ),
    cell: ({ row }) => (
      <NumericCell
        value={
          row.original.responseTime !== null
            ? `${row.original.responseTime}ms`
            : null
        }
        className="font-mono"
      />
    ),
    meta: { label: "Response Time" },
  },
  {
    accessorKey: "statusCode",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status Code" />
    ),
    cell: ({ row }) =>
      row.original.statusCode !== null ? (
        <Badge
          variant={
            row.original.statusCode >= 200 && row.original.statusCode < 300
              ? "outline"
              : "destructive"
          }
        >
          {row.original.statusCode}
        </Badge>
      ) : (
        <span className="text-muted-foreground text-sm">—</span>
      ),
    meta: { label: "Status Code" },
  },
  {
    accessorKey: "checkDuration",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Duration" align="right" />
    ),
    cell: ({ row }) => (
      <NumericCell
        value={
          row.original.checkDuration !== null
            ? `${row.original.checkDuration}ms`
            : null
        }
        className="font-mono"
      />
    ),
    meta: { label: "Duration" },
  },
  {
    accessorKey: "triggeredBy",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Triggered By" />
    ),
    cell: ({ row }) => (
      <span className="text-sm">{row.original.triggeredBy || "Automated"}</span>
    ),
    meta: { label: "Triggered By" },
  },
  {
    accessorKey: "errorMessage",
    header: "Error",
    cell: ({ row }) =>
      row.original.errorMessage ? (
        <span
          className="text-destructive block max-w-xs truncate text-xs"
          title={row.original.errorMessage}
        >
          {row.original.errorMessage}
        </span>
      ) : (
        <span className="text-muted-foreground text-sm">—</span>
      ),
    meta: { label: "Error" },
  },
];

export function ServiceHealthHistoryTable({
  histories,
}: ServiceHealthHistoryTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5" />
          Health History ({histories.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={histories}
          showColumnToggle
          hidePaginationIfSinglePage
          searchPlaceholder="Search health history..."
          emptyMessage="No health history records found."
        />
      </CardContent>
    </Card>
  );
}
