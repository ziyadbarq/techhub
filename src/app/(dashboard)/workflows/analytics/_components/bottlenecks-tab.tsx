"use no memo";
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import {
  formatBusinessDaysCompact,
  formatSmartBusinessDays,
  type StepBottleneckMetric,
} from "@/lib/workflows/analytics";
import {
  ExportLinkButton,
  SeverityBadge,
  heatColor,
  heatTextColor,
} from "./shared";

export function BottlenecksTab({
  bottlenecks,
  range,
  formId,
}: {
  bottlenecks: StepBottleneckMetric[];
  range: string;
  formId: string | null;
}) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  if (bottlenecks.length === 0) {
    return (
      <Card className="p-5 py-12 text-center">
        <p className="text-foreground text-sm">No active workflow bottlenecks</p>
        <p className="text-muted-foreground mt-1 text-xs">
          All workflow steps are currently clear with zero pending items.
        </p>
      </Card>
    );
  }

  const maxCount = Math.max(1, ...bottlenecks.map((b) => b.pendingCount));
  const maxAvg = Math.max(1, ...bottlenecks.map((b) => b.avgBusinessDays));
  const maxMax = Math.max(1, ...bottlenecks.map((b) => b.maxBusinessDays));
  const chartHeight = Math.max(280, Math.min(540, bottlenecks.length * 40));

  const buildPendingStepLink = (stepName: string) => {
    const params = new URLSearchParams({
      tab: "pending",
      range,
      step: stepName,
    });
    if (formId) params.set("formId", formId);
    return `/workflows/analytics?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_0.8fr]">
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-foreground text-sm font-medium">
                Pending volume & delay heat by step
              </h3>
              <p className="text-muted-foreground text-xs">
                Sorted by weighted severity score (volume + avg delay + max
                delay)
              </p>
            </div>
            <ExportLinkButton
              href={`/api/workflow/analytics/export?type=executive&range=${encodeURIComponent(range)}${formId ? `&formId=${encodeURIComponent(formId)}` : ""}`}
              label="Export Report (XLSX)"
            />
          </div>
          <div style={{ height: chartHeight }} className="w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={bottlenecks}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                barSize={22}
              >
                <CartesianGrid
                  stroke={isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)"}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: isDark ? "#a5a8b5" : "#64748b", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stepName"
                  width={180}
                  interval={0}
                  tick={{ fill: isDark ? "#e2e8f0" : "#334155", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    const row = payload?.[0]?.payload as
                      StepBottleneckMetric | undefined;
                    if (!active || !row) return null;
                    return (
                      <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-md">
                        <div className="font-semibold">{row.stepName}</div>
                        <div className="text-muted-foreground mt-1">
                          Pending:{" "}
                          <strong className="text-foreground">
                            {row.pendingCount}
                          </strong>{" "}
                          ({row.criticalCount} critical 7+d)
                        </div>
                        <div className="text-muted-foreground">
                          Avg pending:{" "}
                          {formatSmartBusinessDays(row.avgBusinessDays)} · Max:{" "}
                          {formatSmartBusinessDays(row.maxBusinessDays)}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="pendingCount"
                  radius={[0, 6, 6, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const name = (entry as { stepName?: string })?.stepName;
                    if (name) router.push(buildPendingStepLink(name));
                  }}
                >
                  {bottlenecks.map((row) => (
                    <Cell
                      key={row.stepName}
                      fill={heatColor(row.severityScore, isDark)}
                      className="cursor-pointer"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3 p-5">
          <div>
            <h3 className="text-foreground text-sm font-medium">
              Top bottleneck hotspots
            </h3>
            <p className="text-muted-foreground text-xs">
              Click any step to inspect its pending queue
            </p>
          </div>
          <div className="space-y-2.5">
            {bottlenecks.slice(0, 5).map((step, idx) => (
              <Link
                key={step.stepName}
                href={buildPendingStepLink(step.stepName)}
                className="hover:bg-muted/50 block rounded-lg border p-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    <span className="text-muted-foreground mr-1.5 text-xs">
                      #{idx + 1}
                    </span>
                    {step.stepName}
                  </span>
                  <SeverityBadge severity={step.severity} />
                </div>
                <div className="text-muted-foreground mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span>{step.pendingCount} pending</span>
                  <span>
                    Avg {formatBusinessDaysCompact(step.avgBusinessDays)}
                  </span>
                  <span>
                    Max {formatBusinessDaysCompact(step.maxBusinessDays)}
                  </span>
                  {step.breachCount > 0 ? (
                    <span className="font-medium text-rose-600 dark:text-rose-400">
                      {step.breachCount} SLA breach
                      {step.breachCount === 1 ? "" : "es"}
                    </span>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="border-b px-5 py-4">
          <h3 className="text-foreground text-sm font-medium">
            Step Bottleneck Heatmap
          </h3>
          <p className="text-muted-foreground text-xs">
            Combines active backlog aging with historical completed-step cycle
            time (Riyadh business days)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-muted-foreground border-b text-[11px] tracking-wider uppercase">
                <th className="px-4 py-3 font-medium">Step</th>
                <th className="px-3 py-3 text-center font-medium">Pending</th>
                <th className="px-3 py-3 text-center font-medium">
                  7+d Critical
                </th>
                <th className="px-3 py-3 text-center font-medium">
                  Avg Pending
                </th>
                <th className="px-3 py-3 text-center font-medium">
                  Max Pending
                </th>
                <th className="px-3 py-3 text-center font-medium">
                  Completed Avg
                </th>
                <th className="px-3 py-3 text-center font-medium">
                  Completed P90
                </th>
                <th className="px-3 py-3 text-center font-medium">Breaches</th>
                <th className="px-4 py-3 text-right font-medium">Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {bottlenecks.map((step, index) => {
                const countRatio = step.pendingCount / maxCount;
                const avgRatio = step.avgBusinessDays / maxAvg;
                const maxRatio = step.maxBusinessDays / maxMax;
                return (
                  <tr
                    key={step.stepName}
                    className="hover:bg-muted/40 transition-colors"
                  >
                    <td className="px-4 py-2.5 font-medium">
                      <Link
                        href={buildPendingStepLink(step.stepName)}
                        className="hover:underline"
                      >
                        <span className="text-muted-foreground mr-2 text-xs">
                          #{index + 1}
                        </span>
                        {step.stepName}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span
                        className="inline-block min-w-[44px] rounded-md px-2 py-1 text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: heatColor(countRatio, isDark),
                          color: heatTextColor(countRatio, isDark),
                        }}
                      >
                        {step.pendingCount}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-center text-xs tabular-nums">
                      {step.criticalCount > 0 ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {step.criticalCount}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span
                        className="inline-block min-w-[56px] rounded-md px-2 py-1 text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: heatColor(avgRatio, isDark),
                          color: heatTextColor(avgRatio, isDark),
                        }}
                      >
                        {formatBusinessDaysCompact(step.avgBusinessDays)}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span
                        className="inline-block min-w-[56px] rounded-md px-2 py-1 text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: heatColor(maxRatio, isDark),
                          color: heatTextColor(maxRatio, isDark),
                        }}
                      >
                        {formatBusinessDaysCompact(step.maxBusinessDays)}
                      </span>
                    </td>
                    <td className="text-muted-foreground px-3 py-2 text-center text-xs tabular-nums">
                      {step.completedAvgDays !== null
                        ? formatBusinessDaysCompact(step.completedAvgDays)
                        : "—"}
                    </td>
                    <td className="text-muted-foreground px-3 py-2 text-center text-xs tabular-nums">
                      {step.completedP90Days !== null
                        ? formatBusinessDaysCompact(step.completedP90Days)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-center text-xs tabular-nums">
                      {step.breachCount > 0 ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {step.breachCount}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <SeverityBadge severity={step.severity} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
