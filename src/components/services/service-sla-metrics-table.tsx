/**
 * Service SLA Metrics Table Component
 *
 * Displays SLA metric history for a service using DataTable.
 */

"use client";
"use no memo";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { BarChart3 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableColumnHeader,
  NumericCell,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils/date-format";
import { ServiceSlaBadge } from "./service-sla-badge";
import type { ServiceSlaMetricDTO } from "@/interface-adapters/presenters/service.presenter";

interface ServiceSlaMetricsTableProps {
  metrics: ServiceSlaMetricDTO[];
}

function formatMetricType(type: string) {
  return type
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

function formatValue(value: number, metricType: string) {
  switch (metricType) {
    case "UPTIME":
    case "ERROR_RATE":
      return `${value.toFixed(3)}%`;
    case "RESPONSE_TIME":
      return `${value}ms`;
    case "THROUGHPUT":
      return `${value} req/s`;
    case "RESOLUTION_TIME":
      return `${value}min`;
    default:
      return value.toString();
  }
}

function getCompliancePercentageColor(percentage: number) {
  if (percentage >= 95) return "text-success";
  if (percentage >= 80) return "text-warning";
  return "text-destructive";
}

const columns: ColumnDef<ServiceSlaMetricDTO>[] = [
  {
    accessorKey: "periodStart",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Period" />
    ),
    cell: ({ row }) => (
      <span className="text-xs whitespace-nowrap tabular-nums">
        {formatDate(row.original.periodStart)} —{" "}
        {formatDate(row.original.periodEnd)}
      </span>
    ),
    meta: { label: "Period" },
  },
  {
    accessorKey: "metricType",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Metric Type" />
    ),
    cell: ({ row }) => (
      <Badge variant="outline">
        {formatMetricType(row.original.metricType)}
      </Badge>
    ),
    meta: { label: "Metric Type" },
  },
  {
    accessorKey: "targetValue",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Target" align="right" />
    ),
    cell: ({ row }) => (
      <NumericCell
        value={formatValue(row.original.targetValue, row.original.metricType)}
        className="font-mono"
      />
    ),
    meta: { label: "Target" },
  },
  {
    accessorKey: "actualValue",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Actual" align="right" />
    ),
    cell: ({ row }) => (
      <NumericCell
        value={formatValue(row.original.actualValue, row.original.metricType)}
        className="font-mono"
      />
    ),
    meta: { label: "Actual" },
  },
  {
    accessorKey: "compliancePercentage",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Compliance" align="right" />
    ),
    cell: ({ row }) => (
      <div
        className={`text-right text-sm font-semibold tabular-nums ${getCompliancePercentageColor(
          row.original.compliancePercentage,
        )}`}
      >
        {row.original.compliancePercentage.toFixed(1)}%
      </div>
    ),
    meta: { label: "Compliance" },
  },
  {
    accessorKey: "complianceStatus",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
    cell: ({ row }) => (
      <ServiceSlaBadge
        status={row.original.complianceStatus}
        showIcon={false}
      />
    ),
    meta: { label: "Status" },
  },
  {
    accessorKey: "incidentCount",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Incidents" align="right" />
    ),
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.incidentCount > 0 ? (
          <Badge variant="destructive">{row.original.incidentCount}</Badge>
        ) : (
          <span className="text-muted-foreground text-sm">0</span>
        )}
      </div>
    ),
    meta: { label: "Incidents" },
  },
  {
    accessorKey: "breachDuration",
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title="Breach Duration"
        align="right"
      />
    ),
    cell: ({ row }) =>
      row.original.breachDuration !== null ? (
        <div className="text-destructive text-right text-sm tabular-nums">
          {row.original.breachDuration}min
        </div>
      ) : (
        <NumericCell value={null} />
      ),
    meta: { label: "Breach Duration" },
  },
  {
    accessorKey: "notes",
    header: "Notes",
    cell: ({ row }) =>
      row.original.notes ? (
        <span
          className="text-muted-foreground block max-w-xs truncate text-xs"
          title={row.original.notes}
        >
          {row.original.notes}
        </span>
      ) : (
        <span className="text-muted-foreground text-sm">—</span>
      ),
    meta: { label: "Notes" },
  },
];

export function ServiceSlaMetricsTable({
  metrics,
}: ServiceSlaMetricsTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          SLA Metrics History ({metrics.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={metrics}
          showColumnToggle
          hidePaginationIfSinglePage
          searchPlaceholder="Search SLA metrics..."
          emptyMessage="No SLA metric records found."
        />
      </CardContent>
    </Card>
  );
}
