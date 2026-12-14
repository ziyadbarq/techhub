"use no memo";
"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import type {
  WorkflowBucketCount,
  WorkflowFormOption,
  WorkflowTrendPoint,
} from "@/interface-adapters/queries/workflow-analytics.query";
import type { BucketDistributionItem } from "@/lib/workflows/analytics";

interface ChartPalette {
  tooltipBg: string;
  tooltipFg: string;
  axisTick: string;
  legendFg: string;
  grid: string;
  pieStroke: string;
}

function useChartPalette(): ChartPalette {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return dark
    ? {
        tooltipBg: "rgba(240, 240, 245, 0.96)",
        tooltipFg: "#1c1c1e",
        axisTick: "#a5a8b5",
        legendFg: "#b5b8c5",
        grid: "rgba(255, 255, 255, 0.12)",
        pieStroke: "#1f2937",
      }
    : {
        tooltipBg: "rgba(28, 28, 30, 0.95)",
        tooltipFg: "#ffffff",
        axisTick: "#64748b",
        legendFg: "#475569",
        grid: "rgba(224, 226, 232, 0.65)",
        pieStroke: "#ffffff",
      };
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "#cbd5e1",
  SUBMITTED: "#60a5fa",
  IN_REVIEW: "#a78bfa",
  IN_PROGRESS: "#fbbf24",
  PENDING_REVIEW: "#fb923c",
  ON_HOLD: "#f87171",
  CLOSED: "#34d399",
  CANCELLED: "#94a3b8",
};

const OUTCOME_COLORS: Record<string, string> = {
  SUCCESSFUL: "#34d399",
  SUCCESSFUL_WITH_ISSUES: "#facc15",
  UNSUCCESSFUL: "#fb7185",
  WITHDRAWN: "#94a3b8",
  REJECTED: "#fb923c",
  SUPERSEDED: "#a78bfa",
  ABANDONED: "#cbd5e1",
  EXPIRED: "#9ca3af",
};

const BUCKET_COLORS: Record<string, string> = {
  "1-3": "#10b981",
  "4-7": "#f59e0b",
  "7+": "#ef4444",
};

