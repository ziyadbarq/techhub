/**
 * Assets Table Component
 */

"use client";
"use no memo";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import { toast } from "sonner";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
} from "@/components/ui/data-table";
import { CurrencyDisplay } from "@/components/ui/currency-display";

import type { AssetDTO } from "@/interface-adapters/presenters/asset.presenter";
import { deleteAssetAction } from "@/interface-adapters/controllers/asset.controller";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { useDeleteDialog } from "@/hooks/use-delete-dialog";
import { useExchangeRates } from "@/hooks/use-exchange-rates";
import { useColumnVisibilityEnhanced } from "@/hooks";
import { buildSelectColumn, buildActionsColumn } from "@/lib/table-utils";
import { useCustomFieldColumns } from "./custom-field-columns";

interface AssetsTableProps {
  data: AssetDTO[];
  loading?: boolean;
  onEdit: (asset: AssetDTO) => void;
  onRefresh: () => void;
  onSelectionChange?: (selectedAssets: AssetDTO[]) => void;
  detailReturnTo?: string;
  /**
   * localStorage key for column visibility. Scope it per screen so hiding a
   * column in one context does not change another's layout.
   */
  columnStorageKey?: string;
  /** Column ids to hide by default; the user can still enable them. */
  hiddenColumnIds?: string[];
  /** Enable built-in DataTable client-side search when no external toolbar is present. */
  searchable?: boolean;
}

