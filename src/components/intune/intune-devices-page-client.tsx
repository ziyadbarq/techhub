"use client";

/**
 * Intune Devices Page Client
 *
 * Client component for the Intune devices list page.
 * Supports device selection for bulk operations.
 */

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import type { PaginationState } from "@tanstack/react-table";
import { toast } from "sonner";
import { RefreshCw, Laptop, Package, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IntuneDevicesTable } from "./intune-devices-table";
import { IntuneDeviceFilters } from "./intune-device-filters";
import { BulkCreateAssetsWizard } from "./bulk-create-assets-wizard";
import {
  listIntuneDevicesAction,
  triggerIntuneSyncAction,
  getIntuneComplianceStatsAction,
} from "@/interface-adapters/controllers/intune-device.controller";
import type {
  IntuneDeviceDTO,
  IntuneComplianceStatsDTO,
  IntuneDeviceFiltersDTO,
} from "@/interface-adapters/dtos/generated/intune-device.dto";
import { usePermissions } from "@/hooks/use-permissions";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";

interface PaginatedDevicesData {
  devices: IntuneDeviceDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface IntuneDevicesPageClientProps {
  initialData: PaginatedDevicesData;
  initialStats?: IntuneComplianceStatsDTO;
}

export function IntuneDevicesPageClient({
  initialData,
  initialStats,
}: IntuneDevicesPageClientProps) {
  const [data, setData] = useState<PaginatedDevicesData>(initialData);
  const [page, setPage] = useState<number>(initialData.page ?? 1);
  const [pageSize, setPageSize] = useState<number>(
    initialData.pageSize ?? DEFAULT_PAGE_SIZE,
  );
  const [stats, setStats] = useState<IntuneComplianceStatsDTO | null>(
    initialStats ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [filters, setFilters] = useState<IntuneDeviceFiltersDTO>({});
  const [selectedDevices, setSelectedDevices] = useState<IntuneDeviceDTO[]>([]);
  const [showBulkWizard, setShowBulkWizard] = useState(false);
  const { hasPermission } = usePermissions();

  const canSync = hasPermission(PERMISSIONS.INTUNE_DEVICES_SYNC);
  const canCreateAssets = hasPermission(PERMISSIONS.ASSETS_CREATE);
  const canLinkDevices = hasPermission(PERMISSIONS.INTUNE_DEVICES_LINK);

  // Extract unique OS options from stats
  const osOptions = useMemo(() => {
    if (!stats?.byOperatingSystem)
      return ["Windows", "iOS", "Android", "macOS"];
    return Object.keys(stats.byOperatingSystem).filter(Boolean);
  }, [stats]);

  // Load stats from API (provides accurate counts from database)
  const loadStats = useCallback(async () => {
    try {
      const result = await getIntuneComplianceStatsAction();
      if (result.success) {
        setStats(result.data);
      }
    } catch {
      // Silently fail - stats will show 0 or cached values
    }
  }, []);

  const requestIdRef = useRef(0);

  const loadDevices = useCallback(
    async (
      page: number,
      currentFilters?: IntuneDeviceFiltersDTO,
      pageSizeOverride?: number,
    ) => {
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      try {
        const filtersToUse = currentFilters ?? filters;
        const hasFilters = Object.values(filtersToUse).some(Boolean);
        const sizeToUse = pageSizeOverride ?? pageSize;
        const result = await listIntuneDevicesAction(
          hasFilters ? filtersToUse : undefined,
          { page, pageSize: sizeToUse },
        );
        if (requestId !== requestIdRef.current) return;
        if (result.success) {
          const safeTotalPages = Math.max(result.data.totalPages, 1);
          const safePage =
            result.data.page > safeTotalPages
              ? safeTotalPages
              : result.data.page;
          setPage(safePage);
          setPageSize(result.data.pageSize ?? sizeToUse);
          setData({
            ...result.data,
            page: safePage,
            totalPages: safeTotalPages,
          });
        } else {
          toast.error(result.error || "Failed to load devices");
        }
      } catch {
        if (requestId === requestIdRef.current) {
          toast.error("Failed to load devices");
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [filters, pageSize],
  );

  const handlePaginationChange = useCallback(
    (paginationState: PaginationState) => {
      const nextSize = paginationState.pageSize;
      const sizeChanged = nextSize !== pageSize;
      const targetPage = sizeChanged ? 1 : paginationState.pageIndex + 1;
      if (!sizeChanged && targetPage === page) return;
      setPage(targetPage); // keep controls in sync while fetching
      setPageSize(nextSize);
      loadDevices(targetPage, filters, nextSize);
    },
    [filters, loadDevices, pageSize, page],
  );

  const handleSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await triggerIntuneSyncAction();
      if (result.success) {
        toast.success(
          `Sync complete: ${result.data.created} created, ${result.data.updated} updated`,
        );
        // Reload both devices and stats after sync (reset to page 1)
        await Promise.all([loadDevices(1, filters), loadStats()]);
      } else {
        toast.error(result.error || "Sync failed");
      }
    } catch {
      toast.error("Sync failed");
    } finally {
      setIsSyncing(false);
    }
  }, [loadDevices, loadStats, filters]);

  // Handle filter changes - reset to page 1
  const handleFiltersChange = useCallback(
    (newFilters: IntuneDeviceFiltersDTO) => {
      setFilters(newFilters);
      loadDevices(1, newFilters);
    },
    [loadDevices],
  );

  // Handle selection changes
  const handleSelectionChange = useCallback((selected: IntuneDeviceDTO[]) => {
    setSelectedDevices(selected);
  }, []);

  // Clear selection
  const clearSelection = useCallback(() => {
    setSelectedDevices([]);
  }, []);

  // Handle bulk creation success
  const handleBulkSuccess = useCallback(() => {
    setShowBulkWizard(false);
    setSelectedDevices([]);
    loadDevices(1, filters);
    loadStats();
  }, [loadDevices, loadStats, filters]);

  // Load stats on mount if not provided initially
  useEffect(() => {
    if (!initialStats) {
      loadStats();
    }
  }, [initialStats, loadStats]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Laptop className="h-6 w-6" />
            Intune Devices
          </h1>
          <p className="text-muted-foreground">
            Manage devices synced from Microsoft Intune
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canSync && (
            <Button onClick={handleSync} disabled={isSyncing} variant="outline">
              <RefreshCw
                className={`mr-2 h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
              />
              {isSyncing ? "Syncing..." : "Sync Now"}
            </Button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Devices</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.ownership.total ?? data.total}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Corporate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.ownership.corporate ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Compliant</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {stats?.compliance.compliant ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Non-Compliant</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {stats?.compliance.nonCompliant ?? 0}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedDevices.length > 0 && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3">
              <span className="font-medium">
                {selectedDevices.length} device
                {selectedDevices.length !== 1 ? "s" : ""} selected
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSelection}
                className="h-7 px-2 text-xs"
              >
                <X className="mr-1 h-3 w-3" />
                Clear
              </Button>
            </div>
            <div className="flex items-center gap-2">
              {canCreateAssets && canLinkDevices && (
                <Button
                  size="sm"
                  onClick={() => setShowBulkWizard(true)}
                  className="bg-barq-yellow text-barq-black hover:bg-barq-yellow/90"
                >
                  <Package className="mr-2 h-4 w-4" />
                  Create Assets
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters and Devices Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Devices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <IntuneDeviceFilters
            filters={filters}
            onFiltersChange={handleFiltersChange}
            osOptions={osOptions}
          />
          <IntuneDevicesTable
            devices={data.devices}
            isLoading={isLoading}
            selectable={canCreateAssets && canLinkDevices}
            onSelectionChange={handleSelectionChange}
            totalPages={Math.max(data.totalPages, 1)}
            currentPage={page}
            pageSize={pageSize}
            onPaginationChange={handlePaginationChange}
          />
          {data.total > 0 && (
            <p className="text-muted-foreground text-sm">
              Showing {data.devices.length} of {data.total} devices
            </p>
          )}
        </CardContent>
      </Card>

      {/* Bulk Create Assets Wizard */}
      <BulkCreateAssetsWizard
        devices={selectedDevices}
        open={showBulkWizard}
        onOpenChange={setShowBulkWizard}
        onSuccess={handleBulkSuccess}
      />
    </div>
  );
}
