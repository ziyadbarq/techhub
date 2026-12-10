"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Loader2,
  RotateCcw,
  Settings,
  Trash2,
} from "lucide-react";
import type { FailedJobDto } from "@/interface-adapters/controllers/worker-status.controller";
import {
  formatAbsoluteTime,
  getQueueMeta,
  summarizeError,
} from "./worker-helpers";

type FailureGroup = {
  groupKey: string;
  queueName: string;
  jobName: string;
  reason: string;
  count: number;
  latest: FailedJobDto;
  jobs: FailedJobDto[];
};

export function FailuresSection({
  jobs,
  scheduledJobNames,
  disabledJobNames,
  referenceTimestamp,
  retryingJobId,
  removingJobId,
  clearingFailed,
  togglingJob,
  onRetryJob,
  onRemoveJob,
  onClearAllFailed,
  onDisableJob,
}: {
  jobs: FailedJobDto[];
  scheduledJobNames: Set<string>;
  disabledJobNames: Set<string>;
  referenceTimestamp: number;
  retryingJobId: string | null;
  removingJobId: string | null;
  clearingFailed: boolean;
  togglingJob: string | null;
  onRetryJob: (queueName: string, jobId: string) => void;
  onRemoveJob: (queueName: string, jobId: string) => void;
  onClearAllFailed: () => void;
  onDisableJob: (queueName: string, jobName: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [groupedMode, setGroupedMode] = useState(true);

  const groupedFailures = useMemo<FailureGroup[]>(() => {
    const map = new Map<string, FailureGroup>();
    for (const job of jobs) {
      const normalizedReason = (job.failedReason ?? "Unknown error").trim();
      const groupKey = `${job.queueName}::${job.name}::${normalizedReason}`;
      const existing = map.get(groupKey);
      if (existing) {
        existing.count += 1;
        existing.jobs.push(job);
      } else {
        map.set(groupKey, {
          groupKey,
          queueName: job.queueName,
          jobName: job.name,
          reason: normalizedReason,
          count: 1,
          latest: job,
          jobs: [job],
        });
      }
    }
    return Array.from(map.values());
  }, [jobs]);

  const latestFailure = jobs[0];
  const persistentFailures = jobs.filter((job) => job.attemptsMade >= 3).length;
  const impactedQueues = new Set(jobs.map((job) => job.queueName)).size;
  const weekOldFailures = jobs.filter(
    (job) =>
      referenceTimestamp - (job.finishedOn ?? job.timestamp) >
      7 * 24 * 60 * 60 * 1000,
  ).length;

  const displayItems = groupedMode
    ? groupedFailures.map((g) => ({
        key: g.groupKey,
        job: g.latest,
        count: g.count,
      }))
    : jobs.map((j) => ({
        key: `${j.queueName}-${j.id}`,
        job: j,
        count: 1,
      }));

  return (
    <Card className="border-border/60 overflow-hidden shadow-sm">
      <CardHeader className="bg-muted/20 space-y-4 border-b pb-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <AlertCircle className="text-muted-foreground h-5 w-5" />
              <CardTitle>Recent failures</CardTitle>
              <Badge variant={jobs.length > 0 ? "destructive" : "secondary"}>
                {jobs.length}
              </Badge>
              {groupedMode && groupedFailures.length < jobs.length ? (
                <Badge variant="outline">{groupedFailures.length} unique</Badge>
              ) : null}
            </div>
            <CardDescription className="mt-2 text-sm leading-relaxed">
              Inspect retried jobs, retry or dismiss failures, or disable a
              misconfigured recurring job directly.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {jobs.length > 0 ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setGroupedMode((prev) => !prev)}
                >
                  <Layers className="h-4 w-4" />
                  {groupedMode ? "Show all" : "Group similar"}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={clearingFailed}
                  onClick={onClearAllFailed}
                >
                  {clearingFailed ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Clear all
                </Button>
              </>
            ) : null}
            <div className="bg-background/80 rounded-2xl border px-4 py-2 text-sm shadow-sm">
              <p className="text-muted-foreground text-[11px] uppercase">
                Latest failure
              </p>
              <p className="mt-0.5 font-semibold">
                {latestFailure ? (
                  <RelativeTime
                    value={latestFailure.finishedOn ?? latestFailure.timestamp}
                    compact
                  />
                ) : (
                  "Clean"
                )}
              </p>
            </div>
          </div>
        </div>

        {jobs.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="bg-background/85 rounded-2xl border p-3 shadow-sm">
              <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                Persistent
              </p>
              <p className="mt-2 text-2xl font-semibold">
                {persistentFailures}
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                failures with 3 or more attempts
              </p>
            </div>
            <div className="bg-background/85 rounded-2xl border p-3 shadow-sm">
              <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                Impacted queues
              </p>
              <p className="mt-2 text-2xl font-semibold">{impactedQueues}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                queues represented in retained failures
              </p>
            </div>
            <div className="bg-background/85 rounded-2xl border p-3 shadow-sm">
              <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                Older than 7d
              </p>
              <p className="mt-2 text-2xl font-semibold">{weekOldFailures}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                failures still visible in history
              </p>
            </div>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="p-6">
        {jobs.length === 0 ? (
          <div className="bg-muted/20 flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed px-6 text-center">
            <CheckCircle2 className="mb-3 h-6 w-6 text-emerald-500" />
            <p className="font-medium">No recent failures</p>
            <p className="text-muted-foreground mt-1 text-sm">
              The retained job history is currently clean.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {displayItems.map(({ key, job, count }) => {
              const failureTime = job.finishedOn ?? job.timestamp;
              const isExpanded = expandedId === key;
              const isConfigError =
                (job.failedReason ?? "").includes("System Settings") ||
                (job.failedReason ?? "").includes("OCI_WEBHOOK_TOKEN") ||
                (job.failedReason ?? "").includes("not configured");
              const canDisableJob =
                scheduledJobNames.has(job.name) &&
                !disabledJobNames.has(job.name);
              const severity =
                job.attemptsMade >= 3
                  ? {
                      border: "border-rose-200 dark:border-rose-800/60",
                      rail: "bg-rose-500",
                      badge:
                        "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400",
                    }
                  : {
                      border: "border-amber-200 dark:border-amber-800/60",
                      rail: "bg-amber-500",
                      badge:
                        "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400",
                    };

              return (
                <Collapsible
                  key={key}
                  open={isExpanded}
                  onOpenChange={(open) => setExpandedId(open ? key : null)}
                >
                  <div
                    className={cn(
                      "bg-background/85 relative overflow-hidden rounded-2xl border shadow-sm",
                      severity.border,
                    )}
                  >
                    <div
                      className={cn(
                        "absolute inset-y-0 left-0 w-1.5",
                        severity.rail,
                      )}
                    />
                    <CollapsibleTrigger asChild>
                      <button className="w-full p-4 pl-5 text-left">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className="capitalize">
                                {getQueueMeta(job.queueName).label}
                              </Badge>
                              <Badge
                                variant="outline"
                                className={severity.badge}
                              >
                                {job.attemptsMade} attempt
                                {job.attemptsMade === 1 ? "" : "s"}
                              </Badge>
                              {count > 1 ? (
                                <Badge variant="destructive">
                                  ×{count} occurrences
                                </Badge>
                              ) : null}
                            </div>
                            <div>
                              <p className="font-mono text-sm font-medium">
                                {job.name}
                              </p>
                              <p className="text-muted-foreground mt-1 text-sm">
                                {summarizeError(job.failedReason)}
                              </p>
                            </div>
                            <p className="text-muted-foreground text-xs">
                              <RelativeTime value={failureTime} compact /> ·{" "}
                              {formatAbsoluteTime(failureTime)}
                            </p>
                          </div>

                          <div className="text-muted-foreground flex items-center gap-2 text-sm">
                            <span>{isExpanded ? "Hide" : "Details"}</span>
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </div>
                        </div>
                      </button>
                    </CollapsibleTrigger>

                    <CollapsibleContent>
                      <div className="space-y-3 px-5 pb-5">
                        <ScrollArea className="bg-muted/20 max-h-48 rounded-lg border">
                          <pre className="p-4 text-xs leading-relaxed break-all whitespace-pre-wrap">
                            {job.failedReason ?? "Unknown error"}
                          </pre>
                        </ScrollArea>

                        {job.stacktrace && job.stacktrace.length > 0 ? (
                          <ScrollArea className="bg-muted/20 max-h-36 rounded-lg border">
                            <pre className="text-muted-foreground p-3 text-[11px] leading-relaxed break-all whitespace-pre-wrap">
                              {job.stacktrace.join("\n")}
                            </pre>
                          </ScrollArea>
                        ) : null}

                        {job.data !== undefined ? (
                          <div className="bg-muted/20 rounded-lg border p-3">
                            <p className="text-muted-foreground mb-1 text-[11px] font-medium uppercase">
                              Job payload (ID: {job.id})
                            </p>
                            <pre className="max-h-28 overflow-auto text-[11px] leading-relaxed">
                              {JSON.stringify(job.data, null, 2)}
                            </pre>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={retryingJobId === job.id}
                            onClick={() => onRetryJob(job.queueName, job.id)}
                          >
                            {retryingJobId === job.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                            Retry
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={removingJobId === job.id}
                            onClick={() => onRemoveJob(job.queueName, job.id)}
                          >
                            {removingJobId === job.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                            Dismiss
                          </Button>
                          {canDisableJob ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={togglingJob === job.name}
                              onClick={() =>
                                onDisableJob(job.queueName, job.name)
                              }
                            >
                              {togglingJob === job.name ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Ban className="h-3.5 w-3.5" />
                              )}
                              Disable schedule
                            </Button>
                          ) : null}
                          {isConfigError ? (
                            <Button variant="outline" size="sm" asChild>
                              <Link href="/admin/settings">
                                <Settings className="h-3.5 w-3.5" />
                                Configure in Settings
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
