"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/design";
import { Switch } from "@/components/ui/switch";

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
      if (!response.ok) {
        throw new Error("save_failed");
      }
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
    <div className="bg-card overflow-hidden rounded-xl border shadow-sm">
      <ul className="divide-y divide-[var(--color-hairline-soft)]">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5"
          >
            <div className="max-w-2xl min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-body-md-medium text-ink">{row.label}</p>
                {row.onlyIfAsked ? (
                  <Badge tone="neutral">Only if they chose email</Badge>
                ) : null}
                {!row.enabled ? <Badge tone="yellow">Off</Badge> : null}
              </div>
              <p className="text-body-sm text-slate">{row.when}</p>
              <p className="text-caption text-stone font-mono">{row.key}</p>
              <p className="text-caption text-stone">
                Last {recentDays} days: {row.sentRecently} sent
                {row.failedRecently > 0
                  ? ` · ${row.failedRecently} failed`
                  : ""}
                {row.lastSent ? ` · last ${row.lastSent}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <span className="text-caption text-stone">
                {row.enabled ? "On" : "Off"}
              </span>
              <Switch
                checked={row.enabled}
                disabled={pendingKey === row.key}
                onCheckedChange={(checked) => void toggle(row.key, checked)}
                aria-label={`Turn ${row.label} ${row.enabled ? "off" : "on"}`}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
