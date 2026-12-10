/**
 * Workflow Analytics View Composer & Submission Export Query Layer.
 *
 * Batches all Prisma queries in parallel with `Promise.all` to avoid N+1
 * queries, resolves human-readable step names from pinned
 * `WorkflowVersion.graphJson`, and computes Riyadh business-day aging,
 * bottleneck severity, approver workload, and OrganizationUnit rollups.
 */

import type { Prisma, RequestOutcome, RequestStatus } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}
import {
  buildExecutiveSignals,
  classifyEntrySeverity,
  computeApproverMetrics,
  computeBucketDistribution,
  computeDepartmentMetrics,
  computeFormSlaExposure,
  computeStepBottlenecks,
  formatFieldValueForExport,
  getBusinessSecondsBetween,
  getSlaBucket,
  secondsToBusinessDays,
  type ActiveStepItem,
  type ApproverMetric,
  type BucketDistributionItem,
  type CompletedStepSample,
  type DepartmentMetric,
  type FormSlaExposure,
  type SeverityLevel,
  type SlaBucket,
  type StepBottleneckMetric,
} from "@/lib/workflows/analytics";
import { stepName } from "@/lib/workflows/builder/graph";
import {
  quickFilterWhere,
  requestSearchWhere,
  type QuickFilter,
} from "@/lib/workflows/request-list-filters";
import {
  requestListScopeWhere,
  type RequestListScope,
} from "@/lib/workflows/request-list-scope";

export type AnalyticsRange = "30" | "60" | "90" | "all";

export interface WorkflowAnalyticsFilters {
  range?: AnalyticsRange;
  formId?: string;
}

export interface WorkflowTrendPoint {
  day: string;
  isoDate: string;
  submitted: number;
  closed: number;
}

export interface WorkflowBucketCount {
  name: string;
  value: number;
}

export interface WorkflowFormOption {
  id: string;
  name: string;
  pendingCount: number;
  totalCount: number;
}

export interface WorkflowAnalyticsView {
  range: AnalyticsRange;
  selectedFormId: string | null;
  generatedAtIso: string;
  forms: WorkflowFormOption[];
  stepOptions: string[];
  summary: {
    totalRequests: number;
    openRequests: number;
    onHoldRequests: number;
    closedRequests: number;
    cancelledRequests: number;
    totalPendingSteps: number;
    criticalPendingSteps: number;
    criticalSharePercent: number;
    avgPendingBusinessDays: number | null;
    longestPendingBusinessDays: number | null;
    avgCycleHours: number;
    closedInRangeCount: number;
    successRatePercent: number;
    slaBreachesInRange: number;
  };
  signals: string[];
  trendData: WorkflowTrendPoint[];
  statusData: WorkflowBucketCount[];
  outcomeData: WorkflowBucketCount[];
  topFormsData: WorkflowBucketCount[];
  bucketDistribution: BucketDistributionItem[];
  formSlaExposure: FormSlaExposure[];
  stepBottlenecks: StepBottleneckMetric[];
  activeSteps: ActiveStepItem[];
  approvers: ApproverMetric[];
  departments: DepartmentMetric[];
}

export interface WorkflowSubmissionExportFilters {
  range?: AnalyticsRange;
  formId?: string;
  status?: string;
  outcome?: string;
  bucket?: SlaBucket | "all";
  q?: string;
  /** Optional scope restriction (used when exporting from /workflows/requests). */
  scope?: RequestListScope;
  quickFilter?: QuickFilter;
  currentUserId?: string;
  limit?: number;
}

export interface SubmissionExportColumn {
  key: string;
  label: string;
}

export interface SubmissionApprovalRow {
  requestId: string;
  referenceNumber: string;
  formName: string;
  requesterName: string;
  stepName: string;
  stepStatus: string;
  decision: string;
  actorOrAssignees: string;
  comment: string;
  decidedAt: Date | null;
  businessDays: number | null;
}

