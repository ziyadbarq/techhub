/**
 * Assets by Department Report
 */

"use client";
"use no memo";

import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  DataTableColumnHeader,
  NumericCell,
} from "@/components/ui/data-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Building2 } from "lucide-react";
import { getAssetsByDepartmentReportAction } from "@/interface-adapters/controllers/asset.controller";
import { toast } from "sonner";
import { arrayToCSV, downloadCSV } from "@/lib/csv-export";
import { formatDateISO } from "@/lib/utils/date-format";

interface DepartmentAssets {
  [key: string]: string | number | boolean | null | undefined;
  departmentId: string;
  departmentName: string;
  assetCount: number;
  totalValueSar: number;
  avgPurchaseCostSar: number;
}

export function AssetsByDepartmentReport() {
  const [departments, setDepartments] = useState<DepartmentAssets[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);

        const result = await getAssetsByDepartmentReportAction();

        if (result.success && result.data) {
          const deptData: DepartmentAssets[] = result.data.map((item) => ({
            departmentId: item.departmentId,
            departmentName: item.departmentName,
            assetCount: item.assetCount,
            totalValueSar: item.totalValueSar,
            avgPurchaseCostSar: item.avgPurchaseCostSar,
          }));

          setDepartments(deptData);
        }
      } catch (_error) {
        toast.error("Failed to load department report");
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  const handleExport = () => {
    const csv = arrayToCSV(departments, [
      { key: "departmentName", label: "Department" },
      { key: "assetCount", label: "Asset Count" },
      { key: "totalValueSar", label: "Total Value (SAR)" },
      { key: "avgPurchaseCostSar", label: "Avg. Purchase Cost (SAR)" },
    ]);

    downloadCSV(csv, `assets-by-department-${formatDateISO(new Date())}.csv`);
    toast.success("Report exported successfully");
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Assets by Department</CardTitle>
          <CardDescription>Loading report...</CardDescription>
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
              <Building2 className="h-5 w-5 text-purple-500" />
              Assets by Department
            </CardTitle>
            <CardDescription>
              Asset distribution and value by department
            </CardDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={
            [
              {
                accessorKey: "departmentName",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Department" />
                ),
                cell: ({ row }) => (
                  <span className="font-medium">
                    {row.original.departmentName}
                  </span>
                ),
              },
              {
                accessorKey: "assetCount",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Asset Count"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell value={row.original.assetCount} />
                ),
              },
              {
                accessorKey: "totalValueSar",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Total Value (SAR)"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell
                    value={row.original.totalValueSar.toLocaleString(
                      undefined,
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      },
                    )}
                  />
                ),
              },
              {
                accessorKey: "avgPurchaseCostSar",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Avg Value (SAR)"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell
                    value={row.original.avgPurchaseCostSar.toLocaleString(
                      undefined,
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      },
                    )}
                  />
                ),
              },
            ] satisfies ColumnDef<DepartmentAssets>[]
          }
          data={departments}
          showColumnToggle={false}
          hidePaginationIfSinglePage
          searchPlaceholder="Search departments..."
          emptyMessage="No department data available."
        />
      </CardContent>
    </Card>
  );
}
