"use client";

import { ExternalLink, Layers, List } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Card } from "@/components/ui/card";
import { UserQuickList } from "@/components/workflows/user-quick-card";
import type { WorkflowFormOption } from "@/interface-adapters/queries/workflow-analytics.query";
import {
  SLA_BUCKET_LABELS,
  classifyEntrySeverity,
  formatBusinessDaysCompact,
  formatRiyadhDateTime,
  formatSmartBusinessDays,
  type ActiveStepItem,
  type SlaBucket,
} from "@/lib/workflows/analytics";
import {
  ContactActions,
  ExportLinkButton,
  ExportMenu,
  SeverityBadge,
  severityBorderClass,
} from "./shared";
import { RequestPreviewDrawer } from "./request-preview-drawer";

const STEP_GROUP_PREVIEW_LIMIT = 5;

export function PendingQueueTab({
  activeSteps,
  forms,
  stepOptions,
  range,
  initialFormId,
  initialStep,
  initialBucket,
}: {
  activeSteps: ActiveStepItem[];
  forms: WorkflowFormOption[];
  stepOptions: string[];
  range: string;
  initialFormId: string | null;
  initialStep: string;
  initialBucket: SlaBucket | "all";
}) {
  const [selectedStep, setSelectedStep] = useState<string>(initialStep);
  const [selectedBucket, setSelectedBucket] = useState<SlaBucket | "all">(
    initialBucket,
  );
  const [viewMode, setViewMode] = useState<"steps" | "list">("steps");
  const [search, setSearch] = useState("");
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>(
    {},
  );
  const hasActiveFilters =
    selectedStep !== "all" || selectedBucket !== "all" || search.trim() !== "";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSteps.filter((item) => {
      if (selectedStep !== "all" && item.stepName !== selectedStep) {
        return false;
      }
      if (selectedBucket !== "all" && item.slaBucket !== selectedBucket) {
        return false;
      }
      if (q) {
        const hay = [
          item.referenceNumber,
          item.formName,
          item.stepName,
          item.requesterName,
          ...item.assignees.map((a) => `${a.name} ${a.email}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSteps, selectedStep, selectedBucket, search]);

  const groupedByStep = useMemo(() => {
    const map = new Map<
      string,
      {
        stepName: string;
        items: ActiveStepItem[];
        totalDays: number;
        maxDays: number;
      }
    >();
    for (const item of filtered) {
      const existing = map.get(item.stepName) ?? {
        stepName: item.stepName,
        items: [],
        totalDays: 0,
        maxDays: 0,
      };
      existing.items.push(item);
      existing.totalDays += item.businessDays;
      existing.maxDays = Math.max(existing.maxDays, item.businessDays);
      map.set(item.stepName, existing);
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        avgDays: g.items.length > 0 ? g.totalDays / g.items.length : 0,
        items: [...g.items].sort((a, b) => b.businessDays - a.businessDays),
      }))
      .sort((a, b) => b.maxDays - a.maxDays || b.items.length - a.items.length);
  }, [filtered]);

  const buildExportHref = (format: "xlsx" | "csv", stepOverride?: string) => {
    const params = new URLSearchParams({
      type: "pending",
      format,
      range,
      bucket: selectedBucket,
    });
    if (initialFormId) params.set("formId", initialFormId);
    const stepParam = stepOverride ?? selectedStep;
    if (stepParam !== "all") params.set("step", stepParam);
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  const formTabs = forms.filter(
    (f) => f.pendingCount > 0 || f.id === initialFormId,
  );

  return (
    <div className="space-y-4">
      {/* Form quick-filter pills */}
      {formTabs.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/workflows/analytics?tab=pending&range=${encodeURIComponent(range)}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              !initialFormId
                ? "border-foreground bg-foreground text-background"
                : "bg-card text-foreground hover:bg-muted"
            }`}
          >
            All forms
            <span className="opacity-75">({activeSteps.length})</span>
          </Link>
          {formTabs.map((f) => {
            const active = f.id === initialFormId;
            return (
              <Link
                key={f.id}
                href={`/workflows/analytics?tab=pending&range=${encodeURIComponent(range)}&formId=${encodeURIComponent(f.id)}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "bg-card text-foreground hover:bg-muted"
                }`}
              >
                {f.name}
                <span className="opacity-75">({f.pendingCount})</span>
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Filter & view toolbar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref #, assignee, step..."
            className="bg-background h-8 w-56 rounded-md border px-2.5 text-xs outline-none focus:ring-1"
          />
          <select
            value={selectedStep}
            onChange={(e) => setSelectedStep(e.target.value)}
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by step"
          >
            <option value="all">All steps ({stepOptions.length})</option>
            {stepOptions.map((step) => (
              <option key={step} value={step}>
                {step}
              </option>
            ))}
          </select>
          <select
            value={selectedBucket}
            onChange={(e) =>
              setSelectedBucket(e.target.value as SlaBucket | "all")
            }
            className="bg-background h-8 rounded-md border px-2.5 text-xs"
            aria-label="Filter by SLA bucket"
          >
            <option value="all">All SLA buckets</option>
            <option value="1-3">{SLA_BUCKET_LABELS["1-3"]}</option>
            <option value="4-7">{SLA_BUCKET_LABELS["4-7"]}</option>
            <option value="7+">{SLA_BUCKET_LABELS["7+"]} (Critical)</option>
          </select>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSelectedStep("all");
                setSelectedBucket("all");
                setSearch("");
              }}
              className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2"
            >
              Reset filters
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("steps")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "steps"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              By step
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Flat list
            </button>
          </div>
          <ExportMenu
            label="Export"
            options={[
              {
                label: "Pending Queue (XLSX)",
                href: buildExportHref("xlsx"),
              },
              {
                label: "Pending Queue (CSV)",
                href: buildExportHref("csv"),
              },
            ]}
          />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-5 py-12 text-center">
          <p className="text-foreground text-sm">No matching pending steps</p>
          <p className="text-muted-foreground mt-1 text-xs">
            Try clearing the step, SLA bucket, or search filter.
          </p>
        </Card>
      ) : viewMode === "steps" ? (
        <div className="space-y-4">
          {groupedByStep.map((group) => {
            const isExpanded = Boolean(expandedSteps[group.stepName]);
            const visibleItems = isExpanded
              ? group.items
              : group.items.slice(0, STEP_GROUP_PREVIEW_LIMIT);
            const hiddenCount = group.items.length - visibleItems.length;
            return (
              <Card key={group.stepName} className="overflow-hidden p-0">
                <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
                  <div>
                    <h3 className="text-sm font-semibold">{group.stepName}</h3>
                    <p className="text-muted-foreground text-xs">
                      {group.items.length} pending · Avg{" "}
                      {formatBusinessDaysCompact(group.avgDays)} · Max{" "}
                      {formatBusinessDaysCompact(group.maxDays)}
                    </p>
                  </div>
                  <ExportLinkButton
                    href={buildExportHref("xlsx", group.stepName)}
                    label="Export step"
                  />
                </div>
                <div className="divide-y">
                  {visibleItems.map((item, idx) => (
                    <PendingItemRow
                      key={item.stepInstanceId}
                      item={item}
                      rank={idx + 1}
                      onPreview={setPreviewRequestId}
                    />
                  ))}
                </div>
                {hiddenCount > 0 || isExpanded ? (
                  <div className="bg-muted/20 border-t px-5 py-2 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSteps((prev) => ({
                          ...prev,
                          [group.stepName]: !isExpanded,
                        }))
                      }
                      className="text-muted-foreground hover:text-foreground text-xs font-medium"
                    >
                      {isExpanded
                        ? "Show fewer"
                        : `Show all ${group.items.length} pending (+${hiddenCount} more)`}
                    </button>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="bg-muted/30 flex items-center justify-between border-b px-5 py-3">
            <span className="text-xs font-medium">
              {filtered.length} pending step{filtered.length === 1 ? "" : "s"}{" "}
              (longest pending first)
            </span>
          </div>
          <div className="divide-y">
            {filtered.map((item, idx) => (
              <PendingItemRow
                key={item.stepInstanceId}
                item={item}
                rank={idx + 1}
                onPreview={setPreviewRequestId}
              />
            ))}
          </div>
        </Card>
      )}

      <RequestPreviewDrawer
        requestId={previewRequestId}
        onClose={() => setPreviewRequestId(null)}
      />
    </div>
  );
}

function PendingItemRow({
  item,
  rank,
  onPreview,
}: {
  item: ActiveStepItem;
  rank: number;
  onPreview: (requestId: string) => void;
}) {
  const severity = classifyEntrySeverity(item.businessDays);
  const singleAssignee = item.assignees.length === 1 ? item.assignees[0] : null;

  return (
    <div
      className={`hover:bg-muted/30 flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors ${severityBorderClass(severity)}`}
    >
      <div className="min-w-[220px] flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground bg-muted rounded px-1.5 py-0.5 font-mono text-[11px]">
            {String(rank).padStart(2, "0")}
          </span>
          <button
            type="button"
            onClick={() => onPreview(item.requestId)}
            className="font-mono text-sm font-semibold hover:underline"
          >
            {item.referenceNumber}
          </button>
          <SeverityBadge severity={severity} />
          {item.hasBreach ? (
            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              SLA Breached
            </span>
          ) : null}
        </div>
        <div className="text-muted-foreground text-xs">
          {item.formName} · {item.stepName} · Requested by {item.requesterName}
        </div>
      </div>

      <div className="min-w-[130px]">
        <div className="text-sm font-semibold">
          {formatSmartBusinessDays(item.businessDays)}
        </div>
        <div className="text-muted-foreground text-[11px]">
          since {formatRiyadhDateTime(item.activatedAt)}
        </div>
      </div>

      <div className="flex min-w-[190px] items-center gap-2 text-xs">
        {item.assignees.length === 0 ? (
          <span className="text-muted-foreground">Unassigned</span>
        ) : (
          <>
            <UserQuickList
              users={item.assignees.map((a) => ({
                id: a.userId,
                name: a.name,
              }))}
              max={2}
            />
            {singleAssignee?.email ? (
              <ContactActions
                email={singleAssignee.email}
                subject={`Pending approval: ${item.referenceNumber} (${item.stepName})`}
              />
            ) : null}
          </>
        )}
      </div>

      <Link
        href={`/workflows/requests/${item.requestId}`}
        className="text-muted-foreground hover:text-foreground inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors"
      >
        Open
        <ExternalLink className="h-3 w-3" />
      </Link>
    </div>
  );
}
