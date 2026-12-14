import {
  AlertTriangle,
  BarChart3,
  Building2,
  Clock,
  FileSpreadsheet,
  Flame,
  Inbox,
  ListChecks,
  ShieldAlert,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { AnimatedCount } from "@/components/ui/animated-count";
import { Card } from "@/components/ui/card";
import { PillTab, PillTabs } from "@/components/ui/pill-tabs";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  getWorkflowAnalyticsData,
  getWorkflowSubmissionsForExport,
  type AnalyticsRange,
} from "@/interface-adapters/queries/workflow-analytics.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import {
  formatBusinessDaysCompact,
  formatSmartBusinessDays,
  type SlaBucket,
} from "@/lib/workflows/analytics";

import { AnalyticsFilterBar } from "./_components/analytics-filter-bar";
import { ApproversTab } from "./_components/approvers-tab";
import { BottlenecksTab } from "./_components/bottlenecks-tab";
import { DepartmentsTab } from "./_components/departments-tab";
import { OverviewChartsGrid } from "./_components/overview-charts";
import { PendingQueueTab } from "./_components/pending-queue-tab";
import { SubmissionsExportTab } from "./_components/submissions-export-tab";

export const dynamic = "force-dynamic";

type AnalyticsTab =
  | "overview"
  | "bottlenecks"
  | "pending"
  | "approvers"
  | "departments"
  | "submissions";

const VALID_TABS = new Set<AnalyticsTab>([
  "overview",
  "bottlenecks",
  "pending",
  "approvers",
  "departments",
  "submissions",
]);

function resolveTab(raw: string | undefined): AnalyticsTab {
  if (raw && VALID_TABS.has(raw as AnalyticsTab)) {
    return raw as AnalyticsTab;
  }
  return "overview";
}

function resolveRange(raw: string | undefined): AnalyticsRange {
  if (raw === "30" || raw === "60" || raw === "90" || raw === "all") {
    return raw;
  }
  return "30";
}

function resolveBucket(raw: string | undefined): SlaBucket | "all" {
  if (raw === "1-3" || raw === "4-7" || raw === "7+") return raw;
  return "all";
}

interface AnalyticsPageProps {
  searchParams: Promise<{
    tab?: string;
    range?: string;
    formId?: string;
    step?: string;
    bucket?: string;
    userId?: string;
    orgUnitId?: string;
    status?: string;
    outcome?: string;
    q?: string;
  }>;
}