export function OverviewChartsGrid({
  trendData,
  bucketDistribution,
  totalPending,
  statusData,
  outcomeData,
  topFormsData,
  forms,
  range,
  formId,
}: {
  trendData: WorkflowTrendPoint[];
  bucketDistribution: BucketDistributionItem[];
  totalPending: number;
  statusData: WorkflowBucketCount[];
  outcomeData: WorkflowBucketCount[];
  topFormsData: WorkflowBucketCount[];
  forms: WorkflowFormOption[];
  range: string;
  formId: string | null;
}) {
  const router = useRouter();
  const palette = useChartPalette();
  const formIdByName = new Map(forms.map((f) => [f.name, f.id]));

  const openPendingBucket = (bucket: string) => {
    const params = new URLSearchParams({ tab: "pending", range, bucket });
    if (formId) params.set("formId", formId);
    router.push(`/workflows/analytics?${params.toString()}`);
  };

  const openFormFilter = (name: string) => {
    const targetId = formIdByName.get(name);
    if (!targetId) return;
    const params = new URLSearchParams({
      tab: "overview",
      range,
      formId: targetId,
    });
    router.push(`/workflows/analytics?${params.toString()}`);
  };
  const tickStyle = { fill: palette.axisTick, fontSize: 11 };
  const tooltipStyle = {
    backgroundColor: palette.tooltipBg,
    border: 0,
    borderRadius: 8,
    color: palette.tooltipFg,
    fontSize: 12,
  };

  const totalStatus = statusData.reduce((s, d) => s + d.value, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <h3 className="text-foreground text-sm font-medium">
            Requests over time
          </h3>
          <p className="text-muted-foreground mb-3 text-xs">
            Daily submissions vs. closures
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="wfSubmittedFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.45} />
                    <stop
                      offset="100%"
                      stopColor="#fbbf24"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={tickStyle}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={20}
                />
                <YAxis
                  tick={tickStyle}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: palette.tooltipFg }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11, color: palette.legendFg }}
                  iconType="circle"
                />
                <Area
                  type="monotone"
                  dataKey="submitted"
                  name="Submitted"
                  stroke="#fbbf24"
                  strokeWidth={2.5}
                  fill="url(#wfSubmittedFill)"
                />
                <Line
                  type="monotone"
                  dataKey="closed"
                  name="Closed"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-foreground text-sm font-medium">
            Pending backlog SLA mix
          </h3>
          <p className="text-muted-foreground mb-3 text-xs">
            Business days (Riyadh, Fri/Sat excluded)
          </p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  formatter={(value) => [`${Number(value)} pending`, "Steps"]}
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: palette.tooltipFg }}
                />
                <Pie
                  data={bucketDistribution}
                  dataKey="count"
                  nameKey="label"
                  innerRadius="58%"
                  outerRadius="88%"
                  paddingAngle={3}
                  stroke={palette.pieStroke}
                  strokeWidth={2}
                  className="cursor-pointer"
                  onClick={(_data, index) => {
                    const entry = bucketDistribution[index];
                    if (entry?.bucket) openPendingBucket(entry.bucket);
                  }}
                >
                  {bucketDistribution.map((entry) => (
                    <Cell
                      key={entry.bucket}
                      fill={BUCKET_COLORS[entry.bucket] ?? "#94a3b8"}
                      className="cursor-pointer"
                    />
                  ))}
                </Pie>
                <text
                  x="50%"
                  y="46%"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-foreground text-xl font-bold"
                >
                  {totalPending}
                </text>
                <text
                  x="50%"
                  y="59%"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-muted-foreground text-[10px] tracking-wider uppercase"
                >
                  Pending
                </text>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {bucketDistribution.map((b) => (
              <button
                key={b.bucket}
                type="button"
                onClick={() => openPendingBucket(b.bucket)}
                className="hover:bg-muted/60 flex w-full items-center justify-between rounded px-1.5 py-1 transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: BUCKET_COLORS[b.bucket] }}
                  />
                  {b.label}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {b.count} · {Math.round(b.percent)}%
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="text-foreground text-sm font-medium">By status</h3>
          <p className="text-muted-foreground mb-3 text-xs">
            {totalStatus} total request{totalStatus === 1 ? "" : "s"}
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  formatter={(value, name) => {
                    const v = Number(value);
                    const pct =
                      totalStatus > 0 ? Math.round((v / totalStatus) * 100) : 0;
                    return [`${v} (${pct}%)`, String(name)];
                  }}
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: palette.tooltipFg }}
                />
                <Legend
                  layout="vertical"
                  verticalAlign="middle"
                  align="right"
                  wrapperStyle={{ fontSize: 11, color: palette.legendFg }}
                  iconType="circle"
                />
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="54%"
                  outerRadius="86%"
                  paddingAngle={2}
                  stroke={palette.pieStroke}
                  strokeWidth={2}
                >
                  {statusData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={STATUS_COLORS[entry.name] ?? "#cbd5e1"}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-foreground text-sm font-medium">By outcome</h3>
          <p className="text-muted-foreground mb-3 text-xs">
            Closed / terminal requests
          </p>
          {outcomeData.length === 0 ? (
            <div className="text-muted-foreground flex h-56 items-center justify-center text-sm">
              No terminal requests yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={outcomeData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 24 }}
                >
                  <CartesianGrid stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={tickStyle}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={tickStyle}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: palette.tooltipFg }}
                  />
                  <Bar dataKey="value" name="Requests" radius={[6, 6, 0, 0]}>
                    {outcomeData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={OUTCOME_COLORS[entry.name] ?? "#94a3b8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-foreground text-sm font-medium">Top forms</h3>
          <p className="text-muted-foreground mb-3 text-xs">
            By submission volume
          </p>
          {topFormsData.length === 0 ? (
            <div className="text-muted-foreground flex h-56 items-center justify-center text-sm">
              No submissions in this period.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topFormsData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke={palette.grid} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={tickStyle}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fill: palette.legendFg, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={110}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: palette.tooltipFg }}
                  />
                  <Bar
                    dataKey="value"
                    name="Submissions"
                    fill="#fbbf24"
                    radius={[0, 6, 6, 0]}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      const name = (entry as { name?: string })?.name;
                      if (name) openFormFilter(name);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
