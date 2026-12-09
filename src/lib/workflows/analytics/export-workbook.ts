/**
 * ExcelJS & CSV workbook builders for Workflow Analytics & Submissions exports.
 *
 * Uses TechHub's standard ExcelJS dependency with styled headers,
 * frozen top rows, auto-sized columns, and RFC-4180 CSV fallback.
 */

import ExcelJS from "exceljs";

import type {
  SubmissionExportResult,
  WorkflowAnalyticsView,
} from "@/interface-adapters/queries/workflow-analytics.query";
import {
  SLA_BUCKET_LABELS,
  classifyEntrySeverity,
  formatBusinessDaysCompact,
  formatRiyadhDateTime,
  type ActiveStepItem,
} from "@/lib/workflows/analytics";

export interface TableExportSheet {
  name: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Serialize a single sheet into UTF-8 CSV (with BOM for Excel Arabic/Unicode compatibility). */
export function buildCsvString(sheet: TableExportSheet): string {
  const lines = [
    sheet.headers.map(csvCell).join(","),
    ...sheet.rows.map((row) => row.map(csvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\n")}`;
}

/** Build a styled multi-sheet ExcelJS XLSX buffer. */
export async function buildXlsxBuffer(
  sheets: TableExportSheet[],
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TechHub Workflow Analytics";
  workbook.created = new Date();

  for (const sheet of sheets) {
    // Excel sheet names max 31 chars and cannot contain []:*?/\
    const safeName =
      sheet.name
        .replace(/[[\]:*?/\\]/g, " ")
        .trim()
        .slice(0, 31) || "Sheet";
    const ws = workbook.addWorksheet(safeName, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const headerRow = ws.addRow(sheet.headers);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "left" };
    headerRow.height = 24;

    for (const r of sheet.rows) {
      ws.addRow(r);
    }

    // Auto-filter on header row
    if (sheet.headers.length > 0) {
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: sheet.headers.length },
      };
    }

    // Compute reasonable column widths
    sheet.headers.forEach((h, idx) => {
      let maxLen = h.length;
      for (const r of sheet.rows.slice(0, 200)) {
        const cellVal = r[idx];
        const len =
          cellVal !== undefined && cellVal !== null
            ? String(cellVal).length
            : 0;
        if (len > maxLen) maxLen = len;
      }
      ws.getColumn(idx + 1).width = Math.min(Math.max(maxLen + 3, 12), 48);
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/** Build table sheet for Workflow Submissions (with dynamic form field columns). */
export function buildSubmissionsSheet(
  result: SubmissionExportResult,
): TableExportSheet {
  const baseHeaders = [
    "Reference #",
    "Form",
    "Request Status",
    "Workflow Status",
    "Outcome",
    "Outcome Code",
    "Hold Reason",
    "Requester",
    "Requester Email",
    "Department",
    "Submitted At (Riyadh)",
    "Closed At (Riyadh)",
    "Cycle Time (Bus. Days)",
    "Current Step",
    "Assignees",
    "Assignee Emails",
    "Pending Since (Riyadh)",
    "Pending (Bus. Days)",
    "SLA Bucket",
    "Severity",
    "Approval Trail & Comments",
  ];

  const headers = [
    ...baseHeaders,
    ...result.dynamicColumns.map((c) => c.label),
  ];

  const rows = result.rows.map((r) => [
    r.referenceNumber,
    r.formName,
    r.displayStatus,
    r.status,
    r.outcome || "—",
    r.outcomeCode || "—",
    r.holdReason || "—",
    r.requesterName,
    r.requesterEmail,
    r.requesterDepartment || "—",
    formatRiyadhDateTime(r.submittedAt),
    formatRiyadhDateTime(r.closedAt),
    r.cycleBusinessDays !== null
      ? Math.round(r.cycleBusinessDays * 10) / 10
      : "—",
    r.currentStepName || "—",
    r.assignees || "—",
    r.assigneeEmails || "—",
    formatRiyadhDateTime(r.currentStepActivatedAt),
    r.pendingBusinessDays !== null
      ? Math.round(r.pendingBusinessDays * 10) / 10
      : "—",
    r.slaBucket ? SLA_BUCKET_LABELS[r.slaBucket] : "—",
    r.severity ?? "—",
    r.approvalTrail || "—",
    ...result.dynamicColumns.map((c) => r.dynamicFields[c.key] ?? ""),
  ]);

  return {
    name: result.selectedFormName
      ? `${result.selectedFormName} Submissions`
      : "Submissions",
    headers,
    rows,
  };
}

/** Build detailed per-step Approvals & Comments sheet for XLSX workbooks. */
export function buildApprovalsDetailSheet(
  result: SubmissionExportResult,
): TableExportSheet {
  const headers = [
    "Reference #",
    "Form",
    "Requester",
    "Step",
    "Step Status",
    "Decision",
    "Approver / Assignees",
    "Comment",
    "Decided At (Riyadh)",
    "Duration (Bus. Days)",
  ];

  const rows = result.approvals.map((a) => [
    a.referenceNumber,
    a.formName,
    a.requesterName,
    a.stepName,
    a.stepStatus,
    a.decision,
    a.actorOrAssignees || "—",
    a.comment || "—",
    formatRiyadhDateTime(a.decidedAt),
    a.businessDays !== null ? Math.round(a.businessDays * 10) / 10 : "—",
  ]);

  return {
    name: "Approvals & Comments",
    headers,
    rows,
  };
}

/** Build multi-sheet XLSX set for Submissions: main sheet + Approvals & Comments detail sheet. */
export function buildSubmissionsExportSheets(
  result: SubmissionExportResult,
): TableExportSheet[] {
  return [buildSubmissionsSheet(result), buildApprovalsDetailSheet(result)];
}

/** Build table sheet for Pending Queue items (global, step-filtered, approver, or department). */
export function buildPendingQueueSheet(
  items: ActiveStepItem[],
  sheetName = "Pending Queue",
): TableExportSheet {
  const headers = [
    "Reference #",
    "Form",
    "Current Step",
    "Status",
    "Requester",
    "Assignees",
    "Assignee Emails",
    "Departments",
    "Pending Since (Riyadh)",
    "Pending (Bus. Days)",
    "Pending Label",
    "SLA Bucket",
    "Severity",
    "SLA Breached",
  ];

  const sorted = [...items].sort((a, b) => b.businessDays - a.businessDays);

  const rows = sorted.map((item) => {
    const departments = Array.from(
      new Set(
        item.assignees
          .map((a) => a.orgUnitName)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    return [
      item.referenceNumber,
      item.formName,
      item.stepName,
      item.requestStatus,
      item.requesterName,
      item.assignees.map((a) => a.name).join(", ") || "Unassigned",
      item.assignees.map((a) => a.email).join(", ") || "—",
      departments.join(", ") || "—",
      formatRiyadhDateTime(item.activatedAt),
      Math.round(item.businessDays * 10) / 10,
      formatBusinessDaysCompact(item.businessDays),
      SLA_BUCKET_LABELS[item.slaBucket],
      classifyEntrySeverity(item.businessDays),
      item.hasBreach ? "Yes" : "No",
    ];
  });

  return { name: sheetName, headers, rows };
}

/** Build a multi-sheet Executive Governance Workbook (Overview, Bottlenecks, Pending, Approvers, Departments). */
export function buildExecutiveSheets(
  view: WorkflowAnalyticsView,
): TableExportSheet[] {
  const overviewSheet: TableExportSheet = {
    name: "Overview",
    headers: ["Metric", "Value"],
    rows: [
      ["Generated At (UTC)", view.generatedAtIso],
      [
        "Date Range",
        view.range === "all" ? "All time" : `Last ${view.range} days`,
      ],
      ["Total Requests", view.summary.totalRequests],
      ["Open Requests", view.summary.openRequests],
      ["On Hold Requests", view.summary.onHoldRequests],
      ["Closed Requests", view.summary.closedRequests],
      ["Cancelled Requests", view.summary.cancelledRequests],
      ["Active Pending Steps", view.summary.totalPendingSteps],
      ["Critical Pending (7+ Bus. Days)", view.summary.criticalPendingSteps],
      ["Critical Share (%)", `${view.summary.criticalSharePercent}%`],
      [
        "Avg Pending Age (Bus. Days)",
        view.summary.avgPendingBusinessDays !== null
          ? Math.round(view.summary.avgPendingBusinessDays * 10) / 10
          : "—",
      ],
      [
        "Longest Pending (Bus. Days)",
        view.summary.longestPendingBusinessDays !== null
          ? Math.round(view.summary.longestPendingBusinessDays * 10) / 10
          : "—",
      ],
      [
        "Avg Cycle Time (Hours)",
        Math.round(view.summary.avgCycleHours * 10) / 10,
      ],
      ["Success Rate (%)", `${view.summary.successRatePercent}%`],
      ["SLA Breaches (in range)", view.summary.slaBreachesInRange],
    ],
  };

  const bottlenecksSheet: TableExportSheet = {
    name: "Bottlenecks",
    headers: [
      "Rank",
      "Step",
      "Pending Count",
      "Critical (7+d)",
      "Avg Pending (Bus. Days)",
      "Max Pending (Bus. Days)",
      "Completed Count",
      "Completed Avg (Bus. Days)",
      "Completed P50 (Bus. Days)",
      "Completed P90 (Bus. Days)",
      "SLA Breaches",
      "Severity",
    ],
    rows: view.stepBottlenecks.map((step, idx) => [
      idx + 1,
      step.stepName,
      step.pendingCount,
      step.criticalCount,
      Math.round(step.avgBusinessDays * 10) / 10,
      Math.round(step.maxBusinessDays * 10) / 10,
      step.completedCount,
      step.completedAvgDays !== null
        ? Math.round(step.completedAvgDays * 10) / 10
        : "—",
      step.completedP50Days !== null
        ? Math.round(step.completedP50Days * 10) / 10
        : "—",
      step.completedP90Days !== null
        ? Math.round(step.completedP90Days * 10) / 10
        : "—",
      step.breachCount,
      step.severity,
    ]),
  };

  const pendingSheet = buildPendingQueueSheet(
    view.activeSteps,
    "Pending Queue",
  );

  const approversSheet: TableExportSheet = {
    name: "By Approver",
    headers: [
      "Approver",
      "Email",
      "Title",
      "Department",
      "Pending Count",
      "Overdue (7+d)",
      "Avg Pending (Bus. Days)",
      "Max Pending (Bus. Days)",
      "1-3 Days",
      "4-7 Days",
      "7+ Days",
    ],
    rows: view.approvers.map((a) => [
      a.name,
      a.email,
      a.title ?? "—",
      a.orgUnitName ?? "—",
      a.pendingCount,
      a.overdueCount,
      Math.round(a.avgBusinessDays * 10) / 10,
      Math.round(a.maxBusinessDays * 10) / 10,
      a.buckets["1-3"],
      a.buckets["4-7"],
      a.buckets["7+"],
    ]),
  };

  const departmentsSheet: TableExportSheet = {
    name: "By Department",
    headers: [
      "Department",
      "Manager",
      "Manager Email",
      "Active Assignees",
      "Pending Count",
      "Critical (7+d)",
      "Avg Pending (Bus. Days)",
      "Max Pending (Bus. Days)",
    ],
    rows: view.departments.map((d) => [
      d.name,
      d.managerName ?? "—",
      d.managerEmail ?? "—",
      d.assigneeCount,
      d.pendingCount,
      d.criticalCount,
      Math.round(d.avgBusinessDays * 10) / 10,
      Math.round(d.maxBusinessDays * 10) / 10,
    ]),
  };

  return [
    overviewSheet,
    bottlenecksSheet,
    pendingSheet,
    approversSheet,
    departmentsSheet,
  ];
}

export function sanitizeFilenamePart(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
