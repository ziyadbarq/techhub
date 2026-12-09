"use client";
"use no memo";

import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, DataTableColumnHeader } from "@/components/ui/data-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Cloud } from "lucide-react";
import { getOciResourceInventoryReportAction } from "@/interface-adapters/controllers/reports.controller";
import { toast } from "sonner";
import { arrayToCSV, downloadCSV } from "@/lib/csv-export";
import { formatDateISO } from "@/lib/utils/date-format";

interface OciResourceItem {
  [key: string]: string | number | boolean | null | undefined;
  ciName: string;
  ciClassName: string;
  environment: string;
  criticality: string;
  lifecycleState: string;
  region: string | null;
  compartment: string | null;
  lastSyncedAt: string | null;
}

interface ReportData {
  items: OciResourceItem[];
  totalResources: number;
  byType: Array<{ type: string; count: number }>;
  byRegion: Array<{ region: string; count: number }>;
  byLifecycleState: Array<{ state: string; count: number }>;
}

export function OciResourceInventoryReport() {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        setError(null);
        const result = await getOciResourceInventoryReportAction();
        if (result.success) {
          setData(result.data);
        } else {
          setData(null);
          setError(
            result.error ?? "Unable to load OCI resource inventory report.",
          );
        }
      } catch {
        toast.error("Failed to load OCI resource inventory report");
        setData(null);
        setError("Failed to load OCI resource inventory report.");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handleExport = () => {
    if (!data) return;
    const csv = arrayToCSV(data.items, [
      { key: "ciName", label: "Resource Name" },
      { key: "ciClassName", label: "Type" },
      { key: "environment", label: "Environment" },
      { key: "criticality", label: "Criticality" },
      { key: "lifecycleState", label: "Lifecycle State" },
      { key: "region", label: "Region" },
      { key: "compartment", label: "Compartment" },
      { key: "lastSyncedAt", label: "Last Synced" },
    ]);
    downloadCSV(csv, `oci-resource-inventory-${formatDateISO(new Date())}.csv`);
    toast.success("Report exported successfully");
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>OCI Resource Inventory</CardTitle>
          <CardDescription>Loading report...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-cyan-500" />
            OCI Resource Inventory
          </CardTitle>
          <CardDescription className="text-destructive">
            {error}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-cyan-500" />
              OCI Resource Inventory
            </CardTitle>
            <CardDescription>
              Cloud resources synced from Oracle Cloud Infrastructure
            </CardDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>
        {data && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              <div className="rounded-md bg-cyan-50 p-2 text-center dark:bg-cyan-950">
                <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                  {data.totalResources}
                </div>
                <div className="text-muted-foreground text-xs">
                  Total Resources
                </div>
              </div>
              {data.byType.slice(0, 3).map((t) => (
                <div
                  key={t.type}
                  className="rounded-md bg-slate-50 p-2 text-center dark:bg-slate-900"
                >
                  <div className="font-semibold">{t.count}</div>
                  <div className="text-muted-foreground truncate text-xs">
                    {t.type}
                  </div>
                </div>
              ))}
            </div>
            {data.byRegion.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="text-muted-foreground font-medium">
                  Regions:
                </span>
                {data.byRegion.map((r) => (
                  <span
                    key={r.region}
                    className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800"
                  >
                    {r.region} ({r.count})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={
            [
              {
                accessorKey: "ciName",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Resource" />
                ),
                cell: ({ row }) => (
                  <span className="font-medium">{row.original.ciName}</span>
                ),
              },
              {
                accessorKey: "ciClassName",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Type" />
                ),
              },
              {
                accessorKey: "region",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Region" />
                ),
                cell: ({ row }) => row.original.region ?? "—",
              },
              {
                accessorKey: "compartment",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Compartment" />
                ),
                cell: ({ row }) => row.original.compartment ?? "—",
              },
              {
                accessorKey: "environment",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Environment" />
                ),
                cell: ({ row }) => (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                    {row.original.environment}
                  </span>
                ),
              },
              {
                accessorKey: "lifecycleState",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="State" />
                ),
                cell: ({ row }) => (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                    {row.original.lifecycleState}
                  </span>
                ),
              },
            ] satisfies ColumnDef<NonNullable<typeof data>["items"][number]>[]
          }
          data={data?.items ?? []}
          showColumnToggle={false}
          hidePaginationIfSinglePage
          searchPlaceholder="Search OCI resources..."
          emptyMessage="No OCI resources found. Run an OCI sync to populate data."
        />
      </CardContent>
    </Card>
  );
}
