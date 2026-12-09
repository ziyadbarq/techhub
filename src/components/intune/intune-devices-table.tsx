"use client";
"use no memo";

/**
 * Intune Devices Table
 *
 * Server-paginated data table for Intune devices using shared table builders.
 */

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { Copy, ExternalLink, Laptop, Monitor } from "lucide-react";
import { toast } from "sonner";

import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
  DateCell,
  EntityTitleCell,
} from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { buildActionsColumn, buildSelectColumn } from "@/lib/table-utils";
import type { IntuneDeviceDTO } from "@/interface-adapters/dtos/generated/intune-device.dto";
import {
  getComplianceStateLabel,
  getComplianceStateColor,
  getOwnershipTypeLabel,
  getOwnershipTypeColor,
} from "@/interface-adapters/presenters/intune-device.presenter";
import { useColumnVisibilityEnhanced } from "@/hooks";

interface IntuneDevicesTableProps {
  devices: IntuneDeviceDTO[];
  isLoading?: boolean;
  selectable?: boolean;
  onSelectionChange?: (selectedDevices: IntuneDeviceDTO[]) => void;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  onPaginationChange?: (pagination: PaginationState) => void;
}

export function IntuneDevicesTable({
  devices,
  isLoading,
  selectable = false,
  onSelectionChange,
  totalPages,
  currentPage,
  pageSize,
  onPaginationChange,
}: IntuneDevicesTableProps) {
  const router = useRouter();

  const columns = useMemo<ColumnDef<IntuneDeviceDTO>[]>(
    () => [
      ...(selectable ? [buildSelectColumn<IntuneDeviceDTO>()] : []),
      {
        accessorKey: "deviceName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Device Name" />
        ),
        cell: ({ row }) => {
          const device = row.original;
          const isMac = device.operatingSystem?.toLowerCase().includes("mac");
          return (
            <div className="flex items-center gap-2">
              {isMac ? (
                <Laptop className="text-muted-foreground h-4 w-4 shrink-0" />
              ) : (
                <Monitor className="text-muted-foreground h-4 w-4 shrink-0" />
              )}
              <Link
                href={`/intune/devices/${device.id}`}
                className="font-medium hover:underline"
              >
                {device.deviceName}
              </Link>
            </div>
          );
        },
        meta: { label: "Device Name" },
      },
      {
        accessorKey: "serialNumber",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Serial Number" />
        ),
        cell: ({ row }) => (
          <CopyableCodeCell
            value={row.original.serialNumber}
            label="serial number"
          />
        ),
        meta: { label: "Serial Number", hiddenByDefault: true },
      },
      {
        accessorKey: "operatingSystem",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="OS" />
        ),
        cell: ({ row }) => (
          <EntityTitleCell
            title={row.original.operatingSystem ?? "—"}
            subtitle={row.original.osVersion}
          />
        ),
        meta: { label: "OS" },
      },
      {
        accessorKey: "complianceState",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Compliance" />
        ),
        cell: ({ row }) => {
          const state = row.original.complianceState;
          return (
            <Badge variant={getComplianceStateColor(state)}>
              {getComplianceStateLabel(state)}
            </Badge>
          );
        },
        meta: { label: "Compliance" },
      },
      {
        accessorKey: "ownershipType",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Ownership" />
        ),
        cell: ({ row }) => {
          const type = row.original.ownershipType;
          return (
            <Badge variant={getOwnershipTypeColor(type)}>
              {getOwnershipTypeLabel(type)}
            </Badge>
          );
        },
        meta: { label: "Ownership" },
      },
      {
        accessorKey: "userDisplayName",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Assigned User" />
        ),
        cell: ({ row }) =>
          row.original.userDisplayName ? (
            <EntityTitleCell
              title={row.original.userDisplayName}
              subtitle={row.original.userPrincipalName}
            />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
        meta: { label: "Assigned User" },
      },
      {
        accessorKey: "linkedAssetTag",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Linked Asset" />
        ),
        cell: ({ row }) => {
          const { linkedAssetTag, linkedAssetId } = row.original;
          if (!linkedAssetTag || !linkedAssetId) {
            return (
              <span className="text-muted-foreground text-sm">Not linked</span>
            );
          }
          return (
            <Link
              href={`/assets/${encodeURIComponent(linkedAssetTag)}`}
              className="text-primary hover:underline"
            >
              {linkedAssetTag}
            </Link>
          );
        },
        meta: { label: "Linked Asset", hiddenByDefault: true },
      },
      {
        accessorKey: "lastSyncDateTime",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Last Sync" />
        ),
        cell: ({ row }) => <DateCell value={row.original.lastSyncDateTime} />,
        meta: { label: "Last Sync", hiddenByDefault: true },
      },
      buildActionsColumn<IntuneDeviceDTO>([
        {
          type: "custom",
          label: "View Details",
          icon: ExternalLink,
          onClick: (device) => router.push(`/intune/devices/${device.id}`),
        },
        {
          type: "custom",
          label: "Copy Intune ID",
          icon: Copy,
          separator: true,
          onClick: async (device) => {
            await navigator.clipboard.writeText(device.intuneDeviceId);
            toast.success("Intune ID copied");
          },
        },
        {
          type: "custom",
          label: "Copy Serial Number",
          icon: Copy,
          hidden: (device) => !device.serialNumber,
          onClick: async (device) => {
            if (!device.serialNumber) return;
            await navigator.clipboard.writeText(device.serialNumber);
            toast.success("Serial number copied");
          },
        },
      ]),
    ],
    [selectable, router],
  );

  const { visibility, onVisibilityChange } =
    useColumnVisibilityEnhanced<IntuneDeviceDTO>({
      storageKey: "intune-devices-table-columns",
      columns,
    });

  return (
    <DataTable
      columns={columns}
      data={devices}
      loading={isLoading}
      selectable={selectable}
      onSelectionChange={onSelectionChange}
      showColumnToggle
      initialColumnVisibility={visibility}
      onColumnVisibilityChange={onVisibilityChange}
      onRowClick={(device) => router.push(`/intune/devices/${device.id}`)}
      pagination={{
        pageSize,
        pageIndex: currentPage - 1,
        pageCount: totalPages,
        onPaginationChange,
        manualPagination: true,
      }}
      emptyMessage="No Intune devices found."
    />
  );
}
