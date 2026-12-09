"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import type {
  AnalyticsRange,
  WorkflowFormOption,
} from "@/interface-adapters/queries/workflow-analytics.query";
import { ExportMenu } from "./shared";

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "30", label: "Last 30 days" },
  { value: "60", label: "Last 60 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

export function AnalyticsFilterBar({
  activeTab,
  range,
  selectedFormId,
  forms,
}: {
  activeTab: string;
  range: AnalyticsRange;
  selectedFormId: string | null;
  forms: WorkflowFormOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const update = (next: { range?: string; formId?: string }) => {
    const params = new URLSearchParams({
      tab: activeTab,
      range: next.range ?? range,
    });
    const f =
      next.formId !== undefined ? next.formId : (selectedFormId ?? "all");
    if (f && f !== "all") params.set("formId", f);
    startTransition(() => {
      router.push(`/workflows/analytics?${params.toString()}`);
    });
  };

  const formQuery = selectedFormId
    ? `&formId=${encodeURIComponent(selectedFormId)}`
    : "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isPending ? (
        <LoaderCircle className="text-muted-foreground h-4 w-4 animate-spin" />
      ) : null}

      <div className="inline-flex rounded-md border p-0.5 text-xs">
        {RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={isPending}
            onClick={() => update({ range: opt.value })}
            className={`rounded px-2.5 py-1 font-medium transition-colors disabled:opacity-60 ${
              range === opt.value
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {opt.value === "all" ? "All" : `${opt.value}d`}
          </button>
        ))}
      </div>

      <select
        value={selectedFormId ?? "all"}
        disabled={isPending}
        onChange={(e) => update({ formId: e.target.value })}
        className="bg-card h-8 rounded-md border px-2.5 text-xs disabled:opacity-60"
        aria-label="Filter analytics by form"
      >
        <option value="all">All forms</option>
        {forms.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name} ({f.pendingCount} pending)
          </option>
        ))}
      </select>

      <ExportMenu
        label="Export"
        variant="primary"
        options={[
          {
            label: "Executive Report (XLSX)",
            description:
              "5 sheets: Overview, Bottlenecks, Pending, Approvers, Depts",
            href: `/api/workflow/analytics/export?type=executive&range=${encodeURIComponent(range)}${formQuery}`,
          },
          {
            label: "Submissions (XLSX)",
            description:
              "All requests + dynamic form fields when form selected",
            href: `/api/workflow/analytics/export?type=submissions&format=xlsx&range=${encodeURIComponent(range)}${formQuery}`,
          },
          {
            label: "Pending Queue (XLSX)",
            description: "Active pending steps sorted longest-pending first",
            href: `/api/workflow/analytics/export?type=pending&format=xlsx&range=${encodeURIComponent(range)}${formQuery}`,
          },
        ]}
      />
    </div>
  );
}