export interface SubmissionExportRow {
  requestId: string;
  referenceNumber: string;
  formId: string;
  formName: string;
  status: string;
  displayStatus: "Pending" | "Completed" | "Rejected" | "Cancelled";
  outcome: string;
  outcomeCode: string;
  holdReason: string;
  requesterName: string;
  requesterEmail: string;
  requesterDepartment: string;
  submittedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  cycleBusinessDays: number | null;
  currentStepName: string;
  currentStepActivatedAt: Date | null;
  assignees: string;
  assigneeEmails: string;
  pendingBusinessDays: number | null;
  slaBucket: SlaBucket | null;
  severity: SeverityLevel | null;
  approvalTrail: string;
  dynamicFields: Record<string, string>;
}

export interface SubmissionExportResult {
  rows: SubmissionExportRow[];
  approvals: SubmissionApprovalRow[];
  dynamicColumns: SubmissionExportColumn[];
  totalMatched: number;
  selectedFormName: string | null;
}

function rangeStartDate(range: AnalyticsRange, now: Date): Date | null {
  if (range === "all") return null;
  const days = Number(range);
  if (!Number.isFinite(days) || days <= 0) return null;
  return new Date(now.getTime() - days * 86_400_000);
}

function resolveStepNameFromGraph(graphJson: unknown, stepKey: string): string {
  const graph = graphJson as {
    steps?: Array<{ key: string; name?: string }>;
  } | null;
  const found = graph?.steps?.find((s) => s.key === stepKey);
  return stepName({ key: stepKey, name: found?.name });
}

function personDisplayName(
  person: { firstName: string; lastName: string } | null | undefined,
): string | null {
  if (!person) return null;
  const full = `${person.firstName} ${person.lastName}`.trim();
  return full || null;
}

const VALID_REQUEST_STATUSES = new Set<string>([
  "DRAFT",
  "SUBMITTED",
  "IN_REVIEW",
  "ON_HOLD",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "CLOSED",
  "CANCELLED",
]);

const VALID_REQUEST_OUTCOMES = new Set<string>([
  "SUCCESSFUL",
  "SUCCESSFUL_WITH_ISSUES",
  "UNSUCCESSFUL",
  "WITHDRAWN",
  "REJECTED",
  "SUPERSEDED",
  "ABANDONED",
  "EXPIRED",
]);

/**
 * Load the complete Workflow Analytics Hub view model in a single
 * batched pass.
 */
