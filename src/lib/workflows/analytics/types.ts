import type {
  ActiveStepItem,
  ApproverMetric,
  BucketDistributionItem,
  DepartmentMetric,
  FormSlaExposure,
  SeverityLevel,
  SlaBucket,
  StepBottleneckMetric,
} from "@/lib/workflows/analytics";
import type { QuickFilter } from "@/lib/workflows/request-list-filters";
import type { RequestListScope } from "@/lib/workflows/request-list-scope";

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
