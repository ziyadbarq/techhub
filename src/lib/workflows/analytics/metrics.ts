/**
 * Pure analytics computation helpers for Workflow Analytics Hub.
 *
 * Computes bottleneck severity scores, SLA aging distributions,
 * completed-step cycle-time percentiles, approver workload/delay
 * metrics, department backlog rollups, and executive summary signals.
 */

import {
  CRITICAL_SLA_DAYS,
  SLA_BUCKET_LABELS,
  SLA_BUCKET_ORDER,
  WARNING_SLA_DAYS,
  formatSmartBusinessDays,
  getSlaBucket,
  type SlaBucket,
} from "./business-time";

export type SeverityLevel = "Critical" | "Warning" | "Normal";

export interface ActiveStepItem {
  stepInstanceId: string;
  requestId: string;
  referenceNumber: string;
  formId: string;
  formName: string;
  requestStatus: string;
  stepKey: string;
  stepName: string;
  activatedAt: Date;
  businessDays: number;
  slaBucket: SlaBucket;
  hasBreach: boolean;
  requesterName: string;
  requesterEmail: string;
  assignees: Array<{
    userId: string;
    name: string;
    email: string;
    title: string | null;
    orgUnitId: string | null;
    orgUnitName: string | null;
    orgUnitManagerName: string | null;
    orgUnitManagerEmail: string | null;
  }>;
}

export interface CompletedStepSample {
  stepKey: string;
  stepName: string;
  businessDays: number;
}

export interface StepBottleneckMetric {
  stepKey: string;
  stepName: string;
  pendingCount: number;
  criticalCount: number;
  avgBusinessDays: number;
  maxBusinessDays: number;
  completedCount: number;
  completedAvgDays: number | null;
  completedP50Days: number | null;
  completedP90Days: number | null;
  breachCount: number;
  severityScore: number;
  severity: SeverityLevel;
}

export interface BucketDistributionItem {
  bucket: SlaBucket;
  label: string;
  count: number;
  percent: number;
}

export interface ApproverMetric {
  userId: string;
  name: string;
  email: string;
  title: string | null;
  orgUnitName: string | null;
  pendingCount: number;
  overdueCount: number;
  avgBusinessDays: number;
  maxBusinessDays: number;
  buckets: Record<SlaBucket, number>;
  entries: ActiveStepItem[];
}

export interface DepartmentMetric {
  orgUnitId: string;
  name: string;
  managerName: string | null;
  managerEmail: string | null;
  pendingCount: number;
  criticalCount: number;
  avgBusinessDays: number;
  maxBusinessDays: number;
  assigneeCount: number;
  entries: ActiveStepItem[];
}

export interface FormSlaExposure {
  formId: string;
  formName: string;
  pendingCount: number;
  avgBusinessDays: number;
  maxBusinessDays: number;
  overdueCount: number;
  buckets: Record<SlaBucket, number>;
  topBottleneckStep: {
    stepName: string;
    count: number;
    avgBusinessDays: number;
  } | null;
}

/** Calculate percentile (0..1) from an array of numbers. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * p) - 1),
  );
  return sorted[index] ?? null;
}

/** Classify step severity from weighted score and avg delay. */
export function classifyStepSeverity(
  severityScore: number,
  avgBusinessDays: number,
): SeverityLevel {
  if (severityScore >= 0.7 || avgBusinessDays >= CRITICAL_SLA_DAYS) {
    return "Critical";
  }
  if (severityScore >= 0.4 || avgBusinessDays >= WARNING_SLA_DAYS) {
    return "Warning";
  }
  return "Normal";
}

/** Classify a single pending item's SLA severity. */
export function classifyEntrySeverity(businessDays: number): SeverityLevel {
  if (businessDays >= CRITICAL_SLA_DAYS) return "Critical";
  if (businessDays >= WARNING_SLA_DAYS) return "Warning";
  return "Normal";
}

/**
 * Aggregate active steps + completed step samples into ranked bottleneck metrics.
 * Weighted severity score: 50% pending volume + 35% avg delay + 15% max delay.
 */
