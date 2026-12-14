"use client";

import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exampleReference, type WorkflowOption } from "./form-builder.types";

export function SettingsTab({
  name,
  setName,
  description,
  setDescription,
  isActive,
  setIsActive,
  refFormat,
  setRefFormat,
  isBuiltIn,
  publishedVersionNumber,
  fieldCount,
  requestCount,
  versionCount,
  onSave,
  busy,
  workflows,
  workflowId,
  onChangeWorkflow,
  workflowBusy,
}: {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  isActive: boolean;
  setIsActive: (v: boolean) => void;
  refFormat: string;
  setRefFormat: (v: string) => void;
  isBuiltIn: boolean;
  publishedVersionNumber: number | null;
  fieldCount: number;
  requestCount: number;
  versionCount: number;
  onSave: (overrides?: { isActive?: boolean }) => Promise<void> | void;
  busy: boolean;
  workflows: WorkflowOption[];
  workflowId: string;
  onChangeWorkflow: (id: string) => void;
  workflowBusy: boolean;
}) {
  const chosen = workflows.find((w) => w.id === workflowId);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Left: editable settings (2 cols) */}
      <div className="space-y-4 lg:col-span-2">
        <div className="border-border bg-card rounded-xl border p-5">
          <h2 className="text-foreground text-base font-semibold">
            Approval path
          </h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            The workflow every new request of this type follows. Requests
            already submitted keep the path they started on.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="min-w-64 flex-1">
              <Select
                value={workflowId}
                onValueChange={onChangeWorkflow}
                disabled={workflowBusy || isBuiltIn}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {workflows.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                      {w.publishedVersionNumber ? "" : " · not published"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Link
              href={`/workflows/designer/${workflowId}`}
              className="border-input hover:bg-muted rounded-lg border px-3 py-2 text-sm font-medium"
            >
              Open path
            </Link>
          </div>
          {chosen && !chosen.publishedVersionNumber ? (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              This path isn&apos;t published, so employees can&apos;t submit
              yet.
            </p>
          ) : null}
        </div>

        <div className="border-border bg-card rounded-xl border p-5">
          <h2 className="text-foreground text-base font-semibold">General</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Form-wide metadata. Changes here don&apos;t bump the published
            version.
          </p>
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-muted-foreground text-xs">Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isBuiltIn}
                className="border-input bg-card text-foreground disabled:bg-muted disabled:text-muted-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-muted-foreground text-xs">Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                disabled={isBuiltIn}
                className="border-input bg-card text-foreground disabled:bg-muted disabled:text-muted-foreground mt-1 w-full rounded-md border px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-muted-foreground text-xs">
                Reference number format
              </span>
              <input
                value={refFormat}
                onChange={(e) => setRefFormat(e.target.value)}
                disabled={isBuiltIn}
                className="border-input bg-card text-foreground disabled:bg-muted disabled:text-muted-foreground mt-1 w-full rounded-md border px-3 py-2 font-mono text-sm"
              />
              <span className="text-muted-foreground mt-1 block text-xs">
                Example:{" "}
                <span className="text-foreground font-mono">
                  {exampleReference(refFormat)}
                </span>
                {" · "}Tokens: <code>{"{YYYY}"}</code>, <code>{"{YY}"}</code>,{" "}
                <code>{"{MM}"}</code>, <code>{"{DD}"}</code>,{" "}
                <code>{"{seq:04}"}</code>. A request keeps its number for life.
              </span>
            </label>
          </div>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={busy || isBuiltIn}
              className="bg-foreground text-background rounded-full px-5 py-2 text-sm font-medium transition disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save settings"}
            </button>
            {isBuiltIn ? (
              <span className="text-muted-foreground text-xs">
                Built-in forms can&apos;t be modified — clone first.
              </span>
            ) : null}
          </div>
        </div>

        <div
          className={
            "rounded-xl border p-5 transition " +
            (isActive
              ? "border-border bg-card"
              : "bg-destructive/10 border-destructive/40")
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-foreground text-base font-semibold">
                Form status
              </h2>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Inactive forms reject new submissions but preserve running
                requests and history.
              </p>
            </div>
            <span
              className={
                "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase " +
                (isActive
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
                  : "bg-destructive/15 text-destructive")
              }
            >
              {isActive ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setIsActive(!isActive);
                void onSave({ isActive: !isActive });
              }}
              disabled={busy || isBuiltIn}
              className={
                "rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 " +
                (isActive
                  ? "bg-card text-destructive hover:bg-destructive/10 border-destructive/40 border"
                  : "border-input bg-card text-foreground hover:bg-muted border")
              }
            >
              {busy
                ? "Saving…"
                : isActive
                  ? "Deactivate this form"
                  : "Re-activate this form"}
            </button>
          </div>
        </div>
      </div>

      {/* Right: read-only stats */}
      <aside className="space-y-3">
        <div className="border-border bg-muted rounded-xl border p-4">
          <h3 className="text-muted-foreground text-xs font-medium uppercase">
            At a glance
          </h3>
          <dl className="mt-3 space-y-2 text-sm">
            <Stat label="Status">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isActive
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300"
                }`}
              >
                {isActive ? "Active" : "Inactive"}
              </span>
            </Stat>
            <Stat label="Published">
              {publishedVersionNumber ? (
                <span className="text-foreground font-mono">
                  v{publishedVersionNumber}
                </span>
              ) : (
                <span className="text-muted-foreground">Not yet</span>
              )}
            </Stat>
            <Stat label="Versions">
              <span className="text-foreground font-mono">{versionCount}</span>
            </Stat>
            <Stat label="Fields (draft)">
              <span className="text-foreground font-mono">{fieldCount}</span>
            </Stat>
            <Stat label="Requests filed">
              <span className="text-foreground font-mono">{requestCount}</span>
            </Stat>
            <Stat label="Built-in">
              {isBuiltIn ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                  Yes
                </span>
              ) : (
                <span className="text-muted-foreground">No</span>
              )}
            </Stat>
          </dl>
        </div>
      </aside>
    </div>
  );
}

export function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function TabButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      role="tab"
      aria-selected={active}
      className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "border-foreground text-foreground"
          : "text-muted-foreground hover:text-foreground border-transparent"
      }`}
    >
      {children}
    </button>
  );
}
