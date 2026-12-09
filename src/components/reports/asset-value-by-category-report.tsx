/**
 * Asset Value by Category Report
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
import { Download, PieChart } from "lucide-react";
import { getAssetValueByCategoryReportAction } from "@/interface-adapters/controllers/asset.controller";
import { toast } from "sonner";
import { arrayToCSV, downloadCSV } from "@/lib/csv-export";
import { formatDateISO } from "@/lib/utils/date-format";

interface CategoryValue {
  [key: string]: string | number | boolean | null | undefined;
  categoryId: string;
  categoryName: string;
  assetCount: number;
  totalValueSar: number;
  avgValueSar: number;
  percentage: number;
}

export function AssetValueByCategoryReport() {
  const [categories, setCategories] = useState<CategoryValue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const result = await getAssetValueByCategoryReportAction();

        if (result.success && result.data) {
          setCategories(
            result.data.map((item) => ({
              categoryId: item.categoryId,
              categoryName: item.categoryName,
              assetCount: item.assetCount,
              totalValueSar: item.totalValueSar,
              avgValueSar: item.avgValueSar,
              percentage: item.percentage,
            })),
          );
        }
      } catch (_error) {
        toast.error("Failed to load category value report");
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  const handleExport = () => {
    const csv = arrayToCSV(categories, [
      { key: "categoryName", label: "Category" },
      { key: "assetCount", label: "Asset Count" },
      { key: "totalValueSar", label: "Total Value (SAR)" },
      { key: "avgValueSar", label: "Average Value (SAR)" },
      { key: "percentage", label: "Percentage of Total" },
    ]);

    downloadCSV(
      csv,
      `asset-value-by-category-${formatDateISO(new Date())}.csv`,
    );
    toast.success("Report exported successfully");
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Asset Value by Category</CardTitle>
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
              <PieChart className="h-5 w-5 text-green-500" />
              Asset Value by Category
            </CardTitle>
            <CardDescription>
              Asset value distribution across categories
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
                accessorKey: "categoryName",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Category" />
                ),
                cell: ({ row }) => (
                  <span className="font-medium">
                    {row.original.categoryName}
                  </span>
                ),
              },
              {
                accessorKey: "assetCount",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Count"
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
                accessorKey: "avgValueSar",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Avg Value (SAR)"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell
                    value={row.original.avgValueSar.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  />
                ),
              },
              {
                accessorKey: "percentage",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="% of Total"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell
                    value={`${row.original.percentage.toFixed(1)}%`}
                  />
                ),
              },
            ] satisfies ColumnDef<(typeof categories)[number]>[]
          }
          data={categories}
          showColumnToggle={false}
          hidePaginationIfSinglePage
          searchPlaceholder="Search categories..."
          emptyMessage="No category data available."
        />
      </CardContent>
    </Card>
  );
}