export default async function AnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_ANALYTICS_VIEW);

  const sp = await searchParams;
  const activeTab = resolveTab(sp.tab);
  const range = resolveRange(sp.range);
  const formId = sp.formId && sp.formId !== "all" ? sp.formId : null;
  const stepFilter = sp.step?.trim() || "all";
  const bucketFilter = resolveBucket(sp.bucket);
  const statusFilter = sp.status?.trim() || "all";
  const outcomeFilter = sp.outcome?.trim() || "all";
  const searchQuery = sp.q?.trim() || "";

  const [analytics, submissionsData] = await Promise.all([
    getWorkflowAnalyticsData({ range, formId: formId ?? undefined }),
    activeTab === "submissions"
      ? getWorkflowSubmissionsForExport({
          range,
          formId: formId ?? undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          outcome: outcomeFilter !== "all" ? outcomeFilter : undefined,
          bucket: bucketFilter,
          q: searchQuery || undefined,
          limit: 150,
        })
      : Promise.resolve(null),
  ]);

  const tabHref = (tab: AnalyticsTab) => {
    const params = new URLSearchParams({ tab, range });
    if (formId) params.set("formId", formId);
    return `/workflows/analytics?${params.toString()}`;
  };

  const { summary } = analytics;

  return (
    <div className="space-y-6">
      {/* Page header + global filters */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">
            Workflow analytics
          </h1>
          <p className="text-muted-foreground text-base">
            {range === "all" ? "All time" : `Last ${range} days`} ·{" "}
            <AnimatedCount value={summary.totalRequests} /> total requests ·{" "}
            <AnimatedCount value={summary.totalPendingSteps} /> active pending
            steps (Riyadh business days)
          </p>
        </header>
        <AnalyticsFilterBar
          activeTab={activeTab}
          range={range}
          selectedFormId={formId}
          forms={analytics.forms}
        />
      </div>

      {/* Unified 6-tab navigation */}
      <div className="overflow-x-auto pb-1">
        <PillTabs>
          <PillTab href={tabHref("overview")} active={activeTab === "overview"}>
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              Overview
            </span>
          </PillTab>
          <PillTab
            href={tabHref("bottlenecks")}
            active={activeTab === "bottlenecks"}
          >
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5" />
              Bottlenecks
            </span>
          </PillTab>
          <PillTab href={tabHref("pending")} active={activeTab === "pending"}>
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5" />
              Pending Queue ({summary.totalPendingSteps})
            </span>
          </PillTab>
          <PillTab
            href={tabHref("approvers")}
            active={activeTab === "approvers"}
          >
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              By Approver
            </span>
          </PillTab>
          <PillTab
            href={tabHref("departments")}
            active={activeTab === "departments"}
          >
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              By Department
            </span>
          </PillTab>
          <PillTab
            href={tabHref("submissions")}
            active={activeTab === "submissions"}
          >
            <span className="inline-flex items-center gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Submissions & Export
            </span>
          </PillTab>
        </PillTabs>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" ? (
        <div className="space-y-6">
          {/* Executive Operational Signals */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {analytics.signals.map((signal, idx) => {
              const isBottleneck = idx === 0;
              const isCritical = idx === 1;
              const accent =
                isCritical && summary.criticalPendingSteps > 0
                  ? "border-l-rose-500"
                  : isBottleneck && analytics.stepBottlenecks[0]
                    ? "border-l-amber-500"
                    : "border-l-emerald-500";
              const actionHref = isBottleneck
                ? tabHref("bottlenecks")
                : isCritical
                  ? `/workflows/analytics?tab=pending&range=${encodeURIComponent(range)}&bucket=7%2B${formId ? `&formId=${encodeURIComponent(formId)}` : ""}`
                  : tabHref("pending");
              const actionLabel = isBottleneck
                ? "Inspect bottlenecks →"
                : isCritical
                  ? "View 7+d queue →"
                  : "Open pending queue →";
              return (
                <div
                  key={signal}
                  className={`bg-card flex flex-col justify-between gap-2 rounded-xl border border-l-[3px] px-4 py-3 text-sm shadow-sm ${accent}`}
                >
                  <p>{signal}</p>
                  <Link
                    href={actionHref}
                    className="text-muted-foreground hover:text-foreground text-xs font-medium"
                  >
                    {actionLabel}
                  </Link>
                </div>
              );
            })}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Stat
              label="Active pending"
              value={summary.totalPendingSteps}
              tone="yellow"
              icon={Inbox}
            />
            <Stat
              label="Critical (7+ bus. d)"
              value={summary.criticalPendingSteps}
              helper={`${summary.criticalSharePercent}% of backlog`}
              tone="blush"
              icon={AlertTriangle}
            />
            <TextStat
              label="Avg pending age"
              value={formatSmartBusinessDays(summary.avgPendingBusinessDays)}
              helper="Riyadh bus. days"
              tone="sand"
              icon={Clock}
            />
            <TextStat
              label="Longest pending"
              value={formatSmartBusinessDays(
                summary.longestPendingBusinessDays,
              )}
              helper="Oldest open step"
              tone="blush"
              icon={Flame}
            />
            <Stat
              label="Success rate"
              value={summary.successRatePercent}
              suffix="%"
              helper={`${summary.closedInRangeCount} closed`}
              tone="mint"
              icon={TrendingUp}
            />
            <Stat
              label="SLA breaches"
              value={summary.slaBreachesInRange}
              helper={range === "all" ? "All time" : `Last ${range}d`}
              tone="lavender"
              icon={ShieldAlert}
            />
          </div>

          {/* Cycle time & request totals bar */}
          <Card className="grid grid-cols-1 gap-4 p-5 md:grid-cols-3">
            <div>
              <span className="text-muted-foreground text-xs font-medium uppercase">
                Avg cycle time (
                {range === "all" ? "all time" : `last ${range}d`})
              </span>
              <p className="text-foreground mt-1.5 text-2xl font-semibold tracking-tight">
                {summary.closedInRangeCount === 0 ? (
                  "—"
                ) : summary.avgCycleHours < 1 ? (
                  <>
                    <AnimatedCount
                      value={Math.round(summary.avgCycleHours * 60)}
                    />{" "}
                    <span className="text-muted-foreground text-sm">min</span>
                  </>
                ) : summary.avgCycleHours < 24 ? (
                  <>
                    <AnimatedCount
                      value={Math.round(summary.avgCycleHours * 10) / 10}
                    />{" "}
                    <span className="text-muted-foreground text-sm">hours</span>
                  </>
                ) : (
                  <>
                    <AnimatedCount
                      value={Math.round((summary.avgCycleHours / 24) * 10) / 10}
                    />{" "}
                    <span className="text-muted-foreground text-sm">days</span>
                  </>
                )}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground text-xs font-medium uppercase">
                Open / On hold
              </span>
              <p className="text-foreground mt-1.5 text-2xl font-semibold tracking-tight">
                <AnimatedCount value={summary.openRequests} />{" "}
                <span className="text-muted-foreground text-sm">open</span>{" "}
                <span className="text-muted-foreground mx-1">·</span>
                <AnimatedCount value={summary.onHoldRequests} />{" "}
                <span className="text-muted-foreground text-sm">on hold</span>
              </p>
            </div>
            <div>
              <span className="text-muted-foreground text-xs font-medium uppercase">
                Closed / Cancelled
              </span>
              <p className="text-foreground mt-1.5 text-2xl font-semibold tracking-tight">
                <AnimatedCount value={summary.closedRequests} />{" "}
                <span className="text-muted-foreground text-sm">closed</span>{" "}
                <span className="text-muted-foreground mx-1">·</span>
                <AnimatedCount value={summary.cancelledRequests} />{" "}
                <span className="text-muted-foreground text-sm">cancelled</span>
              </p>
            </div>
          </Card>

          <OverviewChartsGrid
            trendData={analytics.trendData}
            bucketDistribution={analytics.bucketDistribution}
            totalPending={summary.totalPendingSteps}
            statusData={analytics.statusData}
            outcomeData={analytics.outcomeData}
            topFormsData={analytics.topFormsData}
            forms={analytics.forms}
            range={range}
            formId={formId}
          />

          {/* Per-Form SLA Exposure */}
          {analytics.formSlaExposure.length > 0 ? (
            <Card className="space-y-3 p-5">
              <div>
                <h3 className="text-foreground text-sm font-medium">
                  SLA exposure & primary bottleneck by form
                </h3>
                <p className="text-muted-foreground text-xs">
                  Pending aging distribution and slowest active step per form
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {analytics.formSlaExposure.map((f) => (
                  <Link
                    key={f.formId}
                    href={`/workflows/analytics?tab=pending&range=${encodeURIComponent(range)}&formId=${encodeURIComponent(f.formId)}`}
                    className="hover:bg-muted/40 block rounded-xl border p-3.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {f.formName}
                      </span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {f.pendingCount} pending
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-xs">
                      <div className="bg-muted/50 rounded px-2 py-1">
                        <div className="text-muted-foreground text-[10px]">
                          1-3d
                        </div>
                        <div className="font-semibold tabular-nums">
                          {f.buckets["1-3"]}
                        </div>
                      </div>
                      <div className="bg-muted/50 rounded px-2 py-1">
                        <div className="text-muted-foreground text-[10px]">
                          4-7d
                        </div>
                        <div className="font-semibold tabular-nums">
                          {f.buckets["4-7"]}
                        </div>
                      </div>
                      <div className="bg-muted/50 rounded px-2 py-1">
                        <div className="text-muted-foreground text-[10px]">
                          7+d
                        </div>
                        <div className="font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                          {f.buckets["7+"]}
                        </div>
                      </div>
                    </div>
                    {f.topBottleneckStep ? (
                      <div className="text-muted-foreground mt-2.5 truncate text-xs">
                        Top hotspot:{" "}
                        <strong className="text-foreground">
                          {f.topBottleneckStep.stepName}
                        </strong>{" "}
                        (
                        {formatBusinessDaysCompact(
                          f.topBottleneckStep.avgBusinessDays,
                        )}{" "}
                        avg)
                      </div>
                    ) : null}
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* Tab 2: Bottlenecks & Steps */}
      {activeTab === "bottlenecks" ? (
        <BottlenecksTab
          bottlenecks={analytics.stepBottlenecks}
          range={range}
          formId={formId}
        />
      ) : null}

      {/* Tab 3: Pending Queue */}
      {activeTab === "pending" ? (
        <PendingQueueTab
          activeSteps={analytics.activeSteps}
          forms={analytics.forms}
          stepOptions={analytics.stepOptions}
          range={range}
          initialFormId={formId}
          initialStep={stepFilter}
          initialBucket={bucketFilter}
        />
      ) : null}

      {/* Tab 4: By Approver */}
      {activeTab === "approvers" ? (
        <ApproversTab
          approvers={analytics.approvers}
          range={range}
          formId={formId}
          initialUserId={sp.userId ?? null}
        />
      ) : null}

      {/* Tab 5: By Department */}
      {activeTab === "departments" ? (
        <DepartmentsTab
          departments={analytics.departments}
          range={range}
          formId={formId}
          initialOrgUnitId={sp.orgUnitId ?? null}
        />
      ) : null}

      {/* Tab 6: Submissions & Export */}
      {activeTab === "submissions" && submissionsData ? (
        <SubmissionsExportTab
          rows={submissionsData.rows}
          dynamicColumns={submissionsData.dynamicColumns}
          totalMatched={submissionsData.totalMatched}
          forms={analytics.forms}
          range={range}
          selectedFormId={formId}
          selectedStatus={statusFilter}
          selectedOutcome={outcomeFilter}
          selectedBucket={bucketFilter}
          initialQuery={searchQuery}
        />
      ) : null}
    </div>
  );
}

const STAT_TONES: Record<string, string> = {
  yellow:
    "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200",
  mint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200",
  blush: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200",
  sand: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  lavender:
    "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200",
  white: "bg-muted text-foreground",
};

function Stat({
  label,
  value,
  suffix,
  helper,
  tone = "white",
  icon: Icon,
}: {
  label: string;
  value: number;
  suffix?: string;
  helper?: string;
  tone?: keyof typeof STAT_TONES;
  icon: LucideIcon;
}) {
  return (
    <div className="bg-card flex items-start gap-3 rounded-xl border p-4 shadow-sm">
      <div
        className={`rounded-full p-2 ${STAT_TONES[tone] ?? STAT_TONES.white}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="text-muted-foreground truncate text-xs">{label}</p>
        <p className="text-2xl leading-none font-bold">
          <AnimatedCount value={value} />
          {suffix ? (
            <span className="text-muted-foreground text-sm font-normal">
              {suffix}
            </span>
          ) : null}
        </p>
        {helper ? (
          <p className="text-muted-foreground truncate text-[11px]">{helper}</p>
        ) : null}
      </div>
    </div>
  );
}

function TextStat({
  label,
  value,
  helper,
  tone = "white",
  icon: Icon,
}: {
  label: string;
  value: string;
  helper?: string;
  tone?: keyof typeof STAT_TONES;
  icon: LucideIcon;
}) {
  return (
    <div className="bg-card flex items-start gap-3 rounded-xl border p-4 shadow-sm">
      <div
        className={`rounded-full p-2 ${STAT_TONES[tone] ?? STAT_TONES.white}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="text-muted-foreground truncate text-xs">{label}</p>
        <p className="truncate text-lg leading-tight font-bold">{value}</p>
        {helper ? (
          <p className="text-muted-foreground truncate text-[11px]">{helper}</p>
        ) : null}
      </div>
    </div>
  );
}
