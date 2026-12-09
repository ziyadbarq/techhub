/**
 * Execute Scheduled Report Use Case
 *
 * Called by BullMQ handler. Generates report data,
 * creates PDF/CSV/XLSX, sends via email, updates schedule.
 */

import { inject, injectable } from "inversify";
import { ValidationError } from "@/core/domain/errors/validation.error";
import { DI_TOKENS } from "@/di/types";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { IFeatureFlagRepository } from "@/core/repositories/feature-flag.repository.interface";
import type { ICSVService } from "@/core/services/csv.service.interface";
import type { IEmailService } from "@/core/services/email.service.interface";
import type { IReportPdfService } from "@/core/services/report-pdf.service.interface";
import type { IReportScheduleRepository } from "@/core/repositories/report-schedule.repository.interface";
import { LogExecution } from "@/lib/decorators";
import { ReportScheduleEntity } from "@/core/domain/entities/report-schedule.entity";
import { getReportDefinition } from "@/core/domain/reports/report-definitions";
import type { ReportFilterValues } from "@/core/domain/reports/report-types";
import type { GenerateReportDataUseCase } from "./generate-report-data.use-case";
import ExcelJS from "exceljs";
import { NotFoundError } from "@/core/domain/errors/not-found.error";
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
export class ExecuteScheduledReportUseCase {
  constructor(
    @inject(DI_TOKENS.ILoggerService)
    private readonly logger: ILoggerService,
    @inject(DI_TOKENS.IFeatureFlagRepository)
    private readonly featureFlagRepository: IFeatureFlagRepository,
    @inject(DI_TOKENS.ICSVService)
    private readonly csvService: ICSVService,
    @inject(DI_TOKENS.IEmailService)
    private readonly emailService: IEmailService,
    @inject(DI_TOKENS.IReportPdfService)
    private readonly pdfService: IReportPdfService,
    @inject(DI_TOKENS.IReportScheduleRepository)
    private readonly repository: IReportScheduleRepository,
    @inject(DI_TOKENS.GenerateReportDataUseCase)
    private readonly generateReportData: GenerateReportDataUseCase,
  ) {}

