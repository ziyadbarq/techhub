import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  buildCsvString,
  buildSubmissionsExportSheets,
  buildXlsxBuffer,
  sanitizeFilenamePart,
} from "../export-workbook";

describe("workflow analytics export workbook", () => {
  it("escapes CSV values and includes UTF-8 BOM", () => {
    const csv = buildCsvString({
      name: "Test",
      headers: ["Ref", "Note"],
      rows: [["REQ-001", 'Has "quotes", and\nnewline']],
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Has ""quotes"", and\nnewline"');
  });

  it("generates a readable 2-sheet ExcelJS XLSX buffer with dynamic columns and approvals", async () => {
    const sheets = buildSubmissionsExportSheets({
      totalMatched: 1,
      selectedFormName: "Change Request",
      dynamicColumns: [
        { key: "service", label: "Service" },
        { key: "downtime", label: "Requires Downtime" },
      ],
      rows: [
        {
          requestId: "req-1",
          referenceNumber: "CR-2026-0001",
          formId: "form-1",
          formName: "Change Request",
          status: "IN_REVIEW",
          displayStatus: "Pending",
          outcome: "",
          outcomeCode: "",
          holdReason: "",
          requesterName: "Ali",
          requesterEmail: "ali@barq.com",
          requesterDepartment: "Engineering",
          submittedAt: new Date("2026-12-06T09:00:00Z"),
          closedAt: null,
          createdAt: new Date("2026-12-06T09:00:00Z"),
          cycleBusinessDays: null,
          currentStepName: "Cybersecurity Review",
          currentStepActivatedAt: new Date("2026-12-07T09:00:00Z"),
          assignees: "Sara",
          assigneeEmails: "sara@barq.com",
          pendingBusinessDays: 2.5,
          slaBucket: "1-3",
          severity: "Normal",
          approvalTrail:
            'Line Manager: Approved by Omar — "Looks good" | Cybersecurity Review: Pending (Sara)',
          dynamicFields: { service: "Payments API", downtime: "No" },
        },
      ],
      approvals: [
        {
          requestId: "req-1",
          referenceNumber: "CR-2026-0001",
          formName: "Change Request",
          requesterName: "Ali",
          stepName: "Line Manager",
          stepStatus: "COMPLETED",
          decision: "Approved",
          actorOrAssignees: "Omar",
          comment: "Looks good",
          decidedAt: new Date("2026-12-06T12:00:00Z"),
          businessDays: 0.3,
        },
      ],
    });

    expect(sheets).toHaveLength(2);
    const buffer = await buildXlsxBuffer(sheets);
    expect(buffer.byteLength).toBeGreaterThan(0);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0]!;
    expect(ws.name).toBe("Change Request Submissions");
    expect(ws.rowCount).toBe(2);
    const headerValues = ws.getRow(1).values as Array<string | undefined>;
    expect(headerValues).toContain("Request Status");
    expect(headerValues).toContain("Approval Trail & Comments");
    expect(headerValues).toContain("Service");
    expect(headerValues).toContain("Requires Downtime");
    const rowValues = ws.getRow(2).values as Array<string | number | undefined>;
    expect(rowValues).toContain("CR-2026-0001");
    expect(rowValues).toContain("Pending");
    expect(rowValues).toContain("Payments API");

    const approvalsWs = wb.worksheets[1]!;
    expect(approvalsWs.name).toBe("Approvals & Comments");
    expect(approvalsWs.rowCount).toBe(2);
    const approvalRow = approvalsWs.getRow(2).values as Array<
      string | number | undefined
    >;
    expect(approvalRow).toContain("Omar");
    expect(approvalRow).toContain("Looks good");
  });

  it("sanitizes filename slugs", () => {
    expect(sanitizeFilenamePart("Cybersecurity / Risk Review!")).toBe(
      "cybersecurity-risk-review",
    );
  });
});
