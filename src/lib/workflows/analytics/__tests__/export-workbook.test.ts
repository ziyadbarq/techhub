import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  buildCsvString,
  buildSubmissionsSheet,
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

  it("generates a readable ExcelJS XLSX buffer with dynamic columns", async () => {
    const sheet = buildSubmissionsSheet({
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
          dynamicFields: { service: "Payments API", downtime: "No" },
        },
      ],
    });

    const buffer = await buildXlsxBuffer([sheet]);
    expect(buffer.byteLength).toBeGreaterThan(0);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0]!;
    expect(ws.name).toBe("Change Request Submissions");
    expect(ws.rowCount).toBe(2);
    const headerValues = ws.getRow(1).values as Array<string | undefined>;
    expect(headerValues).toContain("Service");
    expect(headerValues).toContain("Requires Downtime");
    const rowValues = ws.getRow(2).values as Array<string | number | undefined>;
    expect(rowValues).toContain("CR-2026-0001");
    expect(rowValues).toContain("Payments API");
  });

  it("sanitizes filename slugs", () => {
    expect(sanitizeFilenamePart("Cybersecurity / Risk Review!")).toBe(
      "cybersecurity-risk-review",
    );
  });
});
