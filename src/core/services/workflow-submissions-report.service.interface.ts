/**
 * Contract for generating scheduled workflow form submission reports.
 */

export interface WorkflowSubmissionsReportResult {
  reportTitle?: string;
  recordCount: number;
  generatedAt: Date;
  summaryStats: Array<{ label: string; value: number }>;
  appliedFilters: Record<string, string>;
  attachmentBuffer: Buffer;
  attachmentFilename: string;
  contentType: string;
  effectiveFormat: string;
}

export interface IWorkflowSubmissionsReportService {
  generateReport(params: {
    filters: Record<string, unknown>;
    format: string;
    dateStr: string;
  }): Promise<WorkflowSubmissionsReportResult>;
}
