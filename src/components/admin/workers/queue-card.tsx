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
    <div className="space-y-2.5">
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
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="flex items-center gap-1.5 whitespace-nowrap"
          >
            <span
              className={cn("h-2 w-2 shrink-0 rounded-full", segment.className)}
              aria-hidden="true"
            />
            <span className="text-muted-foreground">{segment.label}</span>
            <span className="font-medium tabular-nums">{segment.value}</span>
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

  return (
    <Card
      className={cn("overflow-hidden border shadow-sm", state.cardClassName)}
    >
      <CardHeader className="space-y-4 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full",
                  state.ringClassName,
                )}
                aria-hidden="true"
              />
              <Badge
                variant="outline"
                className={cn("capitalize", state.badgeClassName)}
              >
                {state.label}
              </Badge>
              <Badge variant="outline" className="tabular-nums">
                {queue.workerCount} worker{queue.workerCount === 1 ? "" : "s"}
              </Badge>
              {inFlight > 0 ? (
                <Badge variant="secondary" className="tabular-nums">
                  {inFlight} live
                </Badge>
              ) : null}
            </div>
            <div>
              <CardTitle className="text-lg">{meta.label}</CardTitle>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {meta.description}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-1.5">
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
              {queue.isPaused ? "Resume" : "Pause"}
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

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="bg-muted/20 rounded-xl border px-3 py-2.5">
            <p className="text-muted-foreground text-[11px] font-medium uppercase">
              Retained
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {retainedJobs}
            </p>
          </div>
          <div className="bg-muted/20 rounded-xl border px-3 py-2.5">
            <p className="text-muted-foreground text-[11px] font-medium uppercase">
              Backlog
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{backlog}</p>
          </div>
          <div className="bg-muted/20 rounded-xl border px-3 py-2.5">
            <p className="text-muted-foreground text-[11px] font-medium uppercase">
              Active
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {queue.metrics.active}
            </p>
          </div>
          <div className="bg-muted/20 rounded-xl border px-3 py-2.5">
            <p className="text-muted-foreground text-[11px] font-medium uppercase">
              Failed
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {queue.metrics.failed}
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        <div className="bg-muted/20 rounded-xl border p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <p className="text-xs font-medium">Traffic mix</p>
            <Badge
              variant="outline"
              className="shrink-0 text-[11px] whitespace-nowrap"
            >
              {retainedJobs === 0 ? "No retained history" : "Retained snapshot"}
            </Badge>
          </div>
          <QueueMixBar queue={queue} />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div
            className={cn(
              "rounded-xl border px-3.5 py-2.5",
              backlogPressure === 0 ? "bg-muted/10 opacity-75" : "bg-muted/20",
            )}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground font-medium">
                Backlog pressure
              </span>
              <span className="font-semibold tabular-nums">
                {backlogPressure}%
              </span>
            </div>
            <Progress value={backlogPressure} className="bg-muted mt-2 h-1.5" />
          </div>

          <div
            className={cn(
              "rounded-xl border px-3.5 py-2.5",
              failureDensity === 0 ? "bg-muted/10 opacity-75" : "bg-muted/20",
            )}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground font-medium">
                Failure density
              </span>
              <span className="font-semibold tabular-nums">
                {failureDensity}%
              </span>
            </div>
            <Progress value={failureDensity} className="bg-muted mt-2 h-1.5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
