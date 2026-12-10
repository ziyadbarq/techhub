/**
 * Unassigned Assets Report
 */

"use client";
"use no memo";

import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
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
import { Download, Archive } from "lucide-react";
import { getUnassignedAssetsReportAction } from "@/interface-adapters/controllers/asset.controller";
import { toast } from "sonner";
import { arrayToCSV, downloadCSV } from "@/lib/csv-export";
import { formatDateISO } from "@/lib/utils/date-format";

interface UnassignedAsset {
  [key: string]: string | number | boolean | null | undefined;
  assetTag: string;
  categoryName: string;
  stockLocationName: string;
  purchaseDate: string | null;
  daysInStock: number;
}

export function UnassignedAssetsReport() {
  const [assets, setAssets] = useState<UnassignedAsset[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchAssets() {
      try {
        setLoading(true);

        const result = await getUnassignedAssetsReportAction();

        if (result.success && result.data) {
          setAssets(
            result.data.map((asset) => ({
              assetTag: asset.assetTag,
              categoryName: asset.categoryName,
              stockLocationName: asset.stockLocationName,
              purchaseDate: asset.purchaseDate,
              daysInStock: asset.daysInStock,
            })),
          );
        }
      } catch (_error) {
        toast.error("Failed to load unassigned assets report");
      } finally {
        setLoading(false);
      }
    }

    fetchAssets();
  }, []);

  const handleExport = () => {
    const csv = arrayToCSV(assets, [
      { key: "assetTag", label: "Asset Tag" },
      { key: "categoryName", label: "Category" },
      { key: "stockLocationName", label: "Stock Location" },
      { key: "purchaseDate", label: "Purchase Date" },
      { key: "daysInStock", label: "Days in Stock" },
    ]);

    downloadCSV(csv, `unassigned-assets-${formatDateISO(new Date())}.csv`);
    toast.success("Report exported successfully");
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unassigned Assets</CardTitle>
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
              <Archive className="h-5 w-5 text-blue-500" />
              Unassigned Assets
            </CardTitle>
            <CardDescription>
              Assets in stock not currently assigned to anyone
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
                accessorKey: "assetTag",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Asset Tag" />
                ),
                cell: ({ row }) => (
                  <CopyableCodeCell
                    value={row.original.assetTag}
                    label="asset tag"
                  />
                ),
              },
              {
                accessorKey: "categoryName",
                header: ({ column }) => (
                  <DataTableColumnHeader column={column} title="Category" />
                ),
              },
              {
                accessorKey: "stockLocationName",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Stock Location"
                  />
                ),
              },
              {
                accessorKey: "purchaseDate",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Purchase Date"
                  />
                ),
                cell: ({ row }) => (
                  <DateCell value={row.original.purchaseDate} calendarDate />
                ),
              },
              {
                accessorKey: "daysInStock",
                header: ({ column }) => (
                  <DataTableColumnHeader
                    column={column}
                    title="Days in Stock"
                    align="right"
                  />
                ),
                cell: ({ row }) => (
                  <NumericCell value={row.original.daysInStock} />
                ),
              },
            ] satisfies ColumnDef<(typeof assets)[number]>[]
          }
          data={assets}
          showColumnToggle={false}
          hidePaginationIfSinglePage
          searchPlaceholder="Search unassigned assets..."
          emptyMessage="All assets are assigned."
        />
      </CardContent>
    </Card>
  );
}
