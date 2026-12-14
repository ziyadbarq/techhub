"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";

export interface FormChannelPreference {
  formId: string;
  formName: string;
  channel: "DEFAULT" | "IN_APP" | "EMAIL" | "BOTH" | "MUTED";
}

const CHANNEL_OPTIONS: ReadonlyArray<{
  value: FormChannelPreference["channel"];
  label: string;
}> = [
  { value: "DEFAULT", label: "Default (system setting)" },
  { value: "BOTH", label: "In-app + Email" },
  { value: "IN_APP", label: "In-app only" },
  { value: "EMAIL", label: "Email only" },
  { value: "MUTED", label: "Muted" },
];

export function NotificationPreferencesPanel({
  initial,
}: {
  initial: FormChannelPreference[];
}) {
  const [rows, setRows] = useState(initial);
  const [savingId, setSavingId] = useState<string | null>(null);

  if (rows.length === 0) return null;

  async function updatePreference(
    formId: string,
    channel: FormChannelPreference["channel"],
  ) {
    const previous = rows.find((r) => r.formId === formId)?.channel;
    setSavingId(formId);
    setRows((prev) =>
      prev.map((r) => (r.formId === formId ? { ...r, channel } : r)),
    );
    try {
      const response = await fetch("/api/workflow/notification-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formId, channel }),
      });
      if (!response.ok) throw new Error("Failed");
      toast.success("Notification preference saved");
    } catch {
      if (previous) {
        setRows((prev) =>
          prev.map((r) =>
            r.formId === formId ? { ...r, channel: previous } : r,
          ),
        );
      }
      toast.error("Could not save preference");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <details className="group">
      <summary className="text-sm font-medium text-foreground cursor-pointer select-none">
        Notification channel preferences ({rows.length} form
        {rows.length === 1 ? "" : "s"})
      </summary>
      <Card className="mt-3 space-y-3 p-5">
        <p className="text-xs text-muted-foreground">
          Choose how TechHub notifies you per request form. Selecting
          &ldquo;In-app + Email&rdquo; also opts you into hold/resume emails.
        </p>
        <div className="divide-y divide-border">
          {rows.map((row) => (
            <div
              key={row.formId}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <span className="text-sm font-medium text-foreground">
                {row.formName}
              </span>
              <NativeSelect
                aria-label={`Notification channel for ${row.formName}`}
                value={row.channel}
                disabled={savingId === row.formId}
                onChange={(e) =>
                  void updatePreference(
                    row.formId,
                    e.target.value as FormChannelPreference["channel"],
                  )
                }
                className="w-52"
              >
                {CHANNEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ))}
        </div>
      </Card>
    </details>
  );
}
