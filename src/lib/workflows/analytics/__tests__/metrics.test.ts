import { describe, expect, it } from "vitest";
import {
  buildExecutiveSignals,
  computeApproverMetrics,
  computeBucketDistribution,
  computeDepartmentMetrics,
  computeFormSlaExposure,
  computeStepBottlenecks,
  formatFieldValueForExport,
  percentile,
  type ActiveStepItem,
} from "../metrics";

function makeItem(overrides: Partial<ActiveStepItem> = {}): ActiveStepItem {
  return {
    stepInstanceId: overrides.stepInstanceId ?? "si-1",
    requestId: overrides.requestId ?? "req-1",
    referenceNumber: overrides.referenceNumber ?? "REQ-2026-0001",
    formId: overrides.formId ?? "form-1",
    formName: overrides.formName ?? "Change Request",
    requestStatus: overrides.requestStatus ?? "IN_REVIEW",
    stepKey: overrides.stepKey ?? "sec_review",
    stepName: overrides.stepName ?? "Cybersecurity Review",
    activatedAt: overrides.activatedAt ?? new Date("2026-12-01T09:00:00Z"),
    businessDays: overrides.businessDays ?? 5,
    slaBucket: overrides.slaBucket ?? "4-7",
    hasBreach: overrides.hasBreach ?? false,
    requesterName: overrides.requesterName ?? "Ali",
    requesterEmail: overrides.requesterEmail ?? "ali@barq.com",
    assignees: overrides.assignees ?? [
      {
        userId: "u-1",
        name: "Sara",
        email: "sara@barq.com",
        title: "Security Lead",
        orgUnitId: "org-sec",
        orgUnitName: "Cybersecurity",
        orgUnitManagerName: "Khalid",
        orgUnitManagerEmail: "khalid@barq.com",
      },
    ],
  };
}

describe("workflow analytics metrics", () => {
  it("computes percentiles accurately", () => {
    expect(percentile([], 0.5)).toBeNull();
    expect(percentile([1, 2, 3, 4, 10], 0.5)).toBe(3);
    expect(percentile([1, 2, 3, 4, 10], 0.9)).toBe(10);
  });

  it("ranks step bottlenecks by weighted severity score", () => {
    const items = [
      makeItem({
        stepInstanceId: "si-1",
        stepKey: "sec",
        stepName: "Cybersecurity Review",
        businessDays: 9,
        slaBucket: "7+",
      }),
      makeItem({
        stepInstanceId: "si-2",
        stepKey: "sec",
        stepName: "Cybersecurity Review",
        businessDays: 7,
        slaBucket: "7+",
      }),
      makeItem({
        stepInstanceId: "si-3",
        stepKey: "mgr",
        stepName: "Manager Approval",
        businessDays: 1,
        slaBucket: "1-3",
      }),
    ];

    const completed = [
      { stepKey: "sec", stepName: "Cybersecurity Review", businessDays: 2 },
      { stepKey: "sec", stepName: "Cybersecurity Review", businessDays: 6 },
    ];

    const result = computeStepBottlenecks(
      items,
      completed,
      new Map([["sec", 2]]),
    );

    expect(result).toHaveLength(2);
    expect(result[0]!.stepName).toBe("Cybersecurity Review");
    expect(result[0]!.pendingCount).toBe(2);
    expect(result[0]!.criticalCount).toBe(2);
    expect(result[0]!.severity).toBe("Critical");
    expect(result[0]!.completedAvgDays).toBe(4);
    expect(result[0]!.breachCount).toBe(2);
    expect(result[1]!.stepName).toBe("Manager Approval");
    expect(result[1]!.severity).toBe("Normal");
  });

  it("computes SLA bucket distribution, approver metrics, department metrics, and form SLA exposure", () => {
    const items = [
      makeItem({
        stepInstanceId: "si-1",
        businessDays: 8,
        slaBucket: "7+",
      }),
      makeItem({
        stepInstanceId: "si-2",
        businessDays: 2,
        slaBucket: "1-3",
        formId: "form-2",
        formName: "Access Request",
        stepName: "IT Provisioning",
      }),
    ];

    const buckets = computeBucketDistribution(items);
    expect(buckets.find((b) => b.bucket === "7+")?.count).toBe(1);
    expect(buckets.find((b) => b.bucket === "1-3")?.count).toBe(1);
    expect(buckets.find((b) => b.bucket === "7+")?.percent).toBe(50);

    const approvers = computeApproverMetrics(items);
    expect(approvers).toHaveLength(1);
    expect(approvers[0]!.pendingCount).toBe(2);
    expect(approvers[0]!.overdueCount).toBe(1);
    expect(approvers[0]!.avgBusinessDays).toBe(5);

    const depts = computeDepartmentMetrics(items);
    expect(depts).toHaveLength(1);
    expect(depts[0]!.name).toBe("Cybersecurity");
    expect(depts[0]!.pendingCount).toBe(2);
    expect(depts[0]!.criticalCount).toBe(1);
    expect(depts[0]!.managerName).toBe("Khalid");

    const forms = computeFormSlaExposure(items);
    expect(forms).toHaveLength(2);
    expect(forms[0]!.topBottleneckStep).not.toBeNull();
  });

  it("builds executive signals and formats dynamic field values for export", () => {
    const signals = buildExecutiveSignals({
      totalPending: 10,
      criticalCount: 3,
      avgPendingDays: 4.5,
      longestPendingDays: 12,
      topBottleneck: {
        stepKey: "sec",
        stepName: "Cybersecurity Review",
        pendingCount: 4,
        criticalCount: 2,
        avgBusinessDays: 6,
        maxBusinessDays: 12,
        completedCount: 0,
        completedAvgDays: null,
        completedP50Days: null,
        completedP90Days: null,
        breachCount: 1,
        severityScore: 0.9,
        severity: "Critical",
      },
    });
    expect(signals).toHaveLength(3);
    expect(signals[0]).toContain("Cybersecurity Review");
    expect(signals[1]).toContain("30%");

    const users = new Map([["u-1", "Sara Al-Harbi"]]);
    expect(formatFieldValueForExport(true)).toBe("Yes");
    expect(formatFieldValueForExport(false)).toBe("No");
    expect(formatFieldValueForExport("u-1", users)).toBe("Sara Al-Harbi");
    expect(formatFieldValueForExport(["u-1", "extra"], users)).toBe(
      "Sara Al-Harbi, extra",
    );
    expect(formatFieldValueForExport({ label: "Production" })).toBe(
      "Production",
    );
    expect(formatFieldValueForExport(null)).toBe("");
  });
});