  @LogExecution("reports.schedule.execute")
  async execute(
    scheduleId: string,
    claimedNextSendAt?: Date | null,
  ): Promise<void> {
    const scheduleData = await this.repository.findById(scheduleId);
    if (!scheduleData) {
      throw new NotFoundError(`Schedule not found: ${scheduleId}`);
    }

    if (!scheduleData.isActive) {
      throw new ValidationError("Schedule is inactive");
    }

    const definition = getReportDefinition(scheduleData.reportId);
    if (!definition) {
      throw new NotFoundError(
        `Report definition not found: ${scheduleData.reportId}`,
      );
    }

    // Check if required feature flags are still enabled
    for (const flag of definition.requiredFeatureFlags) {
      const enabled = await this.featureFlagRepository.isFeatureEnabled(flag);
      if (!enabled) {
        this.logger.info("Required feature flag disabled, skipping", {
          scheduleId,
          flag,
        });
        // Still update nextSendAt so we don't retry every 15 minutes
        const entity = ReportScheduleEntity.fromPersistence(scheduleData);
        const marked = entity.markSent();
        await this.repository.update(scheduleId, {
          nextSendAt: marked.nextSendAt,
        });
        return;
      }
    }

    const filters = (scheduleData.filters ?? {}) as ReportFilterValues;
    let attachmentBuffer: Buffer;
    let attachmentFilename: string;
    let contentType: string;
    const dateStr = new Date().toISOString().slice(0, 10);
    let reportTitle = definition.name;
    let recordCount: number;
    let generatedAt: Date;
    let summaryStats: Array<{ label: string; value: string | number }>;
    let appliedFilters: Record<string, string>;
    let effectiveFormat: string = scheduleData.format;

    if (scheduleData.reportId === "workflow-form-submissions") {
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

      if (exportData.selectedFormName) {
        reportTitle = `${exportData.selectedFormName} — Submissions Report`;
      }

      const pendingCount = filteredData.rows.filter(
        (r) => r.displayStatus === "Pending",
      ).length;
      const completedCount = filteredData.rows.filter(
        (r) => r.displayStatus === "Completed",
      ).length;
      const rejectedCount = filteredData.rows.filter(
        (r) => r.displayStatus === "Rejected",
      ).length;

      recordCount = filteredData.rows.length;
      generatedAt = new Date();
      summaryStats = [
        { label: "Total Tickets", value: recordCount },
        { label: "Pending", value: pendingCount },
        { label: "Completed", value: completedCount },
        { label: "Rejected", value: rejectedCount },
      ];
      appliedFilters = {
        ...(exportData.selectedFormName
          ? { Form: exportData.selectedFormName }
          : {}),
        Range: range === "all" ? "All Time" : `Last ${range} days`,
        ...(status ? { Status: status } : {}),
      };

      const slug = exportData.selectedFormName
        ? `workflow-submissions-${sanitizeFilenamePart(exportData.selectedFormName)}-${dateStr}`
        : `workflow-submissions-${dateStr}`;

      if (scheduleData.format === "CSV") {
        const csv = buildCsvString(buildSubmissionsSheet(filteredData));
        attachmentBuffer = Buffer.from(csv, "utf-8");
        attachmentFilename = `${slug}.csv`;
        contentType = "text/csv; charset=utf-8";
      } else {
        // XLSX (and PDF fallback for wide dynamic-column workflow forms)
        const sheets = buildSubmissionsExportSheets(filteredData);
        const bytes = await buildXlsxBuffer(sheets);
        attachmentBuffer = Buffer.from(bytes);
        attachmentFilename = `${slug}.xlsx`;
        contentType =
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        effectiveFormat = "XLSX";
      }
    } else {
      const result = await this.generateReportData.execute(
        scheduleData.reportId,
        filters,
      );
      recordCount = result.rows.length;
      generatedAt = result.generatedAt;
      summaryStats = result.summaryStats;
      appliedFilters = result.appliedFilters;

      switch (scheduleData.format) {
        case "PDF":
          attachmentBuffer = await this.pdfService.generateReportPdf({
            title: definition.name,
            description: definition.description,
            filters: result.appliedFilters,
            columns: definition.columns,
            rows: result.rows,
            summaryStats: result.summaryStats,
            generatedAt: result.generatedAt,
            generatedBy: "Scheduled Report",
          });
          attachmentFilename = `${scheduleData.reportId}-${dateStr}.pdf`;
          contentType = "application/pdf";
          break;

        case "CSV": {
          const fields = definition.columns.map((column) => column.key);
          const headers = Object.fromEntries(
            definition.columns.map((column) => [column.key, column.label]),
          );
          const csv = this.csvService.exportToCSV(
            result.rows as Record<string, unknown>[],
            { fields, headers },
          );
          attachmentBuffer = Buffer.from(csv, "utf-8");
          attachmentFilename = `${scheduleData.reportId}-${dateStr}.csv`;
          contentType = "text/csv";
          break;
        }

        case "XLSX": {
          const workbook = new ExcelJS.Workbook();
          const worksheet = workbook.addWorksheet("Report");
          worksheet.columns = definition.columns.map((col) => ({
            header: col.label,
            key: col.key,
          }));
          for (const row of result.rows) {
            const mapped: Record<string, unknown> = {};
            for (const col of definition.columns) {
              mapped[col.key] = row[col.key] ?? "";
            }
            worksheet.addRow(mapped);
          }
          const xlsxBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
          attachmentBuffer = xlsxBuffer;
          attachmentFilename = `${scheduleData.reportId}-${dateStr}.xlsx`;
          contentType =
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
          break;
        }
      }
    }

    // Send email to all recipients
    const tz = scheduleData.timezone || "Asia/Riyadh";
    const subject = `[barq TechHub] ${reportTitle} — ${dateStr}`;
    const generatedTime = formatInTimezone(generatedAt, tz);

    const frequencyLabel =
      scheduleData.frequency === "DAILY"
        ? "Daily"
        : scheduleData.frequency === "WEEKLY"
          ? "Weekly"
          : "Monthly";

    const summaryRows = summaryStats
      .map(
        (s) =>
          `<tr><td style="padding:6px 16px 6px 0;color:#6b7280;">${s.label}</td><td style="padding:6px 0;font-weight:600;">${s.value}</td></tr>`,
      )
      .join("");

    const filterEntries = Object.entries(appliedFilters).filter(
      ([, v]) => v && v !== "",
    );
    const filtersHtml =
      filterEntries.length > 0
        ? `<p style="margin:0 0 16px;color:#6b7280;font-size:13px;">Filters: ${filterEntries.map(([k, v]) => `${k}=${v}`).join(", ")}</p>`
        : "";

    const body = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:32px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">

        <!-- Header -->
        <tr>
          <td style="background:#1e2024;padding:24px 32px;">
            <span style="color:#ffda00;font-size:22px;font-weight:700;letter-spacing:0.5px;">barq</span>
            <span style="color:#ffffff;font-size:14px;margin-left:12px;">TechHub Reports</span>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:32px;">
            <h1 style="margin:0 0 4px;font-size:20px;color:#1e2024;">${reportTitle}</h1>
            <p style="margin:0 0 24px;color:#6b7280;font-size:14px;">${definition.description}</p>

            ${filtersHtml}

            <!-- Summary Stats -->
            ${
              summaryRows
                ? `<table style="margin:0 0 24px;font-size:14px;border-collapse:collapse;">${summaryRows}</table>`
                : ""
            }

            <!-- Report Info -->
            <table style="width:100%;border-collapse:collapse;font-size:13px;color:#6b7280;margin:0 0 24px;">
              <tr>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;">Records</td>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;text-align:right;font-weight:600;color:#1e2024;">${recordCount.toLocaleString()}</td>
              </tr>
              <tr>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;">Format</td>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;text-align:right;">${effectiveFormat}</td>
              </tr>
              <tr>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;">Schedule</td>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;text-align:right;">${frequencyLabel}</td>
              </tr>
              <tr>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;">Generated</td>
                <td style="padding:8px 0;border-top:1px solid #e5e7eb;text-align:right;">${generatedTime}</td>
              </tr>
            </table>

            <p style="margin:0;padding:12px 16px;background:#dff5f7;border-radius:6px;font-size:13px;color:#1e2024;">
              The full report is attached as a <strong>${effectiveFormat}</strong> file. Open the attachment for complete data.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
            <p style="margin:0;font-size:11px;color:#9ca3af;">
              This is an automated report from barq TechHub. To manage your report schedules, visit the Reports section in TechHub.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();

    let successCount = 0;
    for (const recipient of scheduleData.recipients) {
      try {
        await this.emailService.sendEmail({
          to: recipient,
          subject,
          body,
          attachments: [
            {
              filename: attachmentFilename,
              content: attachmentBuffer,
              contentType,
            },
          ],
        });
        successCount++;
      } catch (error) {
        this.logger.error(
          "Failed to send scheduled report email",
          error instanceof Error ? error : undefined,
          {
            scheduleId,
            recipient,
          },
        );
      }
    }

    // Always recompute nextSendAt (checker clears it to claim the job).
    const entity = ReportScheduleEntity.fromPersistence(scheduleData);
    const marked = entity.markSent();

    if (successCount > 0) {
      // At least one delivery succeeded — advance lastSentAt + nextSendAt
      await this.repository.update(scheduleId, {
        lastSentAt: marked.lastSentAt,
        nextSendAt: marked.nextSendAt,
      });
    } else {
      // Restore the claimed due time so the checker will retry this missed slot
      // on its next pass instead of skipping ahead to the next cadence window.
      const retryNextSendAt = claimedNextSendAt ?? scheduleData.nextSendAt;
      await this.repository.update(scheduleId, {
        nextSendAt: retryNextSendAt,
      });
      this.logger.warn(
        "All email deliveries failed, restored schedule for retry",
        {
          scheduleId,
          recipientCount: scheduleData.recipients.length,
          retryNextSendAt: retryNextSendAt?.toISOString() ?? null,
        },
      );
    }

    this.logger.info("Scheduled report executed", {
      scheduleId,
      reportId: scheduleData.reportId,
      recipients: scheduleData.recipients.length,
      format: effectiveFormat,
      rows: recordCount,
    });
  }
}

/**
 * Format a date in the given IANA timezone (e.g. "Asia/Riyadh").
 * Returns something like "2026-03-31 17:00 (Arabia Standard Time)"
 */
function formatInTimezone(date: Date, tz: string): string {
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);

    const tzName =
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        timeZoneName: "short",
      })
        .formatToParts(date)
        .find((p) => p.type === "timeZoneName")?.value ?? tz;

    return `${formatted} (${tzName})`;
  } catch {
    // Invalid timezone — fall back to ISO
    return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }
}
