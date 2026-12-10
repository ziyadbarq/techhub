"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Clock, Loader2, Play, Power } from "lucide-react";
import { useDateFormat } from "@/contexts/user-preferences-context";
import type { ScheduledJobDto } from "@/interface-adapters/controllers/worker-status.controller";
import { describeCronPattern, getQueueMeta, JOB_COPY } from "./worker-helpers";

export function ScheduledJobsSection({
  jobs,
  triggeringJob,
  togglingJob,
  onTrigger,
  onToggleEnabled,
}: {
  jobs: ScheduledJobDto[];
  triggeringJob: string | null;
  togglingJob: string | null;
  onTrigger: (queueName: string, jobName: string, jobKey: string) => void;
  onToggleEnabled: (
    queueName: string,
    jobName: string,
    enabled: boolean,
  ) => void;
}) {
  const { timezone, formatDateTimeWithTz } = useDateFormat();
  const nextScheduled = jobs.find(
    (j) => j.registered && j.enabled && j.nextRun > 0,
  );
  const disabledCount = jobs.filter(
    (j) => !j.enabled && !j.featureDisabled,
  ).length;
  const featureDisabledCount = jobs.filter((j) => j.featureDisabled).length;
  const unregisteredCount = jobs.filter(
    (j) => j.enabled && !j.registered && !j.featureDisabled,
  ).length;

  return (
    <Card className="border-border/60 overflow-hidden shadow-sm">
      <CardHeader className="bg-muted/20 space-y-4 border-b pb-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="text-muted-foreground h-5 w-5" />
              <CardTitle>Scheduled jobs</CardTitle>
              <Badge variant="secondary">{jobs.length}</Badge>
              {disabledCount > 0 ? (
                <Badge
                  variant="outline"
                  className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-400"
                >
                  {disabledCount} disabled
                </Badge>
              ) : null}
              {featureDisabledCount > 0 ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {featureDisabledCount} feature off
                </Badge>
              ) : null}
              {unregisteredCount > 0 ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {unregisteredCount} not registered
                </Badge>
              ) : null}
            </div>
            <CardDescription className="mt-2 text-sm leading-relaxed">
              Recurring automation across task cleanup, cloud sync, and
              maintenance flows. Pause or resume individual jobs without
              stopping the rest of the queue.
            </CardDescription>
          </div>
          <div className="bg-background/80 rounded-2xl border px-4 py-3 text-sm shadow-sm">
            <p className="text-muted-foreground text-xs uppercase">Next run</p>
            <p className="mt-1 text-lg font-semibold">
              {nextScheduled ? (
                <RelativeTime value={nextScheduled.nextRun} compact />
              ) : (
                "No active jobs"
              )}
            </p>
            {nextScheduled ? (
              <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                {formatDateTimeWithTz(nextScheduled.nextRun)}
              </p>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6">
        {jobs.length === 0 ? (
          <div className="text-muted-foreground bg-muted/20 flex min-h-44 items-center justify-center rounded-xl border border-dashed px-6 text-center text-sm">
            No scheduled jobs were detected. Verify the worker process is alive
            and has registered recurring jobs.
          </div>
        ) : (
          <div className="grid gap-4 2xl:grid-cols-2">
            {jobs.map((job) => {
              const isNextUp = nextScheduled?.key === job.key;
              const isToggling = togglingJob === job.name;
              const isFeatureDisabled = Boolean(job.featureDisabled);
              const isDisabled = !job.enabled && !isFeatureDisabled;
              const isUnregistered =
                job.enabled && !job.registered && !isFeatureDisabled;

              return (
                <div
                  key={job.key}
                  className={cn(
                    "bg-background/85 relative overflow-hidden rounded-2xl border p-4 shadow-sm transition-opacity",
                    isDisabled
                      ? "bg-muted/30 border-amber-200/70 opacity-85 dark:border-amber-900/50"
                      : isUnregistered
                        ? "bg-muted/20 border-border/70 border-dashed"
                        : isNextUp
                          ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-800/50 dark:bg-emerald-950/30"
                          : "border-border/60",
                  )}
                >
                  <div
                    className={cn(
                      "absolute inset-y-5 left-0 w-1 rounded-full",
                      isDisabled
                        ? "bg-amber-400"
                        : isUnregistered
                          ? "bg-slate-300 dark:bg-slate-600"
                          : isNextUp
                            ? "bg-emerald-500"
                            : "bg-slate-300 dark:bg-slate-600",
                    )}
                  />
                  <div className="pl-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-medium">
                            {job.name}
                          </span>
                          {isFeatureDisabled ? (
                            <Badge
                              variant="outline"
                              className="text-muted-foreground"
                            >
                              Feature off ({job.featureFlag})
                            </Badge>
                          ) : isDisabled ? (
                            <Badge
                              variant="outline"
                              className="border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400"
                            >
                              Disabled
                            </Badge>
                          ) : isUnregistered ? (
                            <Badge
                              variant="outline"
                              className="text-muted-foreground"
                            >
                              Not registered
                            </Badge>
                          ) : isNextUp ? (
                            <Badge variant="secondary">Next up</Badge>
                          ) : null}
                          {job.lastRunStatus === "failed" ? (
                            <Badge
                              variant="destructive"
                              className="text-[11px]"
                            >
                              Last run failed
                            </Badge>
                          ) : job.lastRunStatus === "warning" ? (
                            <Badge
                              variant="outline"
                              className="border-amber-300 bg-amber-50 text-[11px] text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400"
                            >
                              Warnings
                            </Badge>
                          ) : job.lastRunStatus === "completed" ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
                            >
                              Healthy
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-muted-foreground text-sm leading-relaxed">
                          {JOB_COPY[job.name] ?? "Recurring background job."}
                        </p>
                        {job.lastRunAt ? (
                          <p className="text-muted-foreground text-xs">
                            Last run{" "}
                            <RelativeTime value={job.lastRunAt} compact />
                            {job.lastRunSummary
                              ? ` · ${job.lastRunSummary}`
                              : ""}
                          </p>
                        ) : null}
                      </div>

                      <div className="bg-background/90 rounded-2xl border px-3 py-2 text-right shadow-sm">
                        <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                          Launch window
                        </p>
                        <p className="mt-1 text-lg font-semibold">
                          {isFeatureDisabled ? (
                            "Feature off"
                          ) : isDisabled ? (
                            "Paused"
                          ) : isUnregistered ? (
                            "Worker offline"
                          ) : (
                            <RelativeTime value={job.nextRun} compact />
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="bg-muted/20 rounded-xl border p-3">
                        <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                          Queue
                        </p>
                        <p className="mt-2 font-medium">
                          {getQueueMeta(job.queueName).label}
                        </p>
                      </div>
                      <div className="bg-muted/20 rounded-xl border p-3">
                        <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                          Cadence
                        </p>
                        <p className="mt-2 text-sm font-medium">
                          {describeCronPattern(job.pattern, timezone)}
                        </p>
                        <p className="text-muted-foreground mt-1 font-mono text-xs">
                          {job.pattern ?? "No cron pattern"}
                        </p>
                      </div>
                      <div className="bg-muted/20 rounded-xl border p-3">
                        <p className="text-muted-foreground text-[11px] font-medium tracking-[0.16em] uppercase">
                          Exact time
                        </p>
                        <p className="mt-2 text-sm font-medium tabular-nums">
                          {isFeatureDisabled
                            ? "Feature flag disabled"
                            : isDisabled
                              ? "Schedule disabled"
                              : isUnregistered
                                ? "Not registered in Redis"
                                : formatDateTimeWithTz(job.nextRun)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                      <Button
                        variant={isDisabled ? "default" : "outline"}
                        size="sm"
                        disabled={isToggling}
                        onClick={() =>
                          onToggleEnabled(job.queueName, job.name, isDisabled)
                        }
                      >
                        {isToggling ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Power className="h-4 w-4" />
                        )}
                        {isDisabled ? "Enable schedule" : "Disable"}
                      </Button>
                      <Button
                        variant={
                          isNextUp && !isDisabled ? "default" : "outline"
                        }
                        size="sm"
                        disabled={triggeringJob === job.key}
                        onClick={() =>
                          onTrigger(job.queueName, job.name, job.key)
                        }
                      >
                        {triggeringJob === job.key ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                        Run now
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
