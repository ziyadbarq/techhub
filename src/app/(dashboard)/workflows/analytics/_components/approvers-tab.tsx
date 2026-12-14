"use no memo";
"use client";

import { ExternalLink, UserCheck } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import {
  SLA_BUCKET_LABELS,
  classifyEntrySeverity,
  formatBusinessDaysCompact,
  formatRiyadhDateTime,
  formatSmartBusinessDays,
  type ApproverMetric,
  type SlaBucket,
} from "@/lib/workflows/analytics";
import {
  ContactActions,
  ExportMenu,
  SeverityBadge,
  severityBorderClass,
} from "./shared";
import { RequestPreviewDrawer } from "./request-preview-drawer";

export function ApproversTab({
  approvers,
  range,
  formId,
  initialUserId,
}: {
  approvers: ApproverMetric[];
  range: string;
  formId: string | null;
  initialUserId: string | null;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [selectedUserId, setSelectedUserId] = useState<string>(
    initialUserId ?? approvers[0]?.userId ?? "",
  );
  const [bucketFilter, setBucketFilter] = useState<SlaBucket | "all">("all");
  const [search, setSearch] = useState("");
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null);

  const topByLoad = useMemo(
    () =>
      [...approvers]
        .sort(
          (a, b) =>
            b.pendingCount - a.pendingCount ||
            b.maxBusinessDays - a.maxBusinessDays,
        )
        .slice(0, 5),
    [approvers],
  );

  const topByDelay = useMemo(
    () =>
      [...approvers]
        .sort(
          (a, b) =>
            b.avgBusinessDays - a.avgBusinessDays ||
            b.pendingCount - a.pendingCount,
        )
        .slice(0, 5),
    [approvers],
  );

  const chartData = useMemo(
    () =>
      topByDelay.slice(0, 8).map((a) => ({
        userId: a.userId,
        name: a.name.split(" ").slice(0, 2).join(" "),
        fullName: a.name,
        pending: a.pendingCount,
        avgDays: Math.round(a.avgBusinessDays * 10) / 10,
      })),
    [topByDelay],
  );

  const filteredApprovers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return approvers;
    return approvers.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.orgUnitName ?? "").toLowerCase().includes(q),
    );
  }, [approvers, search]);

  const selectedApprover =
    approvers.find((a) => a.userId === selectedUserId) ??
    filteredApprovers[0] ??
    null;

  const selectedEntries = useMemo(() => {
    if (!selectedApprover) return [];
    if (bucketFilter === "all") return selectedApprover.entries;
    return selectedApprover.entries.filter((e) => e.slaBucket === bucketFilter);
  }, [selectedApprover, bucketFilter]);

  if (approvers.length === 0) {
    return (
      <Card className="p-5 py-12 text-center">
        <p className="text-foreground text-sm">No pending approver workload</p>
        <p className="text-muted-foreground mt-1 text-xs">
          There are currently no active steps assigned to users.
        </p>
      </Card>
    );
  }

  const pendingColor = isDark ? "#fde68a" : "#60a5fa";
  const delayColor = isDark ? "#f59e0b" : "#1d4ed8";

  const buildUserExportHref = (userId: string, format: "xlsx" | "csv") => {
    const params = new URLSearchParams({
      type: "approver",
      format,
      range,
      userId,
      bucket: bucketFilter,
    });
    if (formId) params.set("formId", formId);
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Dual-axis Load vs Decision Delay Chart */}
      <Card className="p-5">
        <h3 className="text-foreground text-sm font-medium">
          Approval load vs. decision delay
        </h3>
        <p className="text-muted-foreground mb-4 text-xs">
          Compares pending queue volume against average pending business days to
          distinguish capacity bottlenecks from slow turnarounds
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 20, left: 0, bottom: 8 }}
            >
              <CartesianGrid
                stroke={isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)"}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: isDark ? "#cbd5e1" : "#475569", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fill: isDark ? "#a5a8b5" : "#64748b", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fill: isDark ? "#a5a8b5" : "#64748b", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value, name) =>
                  name === "pending"
                    ? [`${Number(value)} pending`, "Pending load"]
                    : [`${Number(value)} bus. days`, "Avg delay"]
                }
                contentStyle={{
                  backgroundColor: isDark
                    ? "rgba(240,240,245,0.96)"
                    : "rgba(28,28,30,0.95)",
                  border: 0,
                  borderRadius: 8,
                  color: isDark ? "#1c1c1e" : "#ffffff",
                  fontSize: 12,
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="pending"
                fill={pendingColor}
                radius={[6, 6, 0, 0]}
                className="cursor-pointer"
                onClick={(entry) => {
                  const id = (entry as { userId?: string })?.userId;
                  if (id) setSelectedUserId(id);
                }}
              />
              <Bar
                yAxisId="right"
                dataKey="avgDays"
                fill={delayColor}
                radius={[6, 6, 0, 0]}
                className="cursor-pointer"
                onClick={(entry) => {
                  const id = (entry as { userId?: string })?.userId;
                  if (id) setSelectedUserId(id);
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs">
          <span className="inline-flex items-center gap-2">
            <span
              className="h-2.5 w-5 rounded-full"
              style={{ backgroundColor: pendingColor }}
            />
            Pending load (left axis)
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="h-2.5 w-5 rounded-full"
              style={{ backgroundColor: delayColor }}
            />
            Avg delay in business days (right axis)
          </span>
        </div>
      </Card>

      {/* Top 5 Highest Load & Top 5 Slowest Approvers */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ApproverRankCard
          title="Highest pending load"
          subtitle="Where approvals are piling up most"
          list={topByLoad}
          metricLabel={(a) =>
            `${a.pendingCount} pending · Max ${formatBusinessDaysCompact(a.maxBusinessDays)}`
          }
          onSelect={(userId) => setSelectedUserId(userId)}
        />
        <ApproverRankCard
          title="Longest average delay"
          subtitle="Approvers with the oldest average pending items"
          list={topByDelay}
          metricLabel={(a) =>
            `${a.pendingCount} pending · Avg ${formatBusinessDaysCompact(a.avgBusinessDays)}`
          }
          onSelect={(userId) => setSelectedUserId(userId)}
        />
      </div>

      {/* Interactive Approver Drill-down */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-2">
            <UserCheck className="text-muted-foreground h-4 w-4" />
            <div>
              <h3 className="text-foreground text-sm font-medium">
                Approver queue drill-down
              </h3>
              <p className="text-muted-foreground text-xs">
                Inspect and export all pending steps waiting on a specific user
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter approver..."
              className="bg-background h-8 w-44 rounded-md border px-2.5 text-xs outline-none focus:ring-1"
            />
            <select
              value={selectedApprover?.userId ?? ""}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="bg-background h-8 rounded-md border px-2.5 text-xs"
              aria-label="Select approver"
            >
              {filteredApprovers.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.name} ({a.pendingCount})
                </option>
              ))}
            </select>
            <select
              value={bucketFilter}
              onChange={(e) =>
                setBucketFilter(e.target.value as SlaBucket | "all")
              }
              className="bg-background h-8 rounded-md border px-2.5 text-xs"
              aria-label="Filter SLA bucket"
            >
              <option value="all">All SLA buckets</option>
              <option value="1-3">{SLA_BUCKET_LABELS["1-3"]}</option>
              <option value="4-7">{SLA_BUCKET_LABELS["4-7"]}</option>
              <option value="7+">{SLA_BUCKET_LABELS["7+"]}</option>
            </select>
            {selectedApprover ? (
              <ExportMenu
                label="Export"
                options={[
                  {
                    label: "Approver Queue (XLSX)",
                    href: buildUserExportHref(selectedApprover.userId, "xlsx"),
                  },
                  {
                    label: "Approver Queue (CSV)",
                    href: buildUserExportHref(selectedApprover.userId, "csv"),
                  },
                ]}
              />
            ) : null}
          </div>
        </div>

        {selectedApprover ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-3.5">
              <div>
                <div className="text-sm font-semibold">
                  {selectedApprover.name}
                </div>
                <div className="text-muted-foreground text-xs">
                  {[
                    selectedApprover.title,
                    selectedApprover.orgUnitName,
                    selectedApprover.email,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-2 text-xs">
                  <span className="bg-muted rounded px-2 py-1">
                    1-3d: <strong>{selectedApprover.buckets["1-3"]}</strong>
                  </span>
                  <span className="bg-muted rounded px-2 py-1">
                    4-7d: <strong>{selectedApprover.buckets["4-7"]}</strong>
                  </span>
                  <span className="bg-muted rounded px-2 py-1">
                    7+d:{" "}
                    <strong className="text-rose-600 dark:text-rose-400">
                      {selectedApprover.buckets["7+"]}
                    </strong>
                  </span>
                </div>
                <ContactActions
                  email={selectedApprover.email}
                  subject={`Pending workflow approvals (${selectedApprover.pendingCount} open)`}
                />
              </div>
            </div>

            {selectedEntries.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No pending items in this SLA bucket.
              </p>
            ) : (
              <div className="divide-y rounded-lg border">
                {selectedEntries.map((item) => {
                  const sev = classifyEntrySeverity(item.businessDays);
                  return (
                    <div
                      key={item.stepInstanceId}
                      className={`hover:bg-muted/30 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors ${severityBorderClass(sev)}`}
                    >
                      <div className="min-w-[200px] flex-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewRequestId(item.requestId)}
                            className="font-mono font-semibold hover:underline"
                          >
                            {item.referenceNumber}
                          </button>
                          <SeverityBadge severity={sev} />
                        </div>
                        <div className="text-muted-foreground text-xs">
                          {item.formName} · {item.stepName}
                        </div>
                      </div>
                      <div className="text-right text-xs">
                        <div className="font-semibold">
                          {formatSmartBusinessDays(item.businessDays)}
                        </div>
                        <div className="text-muted-foreground">
                          since {formatRiyadhDateTime(item.activatedAt)}
                        </div>
                      </div>
                      <Link
                        href={`/workflows/requests/${item.requestId}`}
                        className="text-muted-foreground hover:text-foreground inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </Card>

      <RequestPreviewDrawer
        requestId={previewRequestId}
        onClose={() => setPreviewRequestId(null)}
      />
    </div>
  );
}

function ApproverRankCard({
  title,
  subtitle,
  list,
  metricLabel,
  onSelect,
}: {
  title: string;
  subtitle: string;
  list: ApproverMetric[];
  metricLabel: (a: ApproverMetric) => string;
  onSelect: (userId: string) => void;
}) {
  return (
    <Card className="space-y-3 p-5">
      <div>
        <h3 className="text-foreground text-sm font-medium">{title}</h3>
        <p className="text-muted-foreground text-xs">{subtitle}</p>
      </div>
      <div className="space-y-2">
        {list.map((owner, idx) => (
          <div
            key={owner.userId}
            className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
          >
            <button
              type="button"
              onClick={() => onSelect(owner.userId)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span className="text-muted-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">
                #{idx + 1}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium hover:underline">
                  {owner.name}
                </div>
                <div className="text-muted-foreground truncate text-xs">
                  {metricLabel(owner)}
                </div>
              </div>
            </button>
            <ContactActions email={owner.email} />
          </div>
        ))}
      </div>
    </Card>
  );
}
