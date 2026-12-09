"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/design";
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
        <thead className="border-b border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)]">
          <tr className="text-micro-uppercase text-stone">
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
                "border-b border-[var(--color-hairline-soft)] last:border-0",
                !row.enabled && "bg-[var(--color-surface-soft)]/60",
              )}
            >
              <td className="px-4 py-3.5 align-top">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={cn(
                      "text-body-md-medium",
                      row.enabled ? "text-ink" : "text-stone",
                    )}
                  >
                    {row.label}
                  </p>
                  {row.onlyIfAsked ? (
                    <Badge tone="neutral">Opt-in only</Badge>
                  ) : null}
                  {!row.enabled ? <Badge tone="yellow">Off</Badge> : null}
                </div>
                <p className="text-caption text-stone mt-1 font-mono">
                  {row.key}
                </p>
              </td>
              <td className="text-body-sm text-slate max-w-sm px-4 py-3.5 align-top">
                {row.when}
              </td>
              <td className="px-4 py-3.5 align-top whitespace-nowrap">
                {row.sentRecently === 0 && row.failedRecently === 0 ? (
                  <span className="text-caption text-stone">None</span>
                ) : (
                  <div className="space-y-1">
                    <p className="text-body-sm text-ink tabular-nums">
                      {row.sentRecently.toLocaleString("en")} sent
                      {row.failedRecently > 0 ? (
                        <span className="text-red-700 dark:text-red-400">
                          {" "}
                          · {row.failedRecently} failed
                        </span>
                      ) : null}
                    </p>
                    {row.lastSent ? (
                      <p className="text-caption text-stone">
                        Last {row.lastSent}
                      </p>
                    ) : null}
                    <Link
                      href={`/workflows/admin/emails?type=${encodeURIComponent(row.key)}`}
                      className="text-caption text-[var(--color-brand-blue)] hover:underline"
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
                      "text-caption w-7 text-right",
                      row.enabled ? "text-ink" : "text-stone",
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
