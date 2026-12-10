/**
 * The workflow's built-in emails: which exist, which go by email unless the
 * person chose otherwise, and how they are labelled.
 *
 * An administrator's EmailTemplate with the same key replaces the built-in
 * rendering (Workflow Admin → Email templates).
 */

export type WorkflowEmailKey =
  | "request.submitted"
  | "step.action_needed"
  | "step.unassigned"
  | "step.reassigned"
  | "sla.reminder"
  | "request.rejected"
  | "request.closed"
  | "request.cancel"
  | "request.hold"
  | "request.resume";

export interface WorkflowEmailInfo {
  label: string;
  /** The email's heading. */
  heading: string;
  /** Who gets it, and when. */
  when: string;
  /** Sent by email (as well as in-app) unless the person chose otherwise. */
  emailByDefault: boolean;
}

export const WORKFLOW_EMAILS: Record<WorkflowEmailKey, WorkflowEmailInfo> = {
  "request.submitted": {
    label: "Request received",
    heading: "We've received your request",
    when: "To the requester when they submit a request.",
    emailByDefault: true,
  },
  "step.action_needed": {
    label: "Waiting for you",
    heading: "A request is waiting for you",
    when: "To a step's assignees when the step starts.",
    emailByDefault: true,
  },
  "step.unassigned": {
    label: "No one assigned",
    heading: "A step has no one assigned",
    when: "To the form's owners when a step starts with no one to assign.",
    emailByDefault: true,
  },
  "step.reassigned": {
    label: "Reassigned away",
    heading: "A step was reassigned",
    when: "To the previous assignees when a step is handed to someone else.",
    emailByDefault: true,
  },
  "sla.reminder": {
    label: "SLA reminder",
    heading: "Reminder: a request is still waiting for you",
    when: "To a step's assignees when an SLA reminder threshold is reached.",
    emailByDefault: true,
  },
  "request.rejected": {
    label: "Returned for correction",
    heading: "A request was returned for correction",
    when: "To the requester and watchers when an approver rejects.",
    emailByDefault: true,
  },
  "request.closed": {
    label: "Request completed",
    heading: "A request is complete",
    when: "To the requester and watchers when the request closes.",
    emailByDefault: true,
  },
  "request.cancel": {
    label: "Request cancelled",
    heading: "A request was cancelled",
    when: "To the requester and watchers when it is cancelled.",
    emailByDefault: true,
  },
  "request.hold": {
    label: "Placed on hold",
    heading: "A request is on hold",
    when: "To watchers when the request is paused.",
    emailByDefault: false,
  },
  "request.resume": {
    label: "Resumed",
    heading: "A request is moving again",
    when: "To watchers when a paused request moves again.",
    emailByDefault: false,
  },
};

export function isWorkflowEmailKey(key: unknown): key is WorkflowEmailKey {
  return typeof key === "string" && key in WORKFLOW_EMAILS;
}