export function computeStepBottlenecks(
  activeItems: ActiveStepItem[],
  completedSamples: CompletedStepSample[],
  breachesByStepKey: Map<string, number> = new Map(),
): StepBottleneckMetric[] {
  const activeMap = new Map<
    string,
    {
      stepKey: string;
      stepName: string;
      count: number;
      criticalCount: number;
      totalDays: number;
      maxDays: number;
    }
  >();

  for (const item of activeItems) {
    const key = item.stepName;
    const existing = activeMap.get(key) ?? {
      stepKey: item.stepKey,
      stepName: item.stepName,
      count: 0,
      criticalCount: 0,
      totalDays: 0,
      maxDays: 0,
    };
    existing.count += 1;
    if (item.businessDays >= CRITICAL_SLA_DAYS) {
      existing.criticalCount += 1;
    }
    existing.totalDays += item.businessDays;
    existing.maxDays = Math.max(existing.maxDays, item.businessDays);
    activeMap.set(key, existing);
  }

  const completedMap = new Map<string, number[]>();
  for (const sample of completedSamples) {
    const arr = completedMap.get(sample.stepName) ?? [];
    arr.push(sample.businessDays);
    completedMap.set(sample.stepName, arr);
  }

  const raw = Array.from(activeMap.values()).map((row) => {
    const avgBusinessDays = row.count > 0 ? row.totalDays / row.count : 0;
    const completedList = completedMap.get(row.stepName) ?? [];
    const completedAvgDays =
      completedList.length > 0
        ? completedList.reduce((a, b) => a + b, 0) / completedList.length
        : null;
    return {
      stepKey: row.stepKey,
      stepName: row.stepName,
      pendingCount: row.count,
      criticalCount: row.criticalCount,
      avgBusinessDays,
      maxBusinessDays: row.maxDays,
      completedCount: completedList.length,
      completedAvgDays,
      completedP50Days: percentile(completedList, 0.5),
      completedP90Days: percentile(completedList, 0.9),
      breachCount: breachesByStepKey.get(row.stepKey) ?? 0,
    };
  });

  if (raw.length === 0) return [];

  const maxCount = Math.max(1, ...raw.map((r) => r.pendingCount));
  const maxAvg = Math.max(1, ...raw.map((r) => r.avgBusinessDays));
  const maxMax = Math.max(1, ...raw.map((r) => r.maxBusinessDays));

  return raw
    .map((row) => {
      const countScore = row.pendingCount / maxCount;
      const avgScore = row.avgBusinessDays / maxAvg;
      const maxScore = row.maxBusinessDays / maxMax;
      const severityScore =
        countScore * 0.5 + avgScore * 0.35 + maxScore * 0.15;
      return {
        ...row,
        severityScore,
        severity: classifyStepSeverity(severityScore, row.avgBusinessDays),
      };
    })
    .sort((a, b) => {
      if (b.severityScore !== a.severityScore) {
        return b.severityScore - a.severityScore;
      }
      return b.pendingCount - a.pendingCount;
    });
}

/** Build SLA aging bucket distribution across active pending items. */
export function computeBucketDistribution(
  activeItems: ActiveStepItem[],
): BucketDistributionItem[] {
  const counts: Record<SlaBucket, number> = {
    "1-3": 0,
    "4-7": 0,
    "7+": 0,
  };
  for (const item of activeItems) {
    counts[getSlaBucket(item.businessDays)] += 1;
  }
  const total = activeItems.length;
  return SLA_BUCKET_ORDER.map((bucket) => ({
    bucket,
    label: SLA_BUCKET_LABELS[bucket],
    count: counts[bucket],
    percent: total > 0 ? (counts[bucket] / total) * 100 : 0,
  }));
}

