/**
 * Contract for rendering the built-in workflow emails with sample data, for
 * the Workflow Admin → Email templates preview.
 */

import type {
  WorkflowEmailInfo,
  WorkflowEmailKey,
} from "@/core/domain/workflow/workflow-email-catalog";

export interface WorkflowEmailSample {
  key: WorkflowEmailKey;
  info: WorkflowEmailInfo;
  subject: string;
  html: string;
}

export interface IWorkflowEmailPreviewService {
  samples(): WorkflowEmailSample[];
}
