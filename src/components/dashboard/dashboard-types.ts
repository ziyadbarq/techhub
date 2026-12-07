/**
 * What the dashboard shows a person (decided on the server from their
 * feature flags and permissions) and the workflow numbers behind it.
 */

export interface DashboardAccess {
  /** Requests: waiting for you, your requests, submit a new one. */
  workflows: boolean;
  canSubmitRequests: boolean;
  assets: boolean;
  maintenance: boolean;
  warranties: boolean;
  /** The assets data-entry guide: for people who enter asset data. */
  assetSetupGuide: boolean;
  /** Recent changes the person made in the asset / CMDB modules. */
  recentActivity: boolean;
}

export interface WaitingRequest {
  id: string;
  reference: string;
  formName: string;
  requester: string;
  stepName: string;
  /** When the step reached you (ISO), or null. */
  since: string | null;
}

export interface MyRequest {
  id: string;
  reference: string;
  formName: string;
  status: string;
  /** The step it is at, while open. */
  stepName: string | null;
  /** Who it is waiting for, while open. */
  waitingFor: string[];
  updatedAt: string;
}

export interface WorkflowSummary {
  waitingCount: number;
  waiting: WaitingRequest[];
  myOpenCount: number;
  myReturnedCount: number;
  myCompletedCount: number;
  /** The person's latest pending (still moving) requests. */
  mine: MyRequest[];
  /** How many of the person's requests are pending. */
  myPendingCount: number;
  /** Published forms the person can submit (empty without the permission). */
  forms: RequestFormLink[];
}

export interface RequestFormLink {
  id: string;
  name: string;
  description: string | null;
}