/** Aggregate pending workload & delay per approver user. */
export function computeApproverMetrics(
  activeItems: ActiveStepItem[],
): ApproverMetric[] {
  const byUser = new Map<
    string,
    {
      userId: string;
      name: string;
      email: string;
      title: string | null;
      orgUnitName: string | null;
      totalDays: number;
      maxDays: number;
      overdueCount: number;
      buckets: Record<SlaBucket, number>;
      entries: ActiveStepItem[];
    }
  >();

  for (const item of activeItems) {
    for (const assignee of item.assignees) {
      const existing = byUser.get(assignee.userId) ?? {
        userId: assignee.userId,
        name: assignee.name,
        email: assignee.email,
        title: assignee.title,
        orgUnitName: assignee.orgUnitName,
        totalDays: 0,
        maxDays: 0,
        overdueCount: 0,
        buckets: { "1-3": 0, "4-7": 0, "7+": 0 },
        entries: [],
      };
      existing.totalDays += item.businessDays;
      existing.maxDays = Math.max(existing.maxDays, item.businessDays);
      if (item.businessDays >= CRITICAL_SLA_DAYS) {
        existing.overdueCount += 1;
      }
      existing.buckets[item.slaBucket] += 1;
      existing.entries.push(item);
      byUser.set(assignee.userId, existing);
    }
  }

  return Array.from(byUser.values())
    .map((u) => {
      const pendingCount = u.entries.length;
      return {
        userId: u.userId,
        name: u.name,
        email: u.email,
        title: u.title,
        orgUnitName: u.orgUnitName,
        pendingCount,
        overdueCount: u.overdueCount,
        avgBusinessDays: pendingCount > 0 ? u.totalDays / pendingCount : 0,
        maxBusinessDays: u.maxDays,
        buckets: u.buckets,
        entries: [...u.entries].sort((a, b) => b.businessDays - a.businessDays),
      };
    })
    .sort((a, b) => {
      if (b.pendingCount !== a.pendingCount) {
        return b.pendingCount - a.pendingCount;
      }
      return b.avgBusinessDays - a.avgBusinessDays;
    });
}

/** Aggregate pending approvals by OrganizationUnit (native TechHub departments). */
export function computeDepartmentMetrics(
  activeItems: ActiveStepItem[],
): DepartmentMetric[] {
  const byDept = new Map<
    string,
    {
      orgUnitId: string;
      name: string;
      managerName: string | null;
      managerEmail: string | null;
      assigneeIds: Set<string>;
      entriesByStepId: Map<string, ActiveStepItem>;
    }
  >();

  for (const item of activeItems) {
    if (item.assignees.length === 0) {
      const key = "unassigned";
      const existing = byDept.get(key) ?? {
        orgUnitId: key,
        name: "Unassigned",
        managerName: null,
        managerEmail: null,
        assigneeIds: new Set<string>(),
        entriesByStepId: new Map<string, ActiveStepItem>(),
      };
      existing.entriesByStepId.set(item.stepInstanceId, item);
      byDept.set(key, existing);
      continue;
    }

    for (const assignee of item.assignees) {
      const orgUnitId = assignee.orgUnitId ?? "no-department";
      const name = assignee.orgUnitName ?? "No Department";
      const existing = byDept.get(orgUnitId) ?? {
        orgUnitId,
        name,
        managerName: assignee.orgUnitManagerName,
        managerEmail: assignee.orgUnitManagerEmail,
        assigneeIds: new Set<string>(),
        entriesByStepId: new Map<string, ActiveStepItem>(),
      };
      existing.assigneeIds.add(assignee.userId);
      existing.entriesByStepId.set(item.stepInstanceId, item);
      byDept.set(orgUnitId, existing);
    }
  }

  return Array.from(byDept.values())
    .map((dept) => {
      const entries = Array.from(dept.entriesByStepId.values()).sort(
        (a, b) => b.businessDays - a.businessDays,
      );
      const pendingCount = entries.length;
      const totalDays = entries.reduce((sum, e) => sum + e.businessDays, 0);
      const maxBusinessDays = entries.reduce(
        (max, e) => Math.max(max, e.businessDays),
        0,
      );
      const criticalCount = entries.filter(
        (e) => e.businessDays >= CRITICAL_SLA_DAYS,
      ).length;
      return {
        orgUnitId: dept.orgUnitId,
        name: dept.name,
        managerName: dept.managerName,
        managerEmail: dept.managerEmail,
        pendingCount,
        criticalCount,
        avgBusinessDays: pendingCount > 0 ? totalDays / pendingCount : 0,
        maxBusinessDays,
        assigneeCount: dept.assigneeIds.size,
        entries,
      };
    })
    .sort((a, b) => {
      if (b.pendingCount !== a.pendingCount) {
        return b.pendingCount - a.pendingCount;
      }
      return b.avgBusinessDays - a.avgBusinessDays;
    });
}

