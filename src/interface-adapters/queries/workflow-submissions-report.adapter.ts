import { injectable } from "inversify";
import type {
  IWorkflowSubmissionsReportService,
  WorkflowSubmissionsReportResult,
} from "@/core/services/workflow-submissions-report.service.interface";
import {
  getWorkflowSubmissionsForExport,
  type AnalyticsRange,
} from "@/interface-adapters/queries/workflow-analytics.query";
import {
  buildCsvString,
  buildSubmissionsExportSheets,
  buildSubmissionsSheet,
  buildXlsxBuffer,
  sanitizeFilenamePart,
} from "@/lib/workflows/analytics/export-workbook";
import type { SlaBucket } from "@/lib/workflows/analytics";

@injectable()
export class WorkflowSubmissionsReportAdapter implements IWorkflowSubmissionsReportService {
  async generateReport(params: {
    filters: Record<string, unknown>;
    format: string;
    dateStr: string;
  }): Promise<WorkflowSubmissionsReportResult> {
    const { filters, format, dateStr } = params;

    const rawRange = String(filters.range ?? "30");
    const range: AnalyticsRange =
      rawRange === "60" || rawRange === "90" || rawRange === "all"
        ? rawRange
        : "30";
    const formId =
      typeof filters.formId === "string" && filters.formId.trim()
        ? filters.formId.trim()
        : undefined;
    const status =
      typeof filters.status === "string" && filters.status.trim()
        ? filters.status.trim()
        : undefined;
    const bucket =
      filters.bucket === "1-3" ||
      filters.bucket === "4-7" ||
      filters.bucket === "7+"
        ? (filters.bucket as SlaBucket)
        : undefined;

    const exportData = await getWorkflowSubmissionsForExport({
      range,
      formId,
      status,
      bucket,
    });

    const fieldsParam =
      typeof filters.fields === "string" ? filters.fields.trim() : "";
    const filteredData = fieldsParam
      ? (() => {
          const allowed = new Set(
            fieldsParam
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
          );
          return {
            ...exportData,
            dynamicColumns: exportData.dynamicColumns.filter((c) =>
              allowed.has(c.key),
            ),
          };
        })()
      : exportData;

    const pendingCount = filteredData.rows.filter(
      (r) => r.displayStatus === "Pending",
    ).length;
    const completedCount = filteredData.rows.filter(
      (r) => r.displayStatus === "Completed",
    ).length;
    const rejectedCount = filteredData.rows.filter(
      (r) => r.displayStatus === "Rejected",
    ).length;

    const recordCount = filteredData.rows.length;
    const generatedAt = new Date();
    const summaryStats = [
      { label: "Total Tickets", value: recordCount },
      { label: "Pending", value: pendingCount },
      { label: "Completed", value: completedCount },
      { label: "Rejected", value: rejectedCount },
    ];
    const appliedFilters: Record<string, string> = {
      ...(exportData.selectedFormName
        ? { Form: exportData.selectedFormName }
        : {}),
      Range: range === "all" ? "All Time" : `Last ${range} days`,
      ...(status ? { Status: status } : {}),
    };

    const slug = exportData.selectedFormName
      ? `workflow-submissions-${sanitizeFilenamePart(exportData.selectedFormName)}-${dateStr}`
      : `workflow-submissions-${dateStr}`;

    let attachmentBuffer: Buffer;
    let attachmentFilename: string;
    let contentType: string;
    let effectiveFormat = format;

    if (format === "CSV") {
      const csv = buildCsvString(buildSubmissionsSheet(filteredData));
      attachmentBuffer = Buffer.from(csv, "utf-8");
      attachmentFilename = `${slug}.csv`;
      contentType = "text/csv; charset=utf-8";
    } else {
      const sheets = buildSubmissionsExportSheets(filteredData);
      const bytes = await buildXlsxBuffer(sheets);
      attachmentBuffer = Buffer.from(bytes);
      attachmentFilename = `${slug}.xlsx`;
      contentType =
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      effectiveFormat = "XLSX";
    }

    return {
      reportTitle: exportData.selectedFormName
        ? `${exportData.selectedFormName} — Submissions Report`
        : undefined,
      recordCount,
      generatedAt,
      summaryStats,
      appliedFilters,
      attachmentBuffer,
      attachmentFilename,
      contentType,
      effectiveFormat,
    };
  }
}