export async function getWorkflowAnalyticsData(
  filters: WorkflowAnalyticsFilters = {},
): Promise<WorkflowAnalyticsView> {
  const now = new Date();
  const range: AnalyticsRange = filters.range ?? "30";
  const selectedFormId =
    filters.formId && filters.formId !== "all" ? filters.formId : null;

  const since = rangeStartDate(range, now);
  const trendDays = range === "all" ? 90 : Number(range);
  const trendSince = new Date(now.getTime() - trendDays * 86_400_000);

  const formWhere: Prisma.RequestWhereInput = selectedFormId
    ? { formId: selectedFormId }
    : {};
  const rangeRequestWhere: Prisma.RequestWhereInput = {
    ...formWhere,
    ...(since ? { createdAt: { gte: since } } : {}),
  };

  const [
    allForms,
    allFormRequestCounts,
    byStatus,
    byOutcome,
    byFormInRange,
    recentSubmitted,
    recentClosed,
    activeStepInstances,
    completedStepInstances,
    slaBreachesInRange,
  ] = await Promise.all([
    getPrisma().form.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    getPrisma().request.groupBy({
      by: ["formId"],
      _count: { _all: true },
    }),
    getPrisma().request.groupBy({
      by: ["status"],
      where: formWhere,
      _count: { _all: true },
    }),
    getPrisma().request.groupBy({
      by: ["outcome"],
      where: { ...formWhere, outcome: { not: null } },
      _count: { _all: true },
    }),
    getPrisma().request.groupBy({
      by: ["formId"],
      where: rangeRequestWhere,
      _count: { _all: true },
    }),
    getPrisma().request.findMany({
      where: { ...formWhere, createdAt: { gte: trendSince } },
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    getPrisma().request.findMany({
      where: {
        ...formWhere,
        closedAt: { not: null, ...(since ? { gte: since } : {}) },
      },
      select: { submittedAt: true, closedAt: true, outcome: true },
    }),
    getPrisma().stepInstance.findMany({
      where: {
        status: "ACTIVE",
        request: {
          ...formWhere,
          status: { notIn: ["CLOSED", "CANCELLED", "DRAFT"] },
        },
      },
      include: {
        workflowVersion: { select: { graphJson: true } },
        request: {
          select: {
            id: true,
            referenceNumber: true,
            formId: true,
            status: true,
            form: { select: { name: true } },
            requester: { select: { name: true, email: true } },
          },
        },
        snapshots: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                person: {
                  select: {
                    title: true,
                    department: true,
                    orgUnitId: true,
                    orgUnit: {
                      select: {
                        id: true,
                        name: true,
                        manager: {
                          select: {
                            firstName: true,
                            lastName: true,
                            email: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        slaEscalationLogs: {
          select: { id: true },
          take: 1,
        },
      },
      orderBy: { activatedAt: "asc" },
      take: 1000,
    }),
    getPrisma().stepInstance.findMany({
      where: {
        status: "COMPLETED",
        activatedAt: { not: null },
        completedAt: { not: null, ...(since ? { gte: since } : {}) },
        request: formWhere,
      },
      select: {
        stepKey: true,
        activatedAt: true,
        completedAt: true,
        workflowVersion: { select: { graphJson: true } },
      },
      take: 2500,
    }),
    getPrisma().sLAEscalationLog.findMany({
      where: {
        ...(since ? { firedAt: { gte: since } } : {}),
        stepInstance: { request: formWhere },
      },
      select: {
        stepInstance: { select: { stepKey: true } },
      },
    }),
  ]);

  // Also get per-form pending counts across all forms when a specific form filter is active
  const allPendingByFormMap = new Map<string, number>();
  if (selectedFormId) {
    const grouped = await getPrisma().stepInstance.findMany({
      where: {
        status: "ACTIVE",
        request: { status: { notIn: ["CLOSED", "CANCELLED", "DRAFT"] } },
      },
      select: { request: { select: { formId: true } } },
    });
    for (const row of grouped) {
      const fId = row.request.formId;
      allPendingByFormMap.set(fId, (allPendingByFormMap.get(fId) ?? 0) + 1);
    }
  } else {
    for (const si of activeStepInstances) {
      const fId = si.request.formId;
      allPendingByFormMap.set(fId, (allPendingByFormMap.get(fId) ?? 0) + 1);
    }
  }

  const totalByFormMap = new Map(
    allFormRequestCounts.map((g) => [g.formId, g._count._all]),
  );
  const formNameById = new Map(allForms.map((f) => [f.id, f.name]));

  const forms: WorkflowFormOption[] = allForms.map((f) => ({
    id: f.id,
    name: f.name,
    pendingCount: allPendingByFormMap.get(f.id) ?? 0,
    totalCount: totalByFormMap.get(f.id) ?? 0,
  }));

  // Build active step items with Riyadh business-day aging
  const activeSteps: ActiveStepItem[] = activeStepInstances
    .map((si) => {
      const activatedAt = si.activatedAt ?? si.createdAt;
      const businessSeconds = getBusinessSecondsBetween(activatedAt, now);
      const businessDays = secondsToBusinessDays(businessSeconds);
      const resolvedName = resolveStepNameFromGraph(
        si.workflowVersion.graphJson,
        si.stepKey,
      );
      return {
        stepInstanceId: si.id,
        requestId: si.request.id,
        referenceNumber: si.request.referenceNumber,
        formId: si.request.formId,
        formName: si.request.form.name,
        requestStatus: si.request.status,
        stepKey: si.stepKey,
        stepName: resolvedName,
        activatedAt,
        businessDays,
        slaBucket: getSlaBucket(businessDays),
        hasBreach: si.slaEscalationLogs.length > 0,
        requesterName: si.request.requester.name ?? si.request.requester.email,
        requesterEmail: si.request.requester.email,
        assignees: si.snapshots.map((snap) => {
          const person = snap.user.person;
          const orgUnit = person?.orgUnit;
          return {
            userId: snap.user.id,
            name: snap.user.name ?? snap.user.email,
            email: snap.user.email,
            title: person?.title ?? null,
            orgUnitId: orgUnit?.id ?? null,
            orgUnitName: orgUnit?.name ?? person?.department ?? null,
            orgUnitManagerName: personDisplayName(orgUnit?.manager),
            orgUnitManagerEmail: orgUnit?.manager?.email ?? null,
          };
        }),
      };
    })
    .sort((a, b) => b.businessDays - a.businessDays);

  // Completed step samples
  const completedSamples: CompletedStepSample[] = completedStepInstances
    .filter((s) => s.activatedAt && s.completedAt)
    .map((s) => ({
      stepKey: s.stepKey,
      stepName: resolveStepNameFromGraph(
        s.workflowVersion.graphJson,
        s.stepKey,
      ),
      businessDays: secondsToBusinessDays(
        getBusinessSecondsBetween(s.activatedAt, s.completedAt),
      ),
    }));

  const breachesByStepKey = new Map<string, number>();
  for (const log of slaBreachesInRange) {
    const key = log.stepInstance.stepKey;
    breachesByStepKey.set(key, (breachesByStepKey.get(key) ?? 0) + 1);
  }

  // Compute all analytics aggregations
  const stepBottlenecks = computeStepBottlenecks(
    activeSteps,
    completedSamples,
    breachesByStepKey,
  );
  const bucketDistribution = computeBucketDistribution(activeSteps);
  const approvers = computeApproverMetrics(activeSteps);
  const departments = computeDepartmentMetrics(activeSteps);
  const formSlaExposure = computeFormSlaExposure(activeSteps);

  // Status, Outcome, Top Forms
  const statusData: WorkflowBucketCount[] = byStatus
    .map((g) => ({ name: g.status, value: g._count._all }))
    .sort((a, b) => b.value - a.value);

  const outcomeData: WorkflowBucketCount[] = byOutcome
    .map((g) => ({ name: String(g.outcome), value: g._count._all }))
    .sort((a, b) => b.value - a.value);

  const topFormsData: WorkflowBucketCount[] = byFormInRange
    .map((g) => ({
      name: formNameById.get(g.formId) ?? g.formId.slice(0, 8),
      value: g._count._all,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  // Daily trend buckets (submitted vs closed)
  const dayKeys: string[] = [];
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    dayKeys.push(d.toISOString().slice(0, 10));
  }
  const submittedByDay: Record<string, number> = Object.fromEntries(
    dayKeys.map((k) => [k, 0]),
  );
  const closedByDay: Record<string, number> = Object.fromEntries(
    dayKeys.map((k) => [k, 0]),
  );
  for (const r of recentSubmitted) {
    const key = r.createdAt.toISOString().slice(0, 10);
    if (key in submittedByDay) submittedByDay[key]! += 1;
  }
  for (const r of recentClosed) {
    if (!r.closedAt) continue;
    const key = r.closedAt.toISOString().slice(0, 10);
    if (key in closedByDay) closedByDay[key]! += 1;
  }
  const trendData: WorkflowTrendPoint[] = dayKeys.map((isoDate) => ({
    day: isoDate.slice(5),
    isoDate,
    submitted: submittedByDay[isoDate] ?? 0,
    closed: closedByDay[isoDate] ?? 0,
  }));

  // Summary KPIs
  const totalRequests = byStatus.reduce((s, g) => s + g._count._all, 0);
  const closedRequests =
    byStatus.find((g) => g.status === "CLOSED")?._count._all ?? 0;
  const cancelledRequests =
    byStatus.find((g) => g.status === "CANCELLED")?._count._all ?? 0;
  const onHoldRequests =
    byStatus.find((g) => g.status === "ON_HOLD")?._count._all ?? 0;
  const openRequests = totalRequests - closedRequests - cancelledRequests;

  const totalPendingSteps = activeSteps.length;
  const criticalPendingSteps = activeSteps.filter(
    (s) => s.slaBucket === "7+",
  ).length;
  const criticalSharePercent =
    totalPendingSteps > 0
      ? Math.round((criticalPendingSteps / totalPendingSteps) * 100)
      : 0;
  const avgPendingBusinessDays =
    totalPendingSteps > 0
      ? activeSteps.reduce((sum, s) => sum + s.businessDays, 0) /
        totalPendingSteps
      : null;
  const longestPendingBusinessDays =
    totalPendingSteps > 0
      ? activeSteps.reduce((max, s) => Math.max(max, s.businessDays), 0)
      : null;

  const cycleSamples: number[] = [];
  let successfulClosed = 0;
  for (const r of recentClosed) {
    if (r.outcome === "SUCCESSFUL") successfulClosed += 1;
    if (r.submittedAt && r.closedAt) {
      cycleSamples.push(r.closedAt.getTime() - r.submittedAt.getTime());
    }
  }
  const avgCycleHours =
    cycleSamples.length > 0
      ? cycleSamples.reduce((a, b) => a + b, 0) /
        cycleSamples.length /
        3_600_000
      : 0;
  const successRatePercent =
    recentClosed.length > 0
      ? Math.round((successfulClosed / recentClosed.length) * 100)
      : 0;

  const signals = buildExecutiveSignals({
    totalPending: totalPendingSteps,
    criticalCount: criticalPendingSteps,
    avgPendingDays: avgPendingBusinessDays,
    longestPendingDays: longestPendingBusinessDays,
    topBottleneck: stepBottlenecks[0] ?? null,
  });

  const stepOptions = Array.from(
    new Set(activeSteps.map((s) => s.stepName)),
  ).sort((a, b) => a.localeCompare(b));

  return {
    range,
    selectedFormId,
    generatedAtIso: now.toISOString(),
    forms,
    stepOptions,
    summary: {
      totalRequests,
      openRequests,
      onHoldRequests,
      closedRequests,
      cancelledRequests,
      totalPendingSteps,
      criticalPendingSteps,
      criticalSharePercent,
      avgPendingBusinessDays,
      longestPendingBusinessDays,
      avgCycleHours,
      closedInRangeCount: recentClosed.length,
      successRatePercent,
      slaBreachesInRange: slaBreachesInRange.length,
    },
    signals,
    trendData,
    statusData,
    outcomeData,
    topFormsData,
    bucketDistribution,
    formSlaExposure,
    stepBottlenecks,
    activeSteps,
    approvers,
    departments,
  };
}

const STEP_DECISION_ACTIONS = [
  "step.approve",
  "step.reject",
  "step.complete",
  "step.acknowledge",
  "step.skip",
  "step.force_advance",
] as const;

function toDisplayStatus(
  status: string,
  outcome: string | null | undefined,
): "Pending" | "Completed" | "Rejected" | "Cancelled" {
  if (status === "CANCELLED") return "Cancelled";
  if (outcome === "REJECTED" || outcome === "UNSUCCESSFUL") return "Rejected";
  if (status === "CLOSED") return "Completed";
  return "Pending";
}

function formatAuditDecisionLabel(action: string): string {
  switch (action) {
    case "step.approve":
      return "Approved";
    case "step.reject":
      return "Rejected";
    case "step.complete":
      return "Completed";
    case "step.acknowledge":
      return "Acknowledged";
    case "step.skip":
      return "Skipped";
    case "step.force_advance":
      return "Force Advanced";
    default:
      return action.replace(/^step\./, "");
  }
}

function extractAuditComment(payloadJson: unknown): string {
  if (!payloadJson || typeof payloadJson !== "object") return "";
  const raw = (payloadJson as Record<string, unknown>).comment;
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * Fetch workflow submissions with dynamic form-field columns for the
 * Submissions & Export tab and /api/workflow/analytics/export?type=submissions.
 */
export async function getWorkflowSubmissionsForExport(
  filters: WorkflowSubmissionExportFilters = {},
): Promise<SubmissionExportResult> {
  const now = new Date();
  const range: AnalyticsRange = filters.range ?? "30";
  const since = rangeStartDate(range, now);
  const selectedFormId =
    filters.formId && filters.formId !== "all" ? filters.formId : null;
  const take = Math.min(Math.max(1, filters.limit ?? 2000), 5000);

  const andClauses: Prisma.RequestWhereInput[] = [];

  if (filters.scope && filters.currentUserId) {
    andClauses.push(
      requestListScopeWhere(filters.scope, filters.currentUserId),
    );
  }
  if (filters.quickFilter && filters.currentUserId) {
    andClauses.push(
      quickFilterWhere(filters.quickFilter, filters.currentUserId),
    );
  }
  if (selectedFormId) {
    andClauses.push({ formId: selectedFormId });
  }
  if (since) {
    andClauses.push({ createdAt: { gte: since } });
  }
  if (filters.status && VALID_REQUEST_STATUSES.has(filters.status)) {
    andClauses.push({ status: filters.status as RequestStatus });
  }
  if (filters.outcome && VALID_REQUEST_OUTCOMES.has(filters.outcome)) {
    andClauses.push({ outcome: filters.outcome as RequestOutcome });
  }
  if (filters.q && filters.q.trim()) {
    andClauses.push(requestSearchWhere(filters.q.trim()));
  }

  const where: Prisma.RequestWhereInput =
    andClauses.length > 0 ? { AND: andClauses } : {};

  const [totalMatched, requests, selectedForm] = await Promise.all([
    getPrisma().request.count({ where }),
    getPrisma().request.findMany({
      where,
      include: {
        form: { select: { id: true, name: true } },
        workflowVersion: { select: { graphJson: true } },
        requester: {
          select: {
            id: true,
            name: true,
            email: true,
            person: {
              select: {
                department: true,
                orgUnit: { select: { name: true } },
              },
            },
          },
        },
        holdReason: { select: { label: true } },
        outcomeCode: { select: { label: true } },
        stepInstances: {
          include: {
            snapshots: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
            auditEntries: {
              where: { action: { in: [...STEP_DECISION_ACTIONS] } },
              include: {
                actor: { select: { name: true, email: true } },
              },
              orderBy: { createdAt: "asc" },
            },
          },
          orderBy: [{ activatedAt: "asc" }, { createdAt: "asc" }],
        },
        accessServiceSnapshots: {
          select: { sourceFieldKey: true, serviceName: true },
        },
        fieldValues: selectedFormId
          ? { select: { fieldKey: true, valueJson: true } }
          : false,
      },
      orderBy: [{ createdAt: "desc" }],
      take,
    }),
    selectedFormId
      ? getPrisma().form.findUnique({
          where: { id: selectedFormId },
          select: {
            name: true,
            publishedVersion: {
              select: {
                fields: {
                  where: { type: { not: "SECTION_HEADER" } },
                  select: {
                    key: true,
                    label: true,
                    type: true,
                    position: true,
                  },
                  orderBy: { position: "asc" },
                },
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  // Build dynamic columns & resolve user-picker field IDs to names when a single form is selected
  const dynamicColumns: SubmissionExportColumn[] = [];
  const userPickerKeys = new Set<string>();
  if (selectedForm?.publishedVersion?.fields) {
    for (const field of selectedForm.publishedVersion.fields) {
      dynamicColumns.push({ key: field.key, label: field.label });
      if (field.type === "USER_PICKER" || field.type === "MULTI_USER_PICKER") {
        userPickerKeys.add(field.key);
      }
    }
  }

  // Collect referenced user IDs from USER_PICKER fields so exports show real names
  const referencedUserIds = new Set<string>();
  if (userPickerKeys.size > 0) {
    for (const req of requests) {
      const fvs = (req.fieldValues ?? []) as Array<{
        fieldKey: string;
        valueJson: unknown;
      }>;
      for (const fv of fvs) {
        if (!userPickerKeys.has(fv.fieldKey)) continue;
        if (typeof fv.valueJson === "string" && fv.valueJson.length >= 20) {
          referencedUserIds.add(fv.valueJson);
        } else if (Array.isArray(fv.valueJson)) {
          for (const item of fv.valueJson) {
            if (typeof item === "string" && item.length >= 20) {
              referencedUserIds.add(item);
            }
          }
        }
      }
    }
  }

  const userNameById = new Map<string, string>();
  if (referencedUserIds.size > 0) {
    const users = await getPrisma().user.findMany({
      where: { id: { in: Array.from(referencedUserIds) } },
      select: { id: true, name: true, email: true },
    });
    for (const u of users) {
      userNameById.set(u.id, u.name ?? u.email);
    }
  }

  const approvalsByRequestId = new Map<string, SubmissionApprovalRow[]>();

  let rows: SubmissionExportRow[] = requests.map((req) => {
    const active = req.stepInstances.find((s) => s.status === "ACTIVE") ?? null;
    const currentStepActivatedAt = active
      ? (active.activatedAt ?? active.createdAt)
      : null;
    const pendingBusinessDays =
      active && currentStepActivatedAt
        ? secondsToBusinessDays(
            getBusinessSecondsBetween(currentStepActivatedAt, now),
          )
        : null;
    const slaBucket =
      pendingBusinessDays !== null ? getSlaBucket(pendingBusinessDays) : null;
    const severity =
      pendingBusinessDays !== null
        ? classifyEntrySeverity(pendingBusinessDays)
        : null;

    const cycleBusinessDays =
      req.submittedAt && req.closedAt
        ? secondsToBusinessDays(
            getBusinessSecondsBetween(req.submittedAt, req.closedAt),
          )
        : null;

    const assigneeUsers = active ? active.snapshots.map((s) => s.user) : [];
    const requesterName = req.requester.name ?? req.requester.email;

    // Build approval trail & detail rows across all step instances
    const trailParts: string[] = [];
    const reqApprovals: SubmissionApprovalRow[] = [];

    for (const step of req.stepInstances) {
      const stepName = resolveStepNameFromGraph(
        req.workflowVersion.graphJson,
        step.stepKey,
      );
      const stepAssignees = step.snapshots
        .map((s) => s.user.name ?? s.user.email)
        .join(", ");
      const stepStart = step.activatedAt ?? step.createdAt;
      const stepEnd =
        step.completedAt ?? (step.status === "ACTIVE" ? now : null);
      const stepBusDays =
        stepStart && stepEnd
          ? secondsToBusinessDays(getBusinessSecondsBetween(stepStart, stepEnd))
          : null;

      if (step.auditEntries.length > 0) {
        for (const audit of step.auditEntries) {
          const decision = formatAuditDecisionLabel(audit.action);
          const actorName =
            audit.actor?.name ??
            audit.actor?.email ??
            audit.actorSystem ??
            "System";
          const comment = extractAuditComment(audit.payloadJson);
          const commentSuffix = comment ? ` — "${comment}"` : "";
          trailParts.push(
            `${stepName}: ${decision} by ${actorName}${commentSuffix}`,
          );
          reqApprovals.push({
            requestId: req.id,
            referenceNumber: req.referenceNumber,
            formName: req.form.name,
            requesterName,
            stepName,
            stepStatus: step.status,
            decision,
            actorOrAssignees: actorName,
            comment,
            decidedAt: audit.createdAt,
            businessDays: stepBusDays,
          });
        }
      } else if (step.status === "ACTIVE" || step.status === "PENDING") {
        const who = stepAssignees || "Unassigned";
        trailParts.push(`${stepName}: Pending (${who})`);
        reqApprovals.push({
          requestId: req.id,
          referenceNumber: req.referenceNumber,
          formName: req.form.name,
          requesterName,
          stepName,
          stepStatus: step.status,
          decision: "Pending",
          actorOrAssignees: who,
          comment: "",
          decidedAt: null,
          businessDays: stepBusDays,
        });
      }
    }

    approvalsByRequestId.set(req.id, reqApprovals);

    // Map Access Service snapshots so LOOKUP fields resolve to readable service names
    const accessServiceNameByFieldKey = new Map(
      req.accessServiceSnapshots.map((s) => [s.sourceFieldKey, s.serviceName]),
    );

    const dynamicFields: Record<string, string> = {};
    if (selectedFormId && Array.isArray(req.fieldValues)) {
      const valueMap = new Map(
        (
          req.fieldValues as Array<{ fieldKey: string; valueJson: unknown }>
        ).map((fv) => [fv.fieldKey, fv.valueJson]),
      );
      for (const col of dynamicColumns) {
        const snapshotServiceName = accessServiceNameByFieldKey.get(col.key);
        if (snapshotServiceName) {
          dynamicFields[col.key] = snapshotServiceName;
          continue;
        }
        const raw = valueMap.get(col.key);
        dynamicFields[col.key] = formatFieldValueForExport(
          raw,
          userPickerKeys.has(col.key) ? userNameById : undefined,
        );
      }
    }

    return {
      requestId: req.id,
      referenceNumber: req.referenceNumber,
      formId: req.form.id,
      formName: req.form.name,
      status: req.status,
      displayStatus: toDisplayStatus(req.status, req.outcome),
      outcome: req.outcome ?? "",
      outcomeCode: req.outcomeCode?.label ?? "",
      holdReason: req.holdReason?.label ?? "",
      requesterName,
      requesterEmail: req.requester.email,
      requesterDepartment:
        req.requester.person?.orgUnit?.name ??
        req.requester.person?.department ??
        "",
      submittedAt: req.submittedAt,
      closedAt: req.closedAt,
      createdAt: req.createdAt,
      cycleBusinessDays,
      currentStepName: active
        ? resolveStepNameFromGraph(
            req.workflowVersion.graphJson,
            active.stepKey,
          )
        : "",
      currentStepActivatedAt,
      assignees: assigneeUsers.map((u) => u.name ?? u.email).join(", "),
      assigneeEmails: assigneeUsers.map((u) => u.email).join(", "),
      pendingBusinessDays,
      slaBucket,
      severity,
      approvalTrail: trailParts.join(" | "),
      dynamicFields,
    };
  });

  if (filters.bucket && filters.bucket !== "all") {
    rows = rows.filter((r) => r.slaBucket === filters.bucket);
  }

  const includedIds = new Set(rows.map((r) => r.requestId));
  const approvals: SubmissionApprovalRow[] = [];
  for (const r of rows) {
    if (!includedIds.has(r.requestId)) continue;
    const items = approvalsByRequestId.get(r.requestId);
    if (items) approvals.push(...items);
  }

  return {
    rows,
    approvals,
    dynamicColumns,
    totalMatched:
      filters.bucket && filters.bucket !== "all" ? rows.length : totalMatched,
    selectedFormName: selectedForm?.name ?? null,
  };
}
