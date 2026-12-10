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
        <div className="border-hairline bg-canvas rounded-xl border p-5">
          <h2 className="text-h5 text-ink">Approval path</h2>
          <p className="text-caption text-stone mt-0.5">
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
              className="border-hairline-strong hover:bg-surface rounded-lg border px-3 py-2 text-sm font-medium"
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

        <div className="border-hairline bg-canvas rounded-xl border p-5">
          <h2 className="text-h5 text-ink">General</h2>
          <p className="text-caption text-stone mt-0.5">
            Form-wide metadata. Changes here don&apos;t bump the published
            version.
          </p>
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-caption text-stone">Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isBuiltIn}
                className="border-hairline-strong bg-canvas text-body-md text-ink disabled:bg-surface disabled:text-stone mt-1 w-full rounded-md border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-caption text-stone">Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                disabled={isBuiltIn}
                className="border-hairline-strong bg-canvas text-body-md text-ink disabled:bg-surface disabled:text-stone mt-1 w-full rounded-md border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-caption text-stone">
                Reference number format
              </span>
              <input
                value={refFormat}
                onChange={(e) => setRefFormat(e.target.value)}
                disabled={isBuiltIn}
                className="border-hairline-strong bg-canvas text-body-md text-ink disabled:bg-surface disabled:text-stone mt-1 w-full rounded-md border px-3 py-2 font-mono"
              />
              <span className="text-caption text-stone mt-1 block">
                Example:{" "}
                <span className="text-ink font-mono">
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
              className="bg-ink text-button-md text-on-ink rounded-full px-5 py-2 transition disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save settings"}
            </button>
            {isBuiltIn ? (
              <span className="text-caption text-stone">
                Built-in forms can&apos;t be modified — clone first.
              </span>
            ) : null}
          </div>
        </div>

        <div
          className={
            "rounded-xl border p-5 transition " +
            (isActive
              ? "border-hairline bg-canvas"
              : "bg-brand-red/20 border-(--color-brand-red-dark)/40")
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-h5 text-ink">Form status</h2>
              <p className="text-caption text-stone mt-0.5">
                Inactive forms reject new submissions but preserve running
                requests and history.
              </p>
            </div>
            <span
              className={
                "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase " +
                (isActive
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
                  : "bg-brand-red text-coral-dark")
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
                "text-body-sm-medium rounded-md px-3 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-50 " +
                (isActive
                  ? "bg-canvas text-coral-dark hover:bg-brand-red/40 border border-(--color-brand-red-dark)"
                  : "border-hairline-strong bg-canvas text-charcoal hover:bg-surface border")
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
        <div className="border-hairline bg-surface-soft rounded-xl border p-4">
          <h3 className="text-micro-uppercase text-stone">At a glance</h3>
          <dl className="text-body-sm mt-3 space-y-2">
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
                <span className="text-charcoal font-mono">
                  v{publishedVersionNumber}
                </span>
              ) : (
                <span className="text-stone">Not yet</span>
              )}
            </Stat>
            <Stat label="Versions">
              <span className="text-charcoal font-mono">{versionCount}</span>
            </Stat>
            <Stat label="Fields (draft)">
              <span className="text-charcoal font-mono">{fieldCount}</span>
            </Stat>
            <Stat label="Requests filed">
              <span className="text-charcoal font-mono">{requestCount}</span>
            </Stat>
            <Stat label="Built-in">
              {isBuiltIn ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                  Yes
                </span>
              ) : (
                <span className="text-stone">No</span>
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
      <dt className="text-caption text-stone">{label}</dt>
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
          ? "border-ink text-ink"
          : "text-stone hover:text-ink border-transparent"
      }`}
    >
      {children}
    </button>
  );
}
