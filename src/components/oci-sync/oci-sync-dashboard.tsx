"use client";

/**
 * OCI Sync Dashboard
 *
 * Client container for OCI Cloud Sync management.
 * Owns interaction state, operational controls (schedule pause, stuck-run cleanup,
 * config banner), and delegates layout to the dashboard view.
 */

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertTriangle, Loader2, Power, Settings, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  triggerOciSyncAction,
  getOciSyncLogsAction,
  toggleOciScheduledSyncAction,
  markStuckOciRunsFailedAction,
  type OciSyncOperationalStatusDTO,
} from "@/interface-adapters/controllers/oci-sync.controller";
import type {
  OciSyncLogDTO,
  OciSyncResultDTO,
} from "@/interface-adapters/dtos/generated/oci-sync.dto";
import { OCI_SERVICE_KEYS } from "@/core/domain/value-objects/oci-resource.types";
import { usePermissions } from "@/hooks/use-permissions";
import { OciSyncDashboardView } from "./oci-sync-dashboard-view";

interface OciSyncDashboardProps {
  initialLogs: OciSyncLogDTO[];
  latestSync: OciSyncLogDTO | null;
  initialOpsStatus?: OciSyncOperationalStatusDTO | null;
}

export function OciSyncDashboard({
  initialLogs,
  latestSync,
  initialOpsStatus = null,
}: OciSyncDashboardProps) {
  const [logs, setLogs] = useState(initialLogs);
  const [latest, setLatest] = useState(latestSync);
  const [opsStatus, setOpsStatus] =
    useState<OciSyncOperationalStatusDTO | null>(initialOpsStatus);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(
    initialLogs[0]?.id ?? null,
  );
  const [selectedServices, setSelectedServices] = useState<string[]>([
    ...OCI_SERVICE_KEYS,
  ]);
  const [dryRun, setDryRun] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [togglingSchedule, setTogglingSchedule] = useState(false);
  const [clearingStuck, setClearingStuck] = useState(false);
  const { hasPermission } = usePermissions();
  const canTrigger = hasPermission("oci-sync:trigger");
  const canManageSettings = hasPermission("settings:manage");

  const selectedLog =
    logs.find((log) => log.id === selectedLogId) ?? logs[0] ?? null;
  const stuckInProgressCount = logs.filter(
    (log) => log.status === "IN_PROGRESS",
  ).length;

  function toggleService(key: string) {
    setSelectedServices((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  function selectAllServices() {
    setSelectedServices([...OCI_SERVICE_KEYS]);
  }

  function clearServices() {
    setSelectedServices([]);
  }

  async function refreshLogs() {
    const logsResult = await getOciSyncLogsAction(20);
    if (logsResult.success) {
      setLogs(logsResult.data);
      setLatest(logsResult.data[0] ?? null);
      setSelectedLogId(logsResult.data[0]?.id ?? null);
    }
  }

  function handleSync() {
    startTransition(async () => {
      const result = await triggerOciSyncAction({
        serviceKeys:
          selectedServices.length < OCI_SERVICE_KEYS.length
            ? (selectedServices as (typeof OCI_SERVICE_KEYS)[number][])
            : undefined,
        dryRun,
      });

      if (result.success) {
        const data = result.data as OciSyncResultDTO;
        if (data.status === "FAILED") {
          toast.error(dryRun ? "OCI preview failed" : "OCI sync failed", {
            description: data.summary,
            duration: 7000,
          });
        } else if (data.status === "PARTIAL") {
          toast.warning(
            dryRun
              ? "OCI preview completed with issues"
              : "OCI sync completed with issues",
            {
              description: data.summary,
              duration: 7000,
            },
          );
        } else {
          toast.success(
            dryRun ? "OCI preview completed" : "OCI sync completed",
            {
              description: data.summary,
            },
          );
        }

        await refreshLogs();
      } else {
        toast.error("OCI sync failed", {
          description: "error" in result ? result.error : "Unknown error",
          duration: 7000,
        });
        await refreshLogs();
      }
    });
  }

  async function handleToggleSchedule() {
    if (!opsStatus) return;
    const nextEnabled = !opsStatus.scheduledSyncEnabled;
    setTogglingSchedule(true);
    try {
      const result = await toggleOciScheduledSyncAction(nextEnabled);
      if (result.success) {
        setOpsStatus((prev) =>
          prev
            ? {
                ...prev,
                scheduledSyncEnabled: result.data.scheduledSyncEnabled,
              }
            : prev,
        );
        toast.success(
          nextEnabled
            ? "Scheduled OCI sync resumed"
            : "Scheduled OCI sync paused",
        );
      } else {
        toast.error("Failed to update scheduled OCI sync", {
          description: result.error,
        });
      }
    } finally {
      setTogglingSchedule(false);
    }
  }

  async function handleClearStuckRuns() {
    setClearingStuck(true);
    try {
      const result = await markStuckOciRunsFailedAction();
      if (result.success) {
        toast.success(
          `Marked ${result.data.updatedCount} stuck run${result.data.updatedCount === 1 ? "" : "s"} as failed`,
        );
        await refreshLogs();
      } else {
        toast.error("Failed to clear stuck runs", {
          description: result.error,
        });
      }
    } finally {
      setClearingStuck(false);
    }
  }

  return (
    <div className="space-y-4">
      {opsStatus &&
      (!opsStatus.isConfigured ||
        !opsStatus.scheduledSyncEnabled ||
        stuckInProgressCount > 0) ? (
        <div className="bg-card/80 flex flex-col gap-3 rounded-2xl border p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={
                !opsStatus.isConfigured
                  ? "mt-0.5 h-5 w-5 shrink-0 text-amber-500"
                  : "mt-0.5 h-5 w-5 shrink-0 text-sky-500"
              }
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">
                  {!opsStatus.isConfigured
                    ? "OCI Sync is not configured"
                    : !opsStatus.scheduledSyncEnabled
                      ? "Scheduled OCI sync is paused"
                      : `${stuckInProgressCount} stuck In Progress run${stuckInProgressCount === 1 ? "" : "s"} detected`}
                </p>
                <Badge
                  variant={
                    opsStatus.scheduledSyncEnabled ? "secondary" : "outline"
                  }
                >
                  Schedule:{" "}
                  {opsStatus.scheduledSyncEnabled ? "Active" : "Paused"}
                </Badge>
              </div>
              {opsStatus.configMessage ? (
                <p className="text-muted-foreground text-xs">
                  {opsStatus.configMessage}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canTrigger && stuckInProgressCount > 0 ? (
              <Button
                variant="outline"
                size="sm"
                disabled={clearingStuck}
                onClick={handleClearStuckRuns}
              >
                {clearingStuck ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Mark {stuckInProgressCount} stuck failed
              </Button>
            ) : null}

            {canManageSettings ? (
              <>
                <Button
                  variant={
                    opsStatus.scheduledSyncEnabled ? "outline" : "default"
                  }
                  size="sm"
                  disabled={togglingSchedule}
                  onClick={handleToggleSchedule}
                >
                  {togglingSchedule ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Power className="h-4 w-4" />
                  )}
                  {opsStatus.scheduledSyncEnabled
                    ? "Pause scheduled sync"
                    : "Resume scheduled sync"}
                </Button>
                {!opsStatus.isConfigured ? (
                  <Button variant="default" size="sm" asChild>
                    <Link href="/admin/settings">
                      <Settings className="h-4 w-4" />
                      Configure in Settings
                    </Link>
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : canManageSettings && opsStatus ? (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            disabled={togglingSchedule}
            onClick={handleToggleSchedule}
          >
            {togglingSchedule ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Power className="h-4 w-4" />
            )}
            Pause scheduled sync
          </Button>
        </div>
      ) : null}

      <OciSyncDashboardView
        logs={logs}
        latest={latest}
        selectedLog={selectedLog}
        isPending={isPending}
        selectedServices={selectedServices}
        dryRun={dryRun}
        canTrigger={canTrigger}
        onToggleService={toggleService}
        onSelectAllServices={selectAllServices}
        onClearServices={clearServices}
        onDryRunChange={setDryRun}
        onSync={handleSync}
        onSelectLog={setSelectedLogId}
      />
    </div>
  );
}
