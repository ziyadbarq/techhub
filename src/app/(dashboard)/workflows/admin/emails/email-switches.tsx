"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export interface EmailSwitchRow {
  key: string;
  label: string;
  when: string;
  onlyIfAsked: boolean;
  enabled: boolean;
  sentRecently: number;
  failedRecently: number;
  lastSent: string | null;
}

export function EmailSwitches({
  emails,
  recentDays,
}: {
  emails: EmailSwitchRow[];
  recentDays: number;
}) {
  const [rows, setRows] = useState(emails);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  async function toggle(key: string, enabled: boolean) {
    setPendingKey(key);
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, enabled } : row)),
    );
    try {
      const response = await fetch(
        `/api/workflow/admin/emails/${encodeURIComponent(key)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled }),
        },
      );
      if (!response.ok) throw new Error("save_failed");
      toast.success(enabled ? "Email turned on" : "Email turned off");
    } catch {
      setRows((prev) =>
        prev.map((row) =>
          row.key === key ? { ...row, enabled: !enabled } : row,
        ),
      );
      toast.error("Could not update that email setting");
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="min-w-full text-left text-sm">
        <thead className="border-border bg-muted border-b">
          <tr className="text-muted-foreground text-xs font-medium uppercase">
            <th className="px-4 py-3 font-medium">Email</th>
            <th className="px-4 py-3 font-medium">Who gets it</th>
            <th className="px-4 py-3 font-medium whitespace-nowrap">
              Last {recentDays} days
            </th>
            <th className="px-4 py-3 text-right font-medium">Send</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={cn(
                "border-border border-b last:border-0",
                !row.enabled && "bg-muted/60",
              )}
            >
              <td className="px-4 py-3.5 align-top">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      row.enabled ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {row.label}
                  </p>
                  {row.onlyIfAsked ? (
                    <Badge variant="outline">Opt-in only</Badge>
                  ) : null}
                  {!row.enabled ? <Badge variant="warning">Off</Badge> : null}
                </div>
                <p className="text-muted-foreground mt-1 font-mono text-xs">
                  {row.key}
                </p>
              </td>
              <td className="text-muted-foreground max-w-sm px-4 py-3.5 align-top text-sm">
                {row.when}
              </td>
              <td className="px-4 py-3.5 align-top whitespace-nowrap">
                {row.sentRecently === 0 && row.failedRecently === 0 ? (
                  <span className="text-muted-foreground text-xs">None</span>
                ) : (
                  <div className="space-y-1">
                    <p className="text-foreground text-sm tabular-nums">
                      {row.sentRecently.toLocaleString("en")} sent
                      {row.failedRecently > 0 ? (
                        <span className="text-red-700 dark:text-red-400">
                          {" "}
                          · {row.failedRecently} failed
                        </span>
                      ) : null}
                    </p>
                    {row.lastSent ? (
                      <p className="text-muted-foreground text-xs">
                        Last {row.lastSent}
                      </p>
                    ) : null}
                    <Link
                      href={`/workflows/admin/emails?type=${encodeURIComponent(row.key)}`}
                      className="text-info text-xs hover:underline"
                    >
                      View in log →
                    </Link>
                  </div>
                )}
              </td>
              <td className="px-4 py-3.5 text-right align-middle">
                <div className="inline-flex items-center gap-2">
                  <span
                    className={cn(
                      "w-7 text-right text-xs",
                      row.enabled ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {row.enabled ? "On" : "Off"}
                  </span>
                  <Switch
                    checked={row.enabled}
                    disabled={pendingKey === row.key}
                    onCheckedChange={(checked) => void toggle(row.key, checked)}
                    aria-label={`Turn ${row.label} ${row.enabled ? "off" : "on"}`}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