/** Aggregate SLA exposure & primary bottleneck step per Form. */
export function computeFormSlaExposure(
  activeItems: ActiveStepItem[],
): FormSlaExposure[] {
  const byForm = new Map<
    string,
    {
      formId: string;
      formName: string;
      items: ActiveStepItem[];
    }
  >();

  for (const item of activeItems) {
    const existing = byForm.get(item.formId) ?? {
      formId: item.formId,
      formName: item.formName,
      items: [],
    };
    existing.items.push(item);
    byForm.set(item.formId, existing);
  }

  return Array.from(byForm.values())
    .map((form) => {
      const buckets: Record<SlaBucket, number> = {
        "1-3": 0,
        "4-7": 0,
        "7+": 0,
      };
      let totalDays = 0;
      let maxDays = 0;
      const stepMap = new Map<string, { count: number; totalDays: number }>();

      for (const item of form.items) {
        buckets[item.slaBucket] += 1;
        totalDays += item.businessDays;
        maxDays = Math.max(maxDays, item.businessDays);
        const st = stepMap.get(item.stepName) ?? { count: 0, totalDays: 0 };
        st.count += 1;
        st.totalDays += item.businessDays;
        stepMap.set(item.stepName, st);
      }

      const topStepEntry = Array.from(stepMap.entries())
        .map(([stepName, stats]) => ({
          stepName,
          count: stats.count,
          avgBusinessDays: stats.totalDays / Math.max(1, stats.count),
        }))
        .sort((a, b) => b.avgBusinessDays - a.avgBusinessDays)[0];

      return {
        formId: form.formId,
        formName: form.formName,
        pendingCount: form.items.length,
        avgBusinessDays:
          form.items.length > 0 ? totalDays / form.items.length : 0,
        maxBusinessDays: maxDays,
        overdueCount: buckets["7+"],
        buckets,
        topBottleneckStep: topStepEntry ?? null,
      };
    })
    .sort((a, b) => b.pendingCount - a.pendingCount);
}

/** Generate 3 concise executive operational signals for the Overview header. */
export function buildExecutiveSignals(params: {
  totalPending: number;
  criticalCount: number;
  avgPendingDays: number | null;
  longestPendingDays: number | null;
  topBottleneck: StepBottleneckMetric | null;
}): string[] {
  const {
    totalPending,
    criticalCount,
    avgPendingDays,
    longestPendingDays,
    topBottleneck,
  } = params;

  const criticalShare =
    totalPending > 0 ? Math.round((criticalCount / totalPending) * 100) : 0;

  return [
    topBottleneck
      ? `${topBottleneck.stepName} is the leading bottleneck with ${topBottleneck.pendingCount} pending step${topBottleneck.pendingCount === 1 ? "" : "s"} (avg ${formatSmartBusinessDays(topBottleneck.avgBusinessDays)}).`
      : "No active pending workflow steps detected.",
    criticalCount > 0
      ? `${criticalCount} pending step${criticalCount === 1 ? "" : "s"} exceed 7 business days (${criticalShare}% of active backlog).`
      : "No pending steps exceed 7 business days.",
    avgPendingDays !== null && totalPending > 0
      ? `Average pending age is ${formatSmartBusinessDays(avgPendingDays)}; longest open step is ${formatSmartBusinessDays(longestPendingDays)}.`
      : "All workflow queues are currently clear.",
  ];
}

/** Flatten a RequestFieldValue JSON payload into a clean export/display string. */
export function formatFieldValueForExport(
  value: unknown,
  userNameById?: Map<string, string>,
): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (userNameById?.has(value)) {
      return userNameById.get(value) ?? value;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => formatFieldValueForExport(item, userNameById))
      .filter(Boolean)
      .join(", ");
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    // Common lookup / user / attachment shapes
    if (typeof obj.label === "string") return obj.label;
    if (typeof obj.name === "string") return obj.name;
    if (typeof obj.filename === "string") return obj.filename;
    if (typeof obj.referenceNumber === "string") return obj.referenceNumber;
    return JSON.stringify(value);
  }
  return String(value);
}
