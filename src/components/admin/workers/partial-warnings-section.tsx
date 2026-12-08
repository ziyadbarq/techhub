"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import type { CompletedWarningJobDto } from "@/interface-adapters/controllers/worker-status.controller";
import {
  formatAbsoluteTime,
  formatRelativeTime,
  getQueueMeta,
} from "./worker-helpers";

export function PartialWarningsSection({
  warnings,
}: {
  warnings: CompletedWarningJobDto[];
}) {
  const [expandedId, setExpandedId] = useState<string | null>(
    warnings[0] ? `${warnings[0].queueName}-${warnings[0].id}` : null,
  );

  if (warnings.length === 0) return null;

  return (
    <section className="space-y-4">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-[0.18em] uppercase">
          Partial Sync Diagnostics
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">
          Completed runs with record-level warnings
        </h2>
        <p className="text-muted-foreground mt-2 max-w-3xl text-sm leading-relaxed">
          Jobs that finished successfully overall but reported individual record
          errors (such as Microsoft Graph user sync issues). Inspect the exact
          affected records here without checking worker logs.
        </p>
      </div>

      <div className="space-y-3">
        {warnings.map((run) => {
          const key = `${run.queueName}-${run.id}`;
          const isExpanded = expandedId === key;

          return (
            <Collapsible
              key={key}
              open={isExpanded}
              onOpenChange={(open) => setExpandedId(open ? key : null)}
            >
              <Card className="overflow-hidden border-amber-200/80 shadow-sm dark:border-amber-900/60">
                <CollapsibleTrigger asChild>
                  <button className="hover:bg-muted/20 w-full p-4 text-left transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-amber-500" />
                          <span className="font-mono text-sm font-semibold">
                            {run.name}
                          </span>
                          <Badge variant="outline" className="capitalize">
                            {getQueueMeta(run.queueName).label}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-400"
                          >
                            {run.errorCount} record warning
                            {run.errorCount === 1 ? "" : "s"}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
                          <span>
                            {formatRelativeTime(run.finishedAt)} ·{" "}
                            {formatAbsoluteTime(run.finishedAt)}
                          </span>
                          {run.stats.created !== undefined ? (
                            <span>Created: {run.stats.created}</span>
                          ) : null}
                          {run.stats.updated !== undefined ? (
                            <span>Updated: {run.stats.updated}</span>
                          ) : null}
                          {run.stats.deactivated !== undefined ? (
                            <span>Deactivated: {run.stats.deactivated}</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="text-muted-foreground flex items-center gap-1.5 text-sm">
                        <span>
                          {isExpanded ? "Hide records" : "View records"}
                        </span>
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
                  <div className="border-t px-4 pt-3 pb-4">
                    <ScrollArea className="max-h-72 rounded-lg border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/40 text-muted-foreground sticky top-0 border-b">
                          <tr>
                            <th className="px-3 py-2 font-medium">
                              Record / Email
                            </th>
                            <th className="px-3 py-2 font-medium">
                              Identifier
                            </th>
                            <th className="px-3 py-2 font-medium">
                              Error Reason
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {run.errors.map((err, idx) => (
                            <tr key={`${err.identifier}-${idx}`}>
                              <td className="px-3 py-2 font-medium">
                                {err.label}
                              </td>
                              <td className="text-muted-foreground px-3 py-2 font-mono">
                                {err.identifier}
                              </td>
                              <td className="px-3 py-2 text-rose-600 dark:text-rose-400">
                                {err.error}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </ScrollArea>
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          );
        })}
      </div>
    </section>
  );
}
