"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/utils/date-format";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/relative-time";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Server,
  Trash2,
  Workflow,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  QueueBacklogJobDto,
  WorkerDashboardDto,
} from "@/interface-adapters/controllers/worker-status.controller";
import {
  clearFailedJobsAction,
  getQueueBacklogAction,
  getWorkerDashboardAction,
  removeJobAction,
  retryFailedJobAction,
  toggleQueuePauseAction,
  toggleScheduledJobAction,
  triggerJobAction,
} from "@/interface-adapters/controllers/worker-status.controller";

import {
  AUTO_REFRESH_INTERVAL,
  formatRelativeTime,
  getOperationalStatus,
  getQueueMeta,
  sumQueueMetric,
} from "./worker-helpers";
import { QueueCard } from "./queue-card";
import { ScheduledJobsSection } from "./scheduled-jobs-section";
import { FailuresSection } from "./failures-section";
import { PartialWarningsSection } from "./partial-warnings-section";

type QueueFilter = "all" | "backlog" | "paused" | "workerless";

type PendingConfirmation =
  | { type: "pause-queue"; queueName: string }
  | { type: "disable-job"; queueName: string; jobName: string }
  | { type: "clear-failed" }
  | null;

function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
        <Card className="border-border/60 overflow-hidden">
          <CardContent className="p-6 sm:p-8">
            <div className="space-y-4">
              <div className="bg-muted h-5 w-32 animate-pulse rounded-full" />
              <div className="bg-muted h-12 w-72 animate-pulse rounded-lg" />
              <div className="bg-muted h-5 w-full max-w-2xl animate-pulse rounded" />
              <div className="grid gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="bg-muted/70 h-24 animate-pulse rounded-2xl"
                  />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardContent className="p-6">
            <div className="space-y-4">
              <div className="bg-muted h-5 w-28 animate-pulse rounded-full" />
              <div className="bg-muted h-10 w-48 animate-pulse rounded-lg" />
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="bg-muted/70 h-20 animate-pulse rounded-2xl"
                  />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="bg-muted h-4 w-24 animate-pulse rounded" />
          <div className="bg-muted h-8 w-56 animate-pulse rounded" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="border-border/60">
              <CardContent className="p-6">
                <div className="space-y-4">
                  <div className="bg-muted h-5 w-32 animate-pulse rounded" />
                  <div className="bg-muted h-16 animate-pulse rounded-xl" />
                  <div className="bg-muted h-20 animate-pulse rounded-xl" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="bg-muted h-4 w-40 animate-pulse rounded" />
          <div className="bg-muted h-8 w-72 animate-pulse rounded" />
        </div>
        <div className="grid gap-6 2xl:grid-cols-[1.12fr_0.88fr]">
          {Array.from({ length: 2 }).map((_, index) => (
            <Card key={index} className="border-border/60">
              <CardContent className="p-6">
                <div className="space-y-4">
                  <div className="bg-muted h-5 w-32 animate-pulse rounded" />
                  <div className="bg-muted h-32 animate-pulse rounded-2xl" />
                  <div className="bg-muted h-32 animate-pulse rounded-2xl" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export function WorkerStatusDashboard() {
  const [data, setData] = useState<WorkerDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [triggeringJob, setTriggeringJob] = useState<string | null>(null);
  const [togglingQueue, setTogglingQueue] = useState<string | null>(null);
  const [togglingJob, setTogglingJob] = useState<string | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [removingJobId, setRemovingJobId] = useState<string | null>(null);
  const [clearingFailed, setClearingFailed] = useState(false);
  const [inspectQueue, setInspectQueue] = useState<string | null>(null);
  const [backlogJobs, setBacklogJobs] = useState<QueueBacklogJobDto[]>([]);
  const [loadingBacklog, setLoadingBacklog] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation>(null);

  const deferredRefreshRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueLanesRef = useRef<HTMLElement | null>(null);
  const incidentsRef = useRef<HTMLElement | null>(null);

  const fetchDashboard = useCallback(
    async (mode: "initial" | "refresh" = "refresh") => {
      if (mode === "initial") {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const result = await getWorkerDashboardAction();
        if (result.success) {
          setData(result.data);
          setError(null);
        } else {
          setError(result.error);
        }
      } catch {
        setError("Failed to fetch worker status");
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLastRefresh(new Date());
      }
    },
    [],
  );

  useEffect(() => {
    void fetchDashboard("initial");
    return () => {
      if (deferredRefreshRef.current) clearTimeout(deferredRefreshRef.current);
    };
  }, [fetchDashboard]);

  useEffect(() => {
    if (!autoRefreshEnabled || inspectQueue !== null) {
      return;
    }

    const intervalId = setInterval(() => {
      void fetchDashboard("refresh");
    }, AUTO_REFRESH_INTERVAL);

    return () => clearInterval(intervalId);
  }, [autoRefreshEnabled, inspectQueue, fetchDashboard]);

  const handleTriggerJob = async (
    queueName: string,
    jobName: string,
    jobKey: string,
  ) => {
    setTriggeringJob(jobKey);

    try {
      const result = await triggerJobAction(queueName, jobName);
      if (result.success) {
        toast.success(`Job "${jobName}" triggered`, {
          description: `Job ID: ${result.data.jobId}`,
        });

        if (deferredRefreshRef.current) {
          clearTimeout(deferredRefreshRef.current);
        }
        deferredRefreshRef.current = setTimeout(() => {
          void fetchDashboard("refresh");
        }, 1000);
      } else {
        toast.error("Failed to trigger job", { description: result.error });
      }
    } catch {
      toast.error("Failed to trigger job");
    } finally {
      setTriggeringJob(null);
    }
  };

  const executeTogglePause = async (queueName: string, pause: boolean) => {
    setTogglingQueue(queueName);
    try {
      const result = await toggleQueuePauseAction(queueName, pause);
      if (result.success) {
        toast.success(`Queue "${queueName}" ${pause ? "paused" : "resumed"}`);
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to toggle queue", { description: result.error });
      }
    } catch {
      toast.error("Failed to toggle queue");
    } finally {
      setTogglingQueue(null);
    }
  };

  const handleTogglePause = (queueName: string, pause: boolean) => {
    if (pause) {
      setPendingConfirmation({ type: "pause-queue", queueName });
      return;
    }
    void executeTogglePause(queueName, false);
  };

  const executeToggleScheduledJob = async (
    queueName: string,
    jobName: string,
    enabled: boolean,
  ) => {
    setTogglingJob(jobName);
    try {
      const result = await toggleScheduledJobAction(
        queueName,
        jobName,
        enabled,
      );
      if (result.success) {
        toast.success(
          `Scheduled job "${jobName}" ${enabled ? "enabled" : "disabled"}`,
        );
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to update scheduled job", {
          description: result.error,
        });
      }
    } catch {
      toast.error("Failed to update scheduled job");
    } finally {
      setTogglingJob(null);
    }
  };

  const handleToggleScheduledJob = (
    queueName: string,
    jobName: string,
    enabled: boolean,
  ) => {
    if (!enabled) {
      setPendingConfirmation({ type: "disable-job", queueName, jobName });
      return;
    }
    void executeToggleScheduledJob(queueName, jobName, true);
  };

  const handleRetryFailedJob = async (queueName: string, jobId: string) => {
    setRetryingJobId(jobId);
    try {
      const result = await retryFailedJobAction(queueName, jobId);
      if (result.success) {
        toast.success("Job queued for retry");
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to retry job", { description: result.error });
      }
    } catch {
      toast.error("Failed to retry job");
    } finally {
      setRetryingJobId(null);
    }
  };

  const handleRemoveFailedJob = async (queueName: string, jobId: string) => {
    setRemovingJobId(jobId);
    try {
      const result = await removeJobAction(queueName, jobId);
      if (result.success) {
        toast.success("Failed job dismissed");
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to dismiss job", { description: result.error });
      }
    } catch {
      toast.error("Failed to dismiss job");
    } finally {
      setRemovingJobId(null);
    }
  };

  const executeClearAllFailed = async () => {
    setClearingFailed(true);
    try {
      const result = await clearFailedJobsAction();
      if (result.success) {
        toast.success(
          `Cleared ${result.data.removedCount} failed job${result.data.removedCount === 1 ? "" : "s"}`,
        );
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to clear failed jobs", {
          description: result.error,
        });
      }
    } catch {
      toast.error("Failed to clear failed jobs");
    } finally {
      setClearingFailed(false);
    }
  };

  const handleConfirmPendingAction = () => {
    const action = pendingConfirmation;
    setPendingConfirmation(null);
    if (!action) return;

    if (action.type === "pause-queue") {
      void executeTogglePause(action.queueName, true);
    } else if (action.type === "disable-job") {
      void executeToggleScheduledJob(action.queueName, action.jobName, false);
    } else if (action.type === "clear-failed") {
      void executeClearAllFailed();
    }
  };

  const handleInspectBacklog = async (queueName: string) => {
    setInspectQueue(queueName);
    setLoadingBacklog(true);
    setBacklogJobs([]);
    try {
      const result = await getQueueBacklogAction(queueName);
      if (result.success) {
        setBacklogJobs(result.data);
      } else {
        toast.error("Failed to inspect queue backlog", {
          description: result.error,
        });
      }
    } catch {
      toast.error("Failed to inspect queue backlog");
    } finally {
      setLoadingBacklog(false);
    }
  };

  const handleCancelBacklogJob = async (queueName: string, jobId: string) => {
    setRemovingJobId(jobId);
    try {
      const result = await removeJobAction(queueName, jobId);
      if (result.success) {
        toast.success("Queued job removed");
        setBacklogJobs((prev) => prev.filter((j) => j.id !== jobId));
        await fetchDashboard("refresh");
      } else {
        toast.error("Failed to remove job", { description: result.error });
      }
    } catch {
      toast.error("Failed to remove job");
    } finally {
      setRemovingJobId(null);
    }
  };

  const queues = data?.queues ?? [];
  const scheduledJobs = [...(data?.scheduledJobs ?? [])].sort((a, b) => {
    if (a.registered !== b.registered) return a.registered ? -1 : 1;
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return a.nextRun - b.nextRun;
  });
  const scheduledJobNames = new Set(scheduledJobs.map((j) => j.name));
  const disabledJobNames = new Set(
    scheduledJobs.filter((j) => !j.enabled).map((j) => j.name),
  );
  const failedJobs = [...(data?.recentFailedJobs ?? [])].sort(
    (a, b) => (b.finishedOn ?? b.timestamp) - (a.finishedOn ?? a.timestamp),
  );

  const activeQueueCount = queues.filter(
    (queue) => queue.hasWorkers && !queue.isPaused,
  ).length;
  const pausedQueueCount = queues.filter((queue) => queue.isPaused).length;
  const workerlessQueueCount = queues.filter(
    (queue) => !queue.hasWorkers,
  ).length;
  const totalWaiting = sumQueueMetric(queues, "waiting");
  const totalActive = sumQueueMetric(queues, "active");
  const totalDelayed = sumQueueMetric(queues, "delayed");
  const totalCompleted = sumQueueMetric(queues, "completed");
  const liveWorkload = totalWaiting + totalActive + totalDelayed;
  const latestFailure = failedJobs[0];
  const nextScheduledJob = scheduledJobs.find(
    (job) => job.registered && job.enabled && job.nextRun > 0,
  );
  const queuesWithBacklog = queues.filter(
    (queue) => queue.metrics.waiting + queue.metrics.delayed > 0,
  ).length;
  const backlogLeader =
    [...queues]
      .sort(
        (a, b) =>
          b.metrics.waiting +
          b.metrics.delayed -
          (a.metrics.waiting + a.metrics.delayed),
      )
      .find((queue) => queue.metrics.waiting + queue.metrics.delayed > 0) ??
    null;

  const operationalStatus = getOperationalStatus({
    redisHealthy: data?.healthy ?? false,
    activeQueueCount,
    totalQueues: queues.length,
    pausedQueueCount,
    failedCount: failedJobs.length,
  });

  const jumpToQueues = (filter: QueueFilter) => {
    setQueueFilter(filter);
    queueLanesRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const jumpToIncidents = () => {
    incidentsRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  type AttentionItem = {
    title: string;
    detail: string;
    tone: "default" | "warning" | "destructive";
    onClick: () => void;
  };

  const attentionItems: AttentionItem[] = (
    [
      error
        ? {
            title: "Refresh issue",
            detail: error,
            tone: "destructive",
            onClick: () => {
              void fetchDashboard("refresh");
            },
          }
        : null,
      workerlessQueueCount > 0
        ? {
            title: "Worker coverage gap",
            detail: `${workerlessQueueCount} queue${workerlessQueueCount === 1 ? "" : "s"} currently have no attached worker.`,
            tone: "warning",
            onClick: () => jumpToQueues("workerless"),
          }
        : null,
      pausedQueueCount > 0
        ? {
            title: "Paused processing",
            detail: `${pausedQueueCount} queue${pausedQueueCount === 1 ? "" : "s"} paused and will not drain until resumed.`,
            tone: "default",
            onClick: () => jumpToQueues("paused"),
          }
        : null,
      backlogLeader
        ? {
            title: "Backlog leader",
            detail: `${getQueueMeta(backlogLeader.name).label} carries ${backlogLeader.metrics.waiting + backlogLeader.metrics.delayed} waiting or delayed jobs.`,
            tone: "default",
            onClick: () => jumpToQueues("backlog"),
          }
        : null,
      latestFailure
        ? {
            title: "Retained failures",
            detail: `${failedJobs.length} retained failure${failedJobs.length === 1 ? "" : "s"}, latest ${formatRelativeTime(latestFailure.finishedOn ?? latestFailure.timestamp)}.`,
            tone: "warning",
            onClick: jumpToIncidents,
          }
        : null,
    ] as (AttentionItem | null)[]
  ).filter((item): item is AttentionItem => item !== null);

  const filteredQueues = queues.filter((queue) => {
    if (queueFilter === "backlog") {
      return queue.metrics.waiting + queue.metrics.delayed > 0;
    }
    if (queueFilter === "paused") {
      return queue.isPaused;
    }
    if (queueFilter === "workerless") {
      return !queue.hasWorkers;
    }
    return true;
  });

  const filterButtons: { id: QueueFilter; label: string; count: number }[] = [
    { id: "all", label: "All lanes", count: queues.length },
    { id: "backlog", label: "With backlog", count: queuesWithBacklog },
    { id: "paused", label: "Paused", count: pausedQueueCount },
    { id: "workerless", label: "Without worker", count: workerlessQueueCount },
  ];

  const isPollingPaused = !autoRefreshEnabled || inspectQueue !== null;

  return (
    <PermissionGuard
      permission={PERMISSIONS.SETTINGS_MANAGE}
      fallback={
        <div className="flex min-h-[400px] items-center justify-center">
          <div className="text-center">
            <h2 className="text-2xl font-semibold">Access denied</h2>
            <p className="text-muted-foreground mt-2">
              You need the settings:manage permission to view worker status.
            </p>
          </div>
        </div>
      }
    >
      <div className="space-y-8">
        {loading && !data ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
              <div className="surface-obsidian relative overflow-hidden rounded-xl shadow-lg">
                <div className="relative p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="border-white/20 bg-white/10 text-white hover:bg-white/10">
                      Admin only
                    </Badge>
                    <Badge
                      className={cn(
                        "gap-1 hover:bg-white/10",
                        operationalStatus.badgeClassName,
                      )}
                    >
                      {operationalStatus.state === "healthy" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : operationalStatus.state === "degraded" ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {operationalStatus.label}
                    </Badge>
                    <Badge className="border-white/20 bg-white/10 text-header-foreground hover:bg-white/10">
                      Redis: {data?.healthy ? "Connected" : "Unreachable"}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => setAutoRefreshEnabled((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                    >
                      {autoRefreshEnabled ? (
                        <Pause className="h-3 w-3" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                      {autoRefreshEnabled
                        ? "Auto-refresh 30s"
                        : "Auto-refresh paused"}
                    </button>
                  </div>

                  <div className="mt-6 space-y-2">
                    <p className="text-xs font-medium tracking-[0.22em] text-header-muted uppercase">
                      Background Operations
                    </p>
                    <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                      Worker control plane
                    </h1>
                    <p className="max-w-2xl text-sm leading-6 text-header-muted">
                      {operationalStatus.detail}
                    </p>
                  </div>

                  <div className="mt-8 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-sm font-medium text-header-foreground">
                        <Server className="h-4 w-4" />
                        Coverage
                      </div>
                      <p className="mt-3 text-3xl font-semibold text-white tabular-nums">
                        {activeQueueCount}/{queues.length || 0}
                      </p>
                      <p className="mt-1 text-xs text-header-muted">
                        queues actively processing
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-sm font-medium text-header-foreground">
                        <Workflow className="h-4 w-4" />
                        Live workload
                      </div>
                      <p className="mt-3 text-3xl font-semibold text-white tabular-nums">
                        {liveWorkload}
                      </p>
                      <p className="mt-1 text-xs text-header-muted">
                        waiting, active, and delayed
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-sm font-medium text-header-foreground">
                        <AlertCircle className="h-4 w-4" />
                        Retained failures
                      </div>
                      <p className="mt-3 text-3xl font-semibold text-white tabular-nums">
                        {failedJobs.length}
                      </p>
                      <p className="mt-1 text-xs text-header-muted">
                        failed jobs awaiting review
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Card className="border-border/60 overflow-hidden shadow-sm">
                <CardHeader className="space-y-2 pb-4">
                  <div className="flex items-center justify-between gap-3">
                    <Badge variant="outline">Operations pulse</Badge>
                    <Badge variant={refreshing ? "secondary" : "outline"}>
                      {refreshing
                        ? "Refreshing"
                        : isPollingPaused
                          ? "Polling paused"
                          : "Live snapshot"}
                    </Badge>
                  </div>
                  <CardTitle className="text-xl tracking-tight">
                    Snapshot & attention
                  </CardTitle>
                  <CardDescription>
                    Refresh timing, next schedule, and actionable alerts.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="bg-muted/20 rounded-xl border p-3.5">
                      <p className="text-muted-foreground text-[11px] font-medium tracking-[0.14em] uppercase">
                        Last refresh
                      </p>
                      <p className="mt-1.5 text-xl font-semibold tabular-nums">
                        {lastRefresh ? formatTime(lastRefresh) : "—"}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {isPollingPaused
                          ? "Auto-refresh paused"
                          : "Refreshes every 30s"}
                      </p>
                    </div>
                    <div className="bg-muted/20 rounded-xl border p-3.5">
                      <p className="text-muted-foreground text-[11px] font-medium tracking-[0.14em] uppercase">
                        Next automation
                      </p>
                      <p className="mt-1.5 text-xl font-semibold">
                        {nextScheduledJob ? (
                          <RelativeTime
                            value={nextScheduledJob.nextRun}
                            compact
                          />
                        ) : (
                          "Idle"
                        )}
                      </p>
                      <p className="text-muted-foreground mt-1 truncate text-xs">
                        {nextScheduledJob
                          ? nextScheduledJob.name
                          : "No active schedules"}
                      </p>
                    </div>
                    <div className="bg-muted/20 rounded-xl border p-3.5">
                      <p className="text-muted-foreground text-[11px] font-medium tracking-[0.14em] uppercase">
                        Queue issues
                      </p>
                      <p className="mt-1.5 text-xl font-semibold tabular-nums">
                        {pausedQueueCount + workerlessQueueCount}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        paused or workerless
                      </p>
                    </div>
                    <div className="bg-muted/20 rounded-xl border p-3.5">
                      <p className="text-muted-foreground text-[11px] font-medium tracking-[0.14em] uppercase">
                        Retained completions
                      </p>
                      <p className="mt-1.5 text-xl font-semibold tabular-nums">
                        {totalCompleted}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        in queue history
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">Needs attention</p>
                      <Badge
                        variant={
                          attentionItems.length > 0
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {attentionItems.length}
                      </Badge>
                    </div>

                    {attentionItems.length === 0 ? (
                      <div className="bg-muted/20 rounded-xl border border-dashed px-4 py-4 text-sm">
                        <p className="font-medium">No immediate actions</p>
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          Workers, schedules, and failures are clear.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {attentionItems.map((item) => (
                          <button
                            key={item.title}
                            type="button"
                            onClick={item.onClick}
                            className={cn(
                              "w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                              item.tone === "destructive"
                                ? "border-rose-200 bg-rose-50/80 hover:bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/40 dark:hover:bg-rose-950/60"
                                : item.tone === "warning"
                                  ? "border-amber-200 bg-amber-50/80 hover:bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/40 dark:hover:bg-amber-950/60"
                                  : "border-border/70 bg-muted/20 hover:bg-muted/40",
                            )}
                          >
                            <p className="text-sm font-medium">{item.title}</p>
                            <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                              {item.detail}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 gap-2"
                      onClick={() => void fetchDashboard("refresh")}
                      disabled={loading || refreshing}
                    >
                      <RefreshCw
                        className={cn(
                          "h-4 w-4",
                          refreshing ? "animate-spin" : "",
                        )}
                      />
                      Refresh
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={
                        autoRefreshEnabled
                          ? "Pause auto-refresh"
                          : "Resume auto-refresh"
                      }
                      title={
                        autoRefreshEnabled
                          ? "Pause auto-refresh"
                          : "Resume auto-refresh"
                      }
                      onClick={() => setAutoRefreshEnabled((prev) => !prev)}
                    >
                      {autoRefreshEnabled ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <section ref={queueLanesRef} className="scroll-mt-6 space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
                    Queue Lanes
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                    Queue status by worker lane
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filterButtons.map((btn) => {
                    const isActive = queueFilter === btn.id;
                    return (
                      <Button
                        key={btn.id}
                        type="button"
                        size="sm"
                        variant={isActive ? "default" : "outline"}
                        className="h-8 gap-1.5 rounded-full text-xs"
                        onClick={() => setQueueFilter(btn.id)}
                      >
                        <span>{btn.label}</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                            isActive
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {btn.count}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              {queues.length === 0 ? (
                <Card className="border-dashed shadow-sm">
                  <CardContent className="flex min-h-40 items-center justify-center px-6 text-center">
                    <div>
                      <p className="font-medium">No queues reported</p>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Start the worker process or refresh after BullMQ queues
                        are registered.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ) : filteredQueues.length === 0 ? (
                <Card className="border-dashed shadow-sm">
                  <CardContent className="flex min-h-32 flex-col items-center justify-center gap-3 px-6 text-center">
                    <p className="text-muted-foreground text-sm">
                      No queues match the selected filter.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setQueueFilter("all")}
                    >
                      Show all queues
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {filteredQueues.map((queue) => (
                    <QueueCard
                      key={queue.name}
                      queue={queue}
                      isToggling={togglingQueue === queue.name}
                      onTogglePause={handleTogglePause}
                      onInspectBacklog={handleInspectBacklog}
                    />
                  ))}
                </div>
              )}
            </section>

            <section ref={incidentsRef} className="scroll-mt-6 space-y-4">
              <div>
                <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
                  Automation & Incidents
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight">
                  Recurring jobs and failure history
                </h2>
              </div>

              <div className="grid gap-6 2xl:grid-cols-[1.12fr_0.88fr]">
                <ScheduledJobsSection
                  jobs={scheduledJobs}
                  triggeringJob={triggeringJob}
                  togglingJob={togglingJob}
                  onTrigger={handleTriggerJob}
                  onToggleEnabled={handleToggleScheduledJob}
                />
                <FailuresSection
                  jobs={failedJobs}
                  scheduledJobNames={scheduledJobNames}
                  disabledJobNames={disabledJobNames}
                  referenceTimestamp={lastRefresh?.getTime() ?? 0}
                  retryingJobId={retryingJobId}
                  removingJobId={removingJobId}
                  clearingFailed={clearingFailed}
                  togglingJob={togglingJob}
                  onRetryJob={handleRetryFailedJob}
                  onRemoveJob={handleRemoveFailedJob}
                  onClearAllFailed={() =>
                    setPendingConfirmation({ type: "clear-failed" })
                  }
                  onDisableJob={(queueName, jobName) =>
                    handleToggleScheduledJob(queueName, jobName, false)
                  }
                />
              </div>
            </section>

            <PartialWarningsSection
              warnings={data?.recentCompletedWarnings ?? []}
            />
          </>
        )}

        <Dialog
          open={inspectQueue !== null}
          onOpenChange={(open) => {
            if (!open) setInspectQueue(null);
          }}
        >
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                Queue backlog:{" "}
                {inspectQueue ? getQueueMeta(inspectQueue).label : ""}
              </DialogTitle>
              <DialogDescription>
                Active, waiting, and delayed jobs currently queued in Redis.
              </DialogDescription>
            </DialogHeader>

            {loadingBacklog ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
              </div>
            ) : backlogJobs.length === 0 ? (
              <div className="text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
                No active, waiting, or delayed jobs found in this queue.
              </div>
            ) : (
              <ScrollArea className="max-h-96 pr-3">
                <div className="space-y-3">
                  {backlogJobs.map((job) => (
                    <div
                      key={`${job.queueName}-${job.id}`}
                      className="bg-muted/20 rounded-xl border p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-medium">
                            {job.name}
                          </span>
                          <Badge variant="outline" className="capitalize">
                            {job.state}
                          </Badge>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={removingJobId === job.id}
                          onClick={() =>
                            handleCancelBacklogJob(job.queueName, job.id)
                          }
                        >
                          {removingJobId === job.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Remove
                        </Button>
                      </div>
                      <p className="text-muted-foreground mt-1 text-xs">
                        ID: <span className="font-mono">{job.id}</span> · Queued{" "}
                        <RelativeTime value={job.timestamp} compact />
                      </p>
                      {job.data !== undefined ? (
                        <pre className="bg-background/80 mt-2 max-h-24 overflow-auto rounded border p-2 text-[11px]">
                          {JSON.stringify(job.data, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog
          open={pendingConfirmation !== null}
          onOpenChange={(open) => {
            if (!open) setPendingConfirmation(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {pendingConfirmation?.type === "pause-queue"
                  ? `Pause ${getQueueMeta(pendingConfirmation.queueName).label} queue?`
                  : pendingConfirmation?.type === "disable-job"
                    ? `Disable scheduled job "${pendingConfirmation.jobName}"?`
                    : `Clear all ${failedJobs.length} failed job${failedJobs.length === 1 ? "" : "s"}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pendingConfirmation?.type === "pause-queue"
                  ? "Workers will stop picking up new jobs from this queue until it is resumed."
                  : pendingConfirmation?.type === "disable-job"
                    ? "This recurring job will be removed from Redis and will not run on schedule until re-enabled."
                    : "This permanently removes all retained failed jobs across all queues from Redis."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className={
                  pendingConfirmation?.type === "clear-failed"
                    ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    : undefined
                }
                onClick={handleConfirmPendingAction}
              >
                {pendingConfirmation?.type === "pause-queue"
                  ? "Pause queue"
                  : pendingConfirmation?.type === "disable-job"
                    ? "Disable schedule"
                    : "Clear all"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PermissionGuard>
  );
}
