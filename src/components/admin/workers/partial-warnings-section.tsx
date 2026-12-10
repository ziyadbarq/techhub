"use client";
"use no memo";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/relative-time";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  CopyableCodeCell,
  DataTable,
  DataTableColumnHeader,
} from "@/components/ui/data-table";
import type { CompletedWarningJobDto } from "@/interface-adapters/controllers/worker-status.controller";
import { formatAbsoluteTime, getQueueMeta } from "./worker-helpers";

type WarningErrorRow = CompletedWarningJobDto["errors"][number];

const warningColumns: ColumnDef<WarningErrorRow>[] = [
  {
    accessorKey: "label",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Record / Email" />
    ),
    cell: ({ row }) => (
      <span className="text-xs font-medium">{row.original.label}</span>
    ),
  },
  {
    accessorKey: "identifier",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Identifier" />
    ),
    cell: ({ row }) => (
      <CopyableCodeCell value={row.original.identifier} label="identifier" />
    ),
  },
  {
    accessorKey: "error",
    header: "Error Reason",
    cell: ({ row }) => (
      <span className="text-xs text-rose-600 dark:text-rose-400">
        {row.original.error}
      </span>
    ),
  },
];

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
                            <RelativeTime value={run.finishedAt} compact /> ·{" "}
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
                    <DataTable
                      columns={warningColumns}
                      data={run.errors}
                      showColumnToggle={false}
                      stickyHeader
                      hidePaginationIfSinglePage
                      searchPlaceholder="Search warnings..."
                      emptyMessage="No record warnings."
                    />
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
