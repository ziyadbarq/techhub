import { injectable } from "inversify";

import type {
  IWorkflowEmailPreviewService,
  WorkflowEmailSample,
} from "@/core/services/workflow-email-preview.service.interface";
import { workflowEmailSamples } from "./workflow-emails";

@injectable()
export class WorkflowEmailPreviewService implements IWorkflowEmailPreviewService {
  samples(): WorkflowEmailSample[] {
    return workflowEmailSamples();
  }
}
