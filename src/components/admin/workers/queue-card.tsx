"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Eye, Loader2, Pause, Play } from "lucide-react";
import type { QueueStatusDto } from "@/interface-adapters/controllers/worker-status.controller";
import { getQueueMeta, getQueueState } from "./worker-helpers";

function QueueMixBar({ queue }: { queue: QueueStatusDto }) {
  const segments = [
    {
      key: "waiting",
      label: "Waiting",
      value: queue.metrics.waiting,
      className: "bg-sky-500",
    },
    {
      key: "active",
      label: "Active",
      value: queue.metrics.active,
      className: "bg-indigo-500",
    },
    {
      key: "completed",
      label: "Completed",
      value: queue.metrics.completed,
      className: "bg-emerald-500",
    },
    {
      key: "failed",
      label: "Failed",
      value: queue.metrics.failed,
      className: "bg-rose-500",
    },
    {
      key: "delayed",
      label: "Delayed",
      value: queue.metrics.delayed,
      className: "bg-amber-500",
    },
  ];

  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  return (
    <div className="space-y-3">
      <div className="bg-muted/70 flex h-2 overflow-hidden rounded-full">
        {total === 0 ? (
          <div className="bg-border/80 h-full w-full" />
        ) : (
          segments
            .filter((segment) => segment.value > 0)
            .map((segment) => (
              <div
                key={segment.key}
                className={cn("h-full", segment.className)}
                style={{ width: `${(segment.value / total) * 100}%` }}
              />
            ))
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="bg-background/70 flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  segment.className,
                )}
                aria-hidden="true"
              />
              <span className="text-muted-foreground truncate">
                {segment.label}
              </span>
            </div>
            <span className="shrink-0 font-medium tabular-nums">
              {segment.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function QueueCard({
  queue,
  isToggling,
  onTogglePause,
  onInspectBacklog,
}: {
  queue: QueueStatusDto;
  isToggling: boolean;
  onTogglePause: (name: string, pause: boolean) => void;
  onInspectBacklog: (name: string) => void;
}) {
  const meta = getQueueMeta(queue.name);
  const state = getQueueState(queue);
  const backlog = queue.metrics.waiting + queue.metrics.delayed;
  const inFlight =
    queue.metrics.waiting + queue.metrics.active + queue.metrics.delayed;
  const retainedJobs =
    queue.metrics.waiting +
    queue.metrics.active +
    queue.metrics.completed +
    queue.metrics.failed +
    queue.metrics.delayed;
  const backlogPressure =
    retainedJobs === 0 ? 0 : Math.round((backlog / retainedJobs) * 100);
  const failureDensity =
    retainedJobs === 0
      ? 0
      : Math.round((queue.metrics.failed / retainedJobs) * 100);
  const backlogLabel =
    backlog === 0 ? "Clear lane" : backlog < 5 ? "Watch lane" : "Busy lane";
  const failureLabel =
    queue.metrics.failed === 0
      ? "Clean history"
      : queue.metrics.failed < 3
        ? "Watch failures"
        : "Failure hotspot";

  return (
    <Card
      className={cn(
        "overflow-hidden border shadow-sm",
        state.cardClassName,
        "bg-gradient-to-br",
        meta.accent,
      )}
    >
      <CardHeader className="space-y-5 pb-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn("h-2.5 w-2.5 rounded-full", state.ringClassName)}
                aria-hidden="true"
              />
              <Badge
                variant="outline"
                className={cn("capitalize", state.badgeClassName)}
              >
                {state.label}
              </Badge>
              <Badge variant="outline" className="bg-background/70">
                {queue.hasWorkers ? "Worker attached" : "Worker missing"}
              </Badge>
              <Badge variant="outline" className="bg-background/70">
                {inFlight === 0 ? "Idle lane" : `${inFlight} live jobs`}
              </Badge>
            </div>
            <div>
              <CardTitle className="text-xl">{meta.label}</CardTitle>
              <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                {meta.description}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant={queue.isPaused ? "default" : "outline"}
              size="sm"
              className="min-w-28"
              disabled={isToggling}
              onClick={() => onTogglePause(queue.name, !queue.isPaused)}
            >
              {isToggling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : queue.isPaused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
              {queue.isPaused ? "Resume queue" : "Pause queue"}
            </Button>
            {inFlight > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="min-w-28 text-xs"
                onClick={() => onInspectBacklog(queue.name)}
              >
                <Eye className="h-3.5 w-3.5" />
                Inspect ({inFlight})
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="bg-background/75 rounded-xl border p-3">
            <p className="text-muted-foreground text-xs uppercase">
              Retained jobs
            </p>
            <p className="mt-1 text-2xl font-semibold">{retainedJobs}</p>
          </div>
          <div className="bg-background/75 rounded-xl border p-3">
            <p className="text-muted-foreground text-xs uppercase">Backlog</p>
            <p className="mt-1 text-2xl font-semibold">{backlog}</p>
          </div>
          <div className="bg-background/75 rounded-xl border p-3">
            <p className="text-muted-foreground text-xs uppercase">
              Active now
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {queue.metrics.active}
            </p>
          </div>
          <div className="bg-background/75 rounded-xl border p-3">
            <p className="text-muted-foreground text-xs uppercase">
              Failure count
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {queue.metrics.failed}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4 2xl:grid-cols-[1.12fr_0.88fr]">
        <div className="bg-background/80 rounded-2xl border p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Traffic mix</p>
              <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                {state.detail}
              </p>
            </div>
            <Badge variant="outline" className="bg-background/80">
              {retainedJobs === 0 ? "No retained history" : "Retained snapshot"}
            </Badge>
          </div>
          <QueueMixBar queue={queue} />
        </div>

        <div className="space-y-4">
          <div className="bg-background/80 rounded-2xl border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Backlog pressure</p>
                <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                  {backlogLabel}. Waiting and delayed work relative to retained
                  queue history.
                </p>
              </div>
              <p className="text-lg font-semibold">{backlogPressure}%</p>
            </div>
            <Progress value={backlogPressure} className="bg-muted mt-4 h-2.5" />
          </div>

          <div className="bg-background/80 rounded-2xl border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Failure density</p>
                <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                  {failureLabel}. Failed jobs as a share of retained queue
                  activity.
                </p>
              </div>
              <p className="text-lg font-semibold">{failureDensity}%</p>
            </div>
            <Progress value={failureDensity} className="bg-muted mt-4 h-2.5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