export function AssetsTable({
  data,
  loading = false,
  onEdit,
  onRefresh,
  onSelectionChange,
  detailReturnTo,
  columnStorageKey = "assets-table-columns",
  hiddenColumnIds,
  searchable = false,
}: AssetsTableProps) {
  // Use reusable hooks
  const router = useRouter();
  const deleteDialog = useDeleteDialog<AssetDTO>({
    onDelete: (asset) => deleteAssetAction(asset.assetTag),
    onSuccess: onRefresh,
    getItemName: (asset) => asset.assetTag,
    entityName: "Asset",
    description:
      "This will hide the asset from active lists while preserving audit history. Assets with active assignments, reservations, disposals, kit checkouts, or linked configuration items cannot be deleted until those are resolved.",
    onError: (error, asset) => {
      if (error.includes("active assignment")) {
        toast.error(error, {
          action: {
            label: "View Asset",
            onClick: () =>
              router.push(`/assets/${encodeURIComponent(asset.assetTag)}`),
          },
        });
      } else {
        toast.error(error);
      }
    },
  });

  const { calculateSARAmount } = useExchangeRates();

  const baseColumns = React.useMemo<ColumnDef<AssetDTO>[]>(
    () => [
      buildSelectColumn<AssetDTO>(),
      {
        accessorKey: "assetTag",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Asset Tag" />
        ),
        cell: ({ row }) => {
          const asset = row.original;
          const assetTag = row.getValue("assetTag") as string;
          const serialNumber = asset.serialNumber;
          return (
            <div className="flex flex-col gap-1">
              <Link
                href={
                  detailReturnTo
                    ? `/assets/${encodeURIComponent(asset.assetTag)}?returnTo=${encodeURIComponent(detailReturnTo)}`
                    : `/assets/${encodeURIComponent(asset.assetTag)}`
                }
                className="text-primary font-medium hover:underline"
              >
                {assetTag}
              </Link>
              {serialNumber && (
                <CopyableCodeCell
                  value={serialNumber}
                  label="serial number"
                  className="w-fit text-[11px]"
                />
              )}
            </div>
          );
        },
        meta: {
          label: "Asset Tag",
        },
      },
      {
        accessorKey: "categoryName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Category" />
        ),
        cell: ({ row }) => {
          const categoryName = row.original.categoryName;
          return (
            <span className="text-sm">
              {categoryName || <span className="text-muted-foreground">—</span>}
            </span>
          );
        },
        meta: {
          label: "Category",
        },
      },
      {
        accessorKey: "modelName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Model" />
        ),
        cell: ({ row }) => {
          const modelName = row.original.modelName;
          const vendorName = row.original.vendorName;

          if (!modelName && !vendorName) {
            return <span className="text-muted-foreground text-sm">—</span>;
          }

          return (
            <div className="flex flex-col gap-1">
              {modelName && <span className="text-sm">{modelName}</span>}
              {vendorName && (
                <span className="text-muted-foreground text-xs">
                  {vendorName}
                </span>
              )}
            </div>
          );
        },
        meta: {
          label: "Model",
        },
      },
      {
        accessorKey: "assignedUserName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="User" />
        ),
        cell: ({ row }) => {
          const userName = row.original.assignedUserName;
          const userEmail = row.original.assignedUserEmail;

          if (!userName && !userEmail) {
            return <span className="text-muted-foreground text-sm">—</span>;
          }

          return (
            <div className="flex flex-col gap-1">
              {userName && <span className="text-sm">{userName}</span>}
              {userEmail && (
                <span className="text-muted-foreground text-xs">
                  {userEmail}
                </span>
              )}
            </div>
          );
        },
        meta: {
          label: "User",
        },
      },
      {
        accessorKey: "hostName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Host Name" />
        ),
        cell: ({ row }) => {
          const hostName = row.original.hostName;
          return (
            <span className="text-sm">
              {hostName || <span className="text-muted-foreground">—</span>}
            </span>
          );
        },
        meta: {
          label: "Host Name",
          // Only populated for assets synced from Intune, so it is empty in
          // most views. Available from the Columns menu when it matters.
          hiddenByDefault: true,
        },
      },
      {
        accessorKey: "owningCompanyName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Company" />
        ),
        cell: ({ row }) => {
          const companyName = row.original.owningCompanyName;
          return (
            <span className="text-sm">
              {companyName || <span className="text-muted-foreground">—</span>}
            </span>
          );
        },
        meta: {
          label: "Company",
        },
      },
      {
        accessorKey: "stockLocationName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Location" />
        ),
        cell: ({ row }) => {
          const locationName = row.original.stockLocationName;
          return (
            <span className="text-sm">
              {locationName || <span className="text-muted-foreground">—</span>}
            </span>
          );
        },
        meta: {
          label: "Location",
        },
      },
      {
        accessorKey: "lifecycleStateName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Status" />
        ),
        cell: ({ row }) => {
          const stateName = row.original.lifecycleStateName;
          return (
            <span className="text-sm">
              {stateName || <span className="text-muted-foreground">—</span>}
            </span>
          );
        },
        meta: {
          label: "Status",
        },
      },
      {
        accessorKey: "purchaseDate",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Purchase Date" />
        ),
        cell: ({ row }) => {
          const purchaseDate = row.getValue("purchaseDate") as string | null;
          if (!purchaseDate) {
            return <span className="text-muted-foreground text-sm">—</span>;
          }
          return (
            <span className="text-sm">
              {format(new Date(purchaseDate), "MMM d, yyyy")}
            </span>
          );
        },
        meta: {
          label: "Purchase Date",
          hiddenByDefault: true,
        },
      },
      {
        accessorKey: "purchaseCost",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Cost" />
        ),
        cell: ({ row }) => {
          const cost = row.getValue("purchaseCost") as number | null;
          const currency = row.original.currency || "SAR";

          if (!cost) {
            return <span className="text-muted-foreground text-sm">—</span>;
          }

          // Calculate SAR conversion
          const { sarAmount, exchangeRate } = calculateSARAmount(
            cost,
            currency,
          );

          return (
            <CurrencyDisplay
              amount={cost}
              currency={currency}
              sarAmount={sarAmount}
              exchangeRate={exchangeRate}
              mode="dual"
              className="text-sm"
            />
          );
        },
        meta: {
          label: "Cost",
        },
      },
      {
        accessorKey: "createdAt",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Created" />
        ),
        cell: ({ row }) => {
          const createdAt = row.getValue("createdAt") as string;
          return (
            <span className="text-muted-foreground text-sm">
              {format(new Date(createdAt), "MMM d, yyyy")}
            </span>
          );
        },
        meta: {
          label: "Created",
          hiddenByDefault: true,
        },
      },
    ],
    [calculateSARAmount, detailReturnTo],
  );

  // Actions column using reusable builder
  const actionsColumn = React.useMemo(
    () =>
      buildActionsColumn<AssetDTO>([
        {
          type: "edit",
          label: "Edit",
          permission: PERMISSIONS.ASSETS_UPDATE,
          onClick: onEdit,
        },
        {
          type: "delete",
          label: "Delete",
          permission: PERMISSIONS.ASSETS_DELETE,
          variant: "destructive",
          separator: true,
          onClick: deleteDialog.openDialog,
        },
      ]),
    [onEdit, deleteDialog.openDialog],
  );

  // Custom field columns, derived from the categories present in `data`
  const { columns: customFieldColumns } = useCustomFieldColumns(data);

  // Merge static columns + custom field columns + actions column
  const allColumns = React.useMemo(() => {
    return [...baseColumns, ...customFieldColumns, actionsColumn];
  }, [baseColumns, customFieldColumns, actionsColumn]);

  // Use enhanced column visibility hook with localStorage persistence
  const { visibility, onVisibilityChange } =
    useColumnVisibilityEnhanced<AssetDTO>({
      storageKey: columnStorageKey,
      columns: allColumns,
      extraHiddenColumnIds: hiddenColumnIds,
    });

  return (
    <>
      <DataTable
        columns={allColumns}
        data={data}
        loading={loading}
        searchable={searchable}
        searchPlaceholder="Search by asset tag, serial number, model, or assignee..."
        onSelectionChange={onSelectionChange}
        selectable={!!onSelectionChange}
        initialColumnVisibility={visibility}
        onColumnVisibilityChange={onVisibilityChange}
      />

      {/* Delete Confirmation Dialog */}
      <deleteDialog.DialogComponent />
    </>
  );
}
