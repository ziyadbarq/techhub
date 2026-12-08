"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/utils/date-format";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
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
  removeFailedJobAction,
  retryFailedJobAction,
  toggleQueuePauseAction,
  toggleScheduledJobAction,
  triggerJobAction,
} from "@/interface-adapters/controllers/worker-status.controller";

import {
  AUTO_REFRESH_INTERVAL,
  formatRelativeTime,
  getQueueMeta,
  sumQueueMetric,
} from "./worker-helpers";
import { QueueCard } from "./queue-card";
import { ScheduledJobsSection } from "./scheduled-jobs-section";
import { FailuresSection } from "./failures-section";
import { PartialWarningsSection } from "./partial-warnings-section";

function SummaryCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "slate",
}: {
  icon: typeof ShieldCheck;
  label: string;
  value: string;
  detail: string;
  tone?: "emerald" | "sky" | "amber" | "rose" | "slate";
}) {
  const toneStyles = {
    emerald: {
      card: "border-emerald-200/70 bg-emerald-50/60 dark:border-emerald-800/50 dark:bg-emerald-950/40",
      icon: "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-400",
      eyebrow: "text-emerald-900/70 dark:text-emerald-400/80",
    },
    sky: {
      card: "border-sky-200/70 bg-sky-50/60 dark:border-sky-800/50 dark:bg-sky-950/40",
      icon: "border-sky-200 bg-sky-100 text-sky-700 dark:border-sky-800 dark:bg-sky-900/60 dark:text-sky-400",
      eyebrow: "text-sky-900/70 dark:text-sky-400/80",
    },
    amber: {
      card: "border-amber-200/70 bg-amber-50/70 dark:border-amber-800/50 dark:bg-amber-950/40",
      icon: "border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-800 dark:bg-amber-900/60 dark:text-amber-400",
      eyebrow: "text-amber-900/70 dark:text-amber-400/80",
    },
    rose: {
      card: "border-rose-200/70 bg-rose-50/60 dark:border-rose-800/50 dark:bg-rose-950/40",
      icon: "border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-800 dark:bg-rose-900/60 dark:text-rose-400",
      eyebrow: "text-rose-900/70 dark:text-rose-400/80",
    },
    slate: {
      card: "border-border/70 bg-card",
      icon: "border-border bg-muted text-foreground",
      eyebrow: "text-foreground/70",
    },
  }[tone];

  return (
    <Card className={cn("overflow-hidden shadow-sm", toneStyles.card)}>
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-2xl border shadow-sm",
              toneStyles.icon,
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-2">
            <p
              className={cn(
                "text-xs font-medium tracking-[0.18em] uppercase",
                toneStyles.eyebrow,
              )}
            >
              {label}
            </p>
            <p className="text-3xl font-semibold tracking-tight">{value}</p>
            <CardDescription className="text-sm leading-relaxed">
              {detail}
            </CardDescription>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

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
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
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

      <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="border-border/60">
            <CardContent className="p-5">
              <div className="space-y-3">
                <div className="bg-muted h-4 w-24 animate-pulse rounded" />
                <div className="bg-muted h-8 w-20 animate-pulse rounded" />
                <div className="bg-muted h-4 w-full animate-pulse rounded" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="bg-muted h-4 w-24 animate-pulse rounded" />
          <div className="bg-muted h-8 w-56 animate-pulse rounded" />
        </div>
        <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="border-border/60">
              <CardContent className="p-6">
                <div className="space-y-4">
                  <div className="bg-muted h-5 w-32 animate-pulse rounded" />
                  <div className="bg-muted h-24 animate-pulse rounded-xl" />
                  <div className="bg-muted h-28 animate-pulse rounded-xl" />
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
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deferredRefreshRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    intervalRef.current = setInterval(() => {
      void fetchDashboard("refresh");
    }, AUTO_REFRESH_INTERVAL);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (deferredRefreshRef.current) clearTimeout(deferredRefreshRef.current);
    };
  }, [fetchDashboard]);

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

  const handleTogglePause = async (queueName: string, pause: boolean) => {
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

  const handleToggleScheduledJob = async (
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
      const result = await removeFailedJobAction(queueName, jobId);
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

  const handleClearAllFailed = async () => {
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
      const result = await removeFailedJobAction(queueName, jobId);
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
    (job) => job.enabled && job.nextRun > 0,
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
  const impactedFailureQueues = new Set(failedJobs.map((job) => job.queueName))
    .size;
  const attentionItems = [
    error
      ? {
          title: "Refresh issue",
          detail: error,
          tone: "destructive" as const,
        }
      : null,
    workerlessQueueCount > 0
      ? {
          title: "Worker coverage gap",
          detail: `${workerlessQueueCount} queue${workerlessQueueCount === 1 ? "" : "s"} currently have no attached worker.`,
          tone: "warning" as const,
        }
      : null,
    pausedQueueCount > 0
      ? {
          title: "Paused processing",
          detail: `${pausedQueueCount} queue${pausedQueueCount === 1 ? "" : "s"} are paused and will not drain until resumed.`,
          tone: "default" as const,
        }
      : null,
    backlogLeader
      ? {
          title: "Backlog leader",
          detail: `${getQueueMeta(backlogLeader.name).label} carries ${backlogLeader.metrics.waiting + backlogLeader.metrics.delayed} waiting or delayed jobs.`,
          tone: "default" as const,
        }
      : null,
    latestFailure
      ? {
          title: "Retained failures",
          detail: `${failedJobs.length} retained failure${failedJobs.length === 1 ? "" : "s"} with the latest ${formatRelativeTime(latestFailure.finishedOn ?? latestFailure.timestamp)}.`,
          tone: "warning" as const,
        }
      : null,
  ].filter(
    (
      item,
    ): item is {
      title: string;
      detail: string;
      tone: "default" | "warning" | "destructive";
    } => Boolean(item),
  );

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
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
          <Card className="relative overflow-hidden border-0 bg-[linear-gradient(135deg,#0f172a_0%,#111827_38%,#052e2b_100%)] text-white shadow-lg">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.22),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(250,204,21,0.18),transparent_34%)]" />
            <CardContent className="relative p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-white/20 bg-white/10 text-white hover:bg-white/10">
                  Admin only
                </Badge>
                <Badge
                  className={cn(
                    "gap-1 border-white/20 text-white hover:bg-white/10",
                    data?.healthy ? "bg-emerald-500/20" : "bg-rose-500/20",
                  )}
                >
                  {data?.healthy ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {data?.healthy ? "Healthy" : "Needs attention"}
                </Badge>
                <Badge className="border-white/20 bg-white/10 text-white hover:bg-white/10">
                  <RefreshCw className="mr-1 h-3.5 w-3.5" />
                  Auto-refresh 30s
                </Badge>
              </div>

              <div className="mt-6 space-y-4">
                <div>
                  <p className="text-xs font-medium tracking-[0.22em] text-slate-300 uppercase">
                    Background Operations
                  </p>
                  <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                    Worker control plane
                  </h1>
                </div>
                <p className="max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">
                  Run the worker fleet like an operations surface: check queue
                  posture, spot backlog and failures early, and launch recurring
                  jobs without leaving the admin area.
                </p>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                    <Server className="h-4 w-4" />
                    Coverage
                  </div>
                  <p className="mt-3 text-3xl font-semibold">
                    {activeQueueCount}/{queues.length || 0}
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    queues actively processing
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                    <Workflow className="h-4 w-4" />
                    Live workload
                  </div>
                  <p className="mt-3 text-3xl font-semibold">{liveWorkload}</p>
                  <p className="mt-1 text-sm text-slate-300">
                    waiting, active, and delayed jobs
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                    <AlertCircle className="h-4 w-4" />
                    Incident pressure
                  </div>
                  <p className="mt-3 text-3xl font-semibold">
                    {failedJobs.length}
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    retained failed jobs for review
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60 via-background to-background overflow-hidden bg-gradient-to-b from-amber-50/80 shadow-sm dark:from-amber-950/30">
            <CardHeader className="space-y-2 pb-4">
              <div className="flex items-center justify-between gap-3">
                <Badge variant="outline" className="bg-background/80">
                  Operations pulse
                </Badge>
                <Badge
                  variant={refreshing ? "secondary" : "outline"}
                  className="bg-background/80"
                >
                  {refreshing ? "Refreshing" : "Live snapshot"}
                </Badge>
              </div>
              <CardTitle className="text-2xl tracking-tight">
                Keep the worker plane steady
              </CardTitle>
              <CardDescription className="leading-relaxed">
                This panel surfaces refresh timing, automation horizon, and the
                most important items that need an operator decision.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <div className="bg-background/85 rounded-2xl border p-4 shadow-sm">
                  <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                    Last refresh
                  </p>
                  <p className="mt-2 text-2xl font-semibold">
                    {lastRefresh ? formatTime(lastRefresh) : "Not refreshed"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {refreshing
                      ? "Pulling fresh queue and worker data now."
                      : "Dashboard refreshes automatically every 30 seconds."}
                  </p>
                </div>
                <div className="bg-background/85 rounded-2xl border p-4 shadow-sm">
                  <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                    Next automation
                  </p>
                  <p className="mt-2 text-2xl font-semibold">
                    {nextScheduledJob
                      ? formatRelativeTime(nextScheduledJob.nextRun)
                      : "Idle"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {nextScheduledJob
                      ? `${nextScheduledJob.name} on ${getQueueMeta(nextScheduledJob.queueName).label}`
                      : "No recurring jobs are currently registered."}
                  </p>
                </div>
                <div className="bg-background/85 rounded-2xl border p-4 shadow-sm">
                  <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                    Queue posture
                  </p>
                  <p className="mt-2 text-2xl font-semibold">
                    {pausedQueueCount + workerlessQueueCount}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    paused or workerless queues requiring manual review
                  </p>
                </div>
                <div className="bg-background/85 rounded-2xl border p-4 shadow-sm">
                  <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                    Retained completions
                  </p>
                  <p className="mt-2 text-2xl font-semibold">
                    {totalCompleted}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    completed jobs currently represented in queue history
                  </p>
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium">Needs attention</p>
                  <Badge
                    variant={
                      attentionItems.length > 0 ? "destructive" : "secondary"
                    }
                  >
                    {attentionItems.length}
                  </Badge>
                </div>

                {attentionItems.length === 0 ? (
                  <div className="bg-background/70 rounded-2xl border border-dashed px-4 py-5 text-sm">
                    <p className="font-medium">No immediate actions queued</p>
                    <p className="text-muted-foreground mt-1 leading-relaxed">
                      Workers, schedules, and retained failures are all in a
                      comfortable state right now.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {attentionItems.map((item) => (
                      <div
                        key={item.title}
                        className={cn(
                          "rounded-2xl border px-4 py-3 shadow-sm",
                          item.tone === "destructive"
                            ? "border-rose-200 bg-rose-50/80 dark:border-rose-800/60 dark:bg-rose-950/40"
                            : item.tone === "warning"
                              ? "border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/40"
                              : "border-border/70 bg-background/85",
                        )}
                      >
                        <p className="text-sm font-medium">{item.title}</p>
                        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Button
                variant="outline"
                className="bg-background/90 w-full gap-2"
                onClick={() => void fetchDashboard("refresh")}
                disabled={loading || refreshing}
              >
                <RefreshCw
                  className={cn("h-4 w-4", refreshing ? "animate-spin" : "")}
                />
                Refresh dashboard
              </Button>
            </CardContent>
          </Card>
        </div>

        {loading && !data ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
              <SummaryCard
                icon={ShieldCheck}
                label="Operational health"
                value={data?.healthy ? "Stable" : "Watch"}
                detail={
                  data?.healthy
                    ? "Queues and workers are responding normally."
                    : "One or more queues need intervention or a worker reconnect."
                }
                tone={data?.healthy ? "emerald" : "rose"}
              />
              <SummaryCard
                icon={Activity}
                label="Queue pressure"
                value={
                  backlogLeader
                    ? getQueueMeta(backlogLeader.name).label
                    : "Balanced"
                }
                detail={
                  backlogLeader
                    ? `${backlogLeader.metrics.waiting + backlogLeader.metrics.delayed} waiting or delayed jobs across ${queuesWithBacklog} active backlog lane${queuesWithBacklog === 1 ? "" : "s"}.`
                    : "No queue currently carries waiting or delayed work."
                }
                tone={queuesWithBacklog > 0 ? "sky" : "emerald"}
              />
              <SummaryCard
                icon={Clock}
                label="Automation horizon"
                value={
                  nextScheduledJob
                    ? formatRelativeTime(nextScheduledJob.nextRun)
                    : "Idle"
                }
                detail={
                  nextScheduledJob
                    ? `${nextScheduledJob.name} is the next recurring job to fire.`
                    : "No scheduled jobs are currently registered."
                }
                tone={scheduledJobs.length > 0 ? "amber" : "slate"}
              />
              <SummaryCard
                icon={AlertCircle}
                label="Failure spread"
                value={`${impactedFailureQueues}`}
                detail={
                  latestFailure
                    ? `${failedJobs.length} retained failure${failedJobs.length === 1 ? "" : "s"} with the latest ${formatRelativeTime(
                        latestFailure.finishedOn ?? latestFailure.timestamp,
                      )}.`
                    : "No failed jobs in the retained history window."
                }
                tone={failedJobs.length > 0 ? "rose" : "emerald"}
              />
            </div>

            <section className="space-y-4">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
                    Queue Lanes
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                    Queue status by worker lane
                  </h2>
                  <p className="text-muted-foreground mt-2 max-w-3xl text-sm leading-relaxed">
                    Each queue card shows live posture, backlog concentration,
                    and failure density so you can decide whether to intervene
                    or let the automation continue.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="bg-background/80">
                    {queuesWithBacklog} with backlog
                  </Badge>
                  <Badge variant="outline" className="bg-background/80">
                    {pausedQueueCount} paused
                  </Badge>
                  <Badge variant="outline" className="bg-background/80">
                    {workerlessQueueCount} without worker
                  </Badge>
                </div>
              </div>

              {queues.length === 0 ? (
                <Card className="border-dashed shadow-sm">
                  <CardContent className="flex min-h-44 items-center justify-center px-6 text-center">
                    <div>
                      <p className="font-medium">No queues reported</p>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Start the worker process or refresh the dashboard after
                        BullMQ queues have been registered.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                  {queues.map((queue) => (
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

            <section className="space-y-4">
              <div>
                <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
                  Automation & Incidents
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                  Recurring jobs and failure history
                </h2>
                <p className="text-muted-foreground mt-2 max-w-3xl text-sm leading-relaxed">
                  Schedule visibility and incident review sit side-by-side so
                  you can correlate what should run next with what has recently
                  gone wrong.
                </p>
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
                  onClearAllFailed={handleClearAllFailed}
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
                        {formatRelativeTime(job.timestamp)}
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
      </div>
    </PermissionGuard>
  );
}
