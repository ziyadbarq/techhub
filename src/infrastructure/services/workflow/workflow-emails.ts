/**
 * The workflow's built-in emails: which exist, which go by email unless the
 * person chose otherwise, and how they look.
 *
 * Every workflow email uses one layout — title, message, the request's key
 * details, action buttons and "Open request" — written for email clients:
 * tables and inline styles, no external CSS or images. An administrator's
 * EmailTemplate with the same key replaces it (Workflow Admin → Email
 * templates).
 *
 * Action buttons open a confirmation page; nothing is decided by opening a
 * link (mail scanners such as Outlook Safe Links open every link).
 */

import { getRuntimeAppUrl } from "@/lib/runtime-app-url";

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

/** The app's runtime public address, for links in emails (no trailing slash). */
export function appBaseUrl(): string {
  return getRuntimeAppUrl();
}

export function requestUrl(requestId: string, baseUrl = appBaseUrl()): string {
  return `${baseUrl}/workflows/requests/${requestId}`;
}

export function emailActionUrl(token: string, baseUrl = appBaseUrl()): string {
  return `${baseUrl}/workflows/email-action/${token}`;
}

/* -------------------------------------------------------------------------- */
/*                                   layout                                    */
/* -------------------------------------------------------------------------- */

export interface EmailAction {
  label: string;
  url: string;
  tone: "approve" | "reject" | "primary";
}

export interface WorkflowEmailContent {
  title: string;
  message: string;
  details: ReadonlyArray<readonly [label: string, value: string]>;
  actions: readonly EmailAction[];
  openUrl: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const TONE: Record<EmailAction["tone"], { bg: string; fg: string }> = {
  approve: { bg: "#1F7A4D", fg: "#FFFFFF" },
  reject: { bg: "#B42318", fg: "#FFFFFF" },
  primary: { bg: "#111111", fg: "#FFFFFF" },
};

function button(action: EmailAction): string {
  const tone = TONE[action.tone];
  return `<td style="padding:0 8px 8px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:${tone.bg};color:${tone.fg};font-size:14px;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:8px">${escapeHtml(action.label)}</a></td>`;
}

/** The HTML of a workflow email. Pure: the notifier and the preview share it. */
export function renderWorkflowEmail(content: WorkflowEmailContent): string {
  const details = content.details
    .filter(([, value]) => value.trim() !== "")
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 0;color:#6B7280;font-size:13px;width:140px;vertical-align:top">${escapeHtml(label)}</td><td style="padding:8px 0;color:#111111;font-size:14px;font-weight:500">${escapeHtml(value)}</td></tr>`,
    )
    .join("");

  const actions = content.actions.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr>${content.actions.map(button).join("")}</tr></table>`
    : "";

  const open = content.openUrl
    ? `<p style="margin:${content.actions.length ? "4px" : "20px"} 0 0"><a href="${escapeHtml(content.openUrl)}" style="color:#1D4ED8;font-size:14px;font-weight:600;text-decoration:none">Open request in TechHub &rarr;</a></p>`
    : "";

  const message = escapeHtml(content.message).replace(/\n/g, "<br>");

  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.title)}</title></head>
<body style="margin:0;padding:0;background:#F4F4F6;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F4F6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px">
<tr><td style="padding:20px 28px;border-bottom:1px solid #F0F0F3;font-size:15px;font-weight:700;color:#111111">TechHub <span style="color:#9CA3AF;font-weight:500">&middot; Requests</span></td></tr>
<tr><td style="padding:24px 28px 28px">
<h1 style="margin:0 0 8px;font-size:20px;line-height:1.3;color:#111111">${escapeHtml(content.title)}</h1>
<p style="margin:0;font-size:14px;line-height:1.6;color:#374151">${message}</p>
${details ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;border-top:1px solid #F0F0F3">${details}</table>` : ""}
${actions}
${open}
</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#9CA3AF">You're receiving this because of your part in this request. Buttons open TechHub to confirm — nothing changes until you do.</p>
</td></tr></table>
</body></html>`;
}

/* -------------------------------------------------------------------------- */
/*                                  samples                                    */
/* -------------------------------------------------------------------------- */

export interface WorkflowEmailSample {
  key: WorkflowEmailKey;
  info: WorkflowEmailInfo;
  subject: string;
  html: string;
}

/** Each built-in email with sample data, for the admin preview. */
export function workflowEmailSamples(
  baseUrl = "https://techhub.example.com",
): WorkflowEmailSample[] {
  const open = requestUrl("sample-request", baseUrl);
  const details = [
    ["Reference", "AM-2026-0042"],
    ["Request", "Access Management"],
    ["Requested by", "Ahmed Ali"],
  ] as const;
  const confirm = (label: string, tone: EmailAction["tone"]) => ({
    label,
    tone,
    url: emailActionUrl("sample-token", baseUrl),
  });

  const contents: Record<
    WorkflowEmailKey,
    { subject: string; content: WorkflowEmailContent }
  > = {
    "request.submitted": {
      subject: "We received AM-2026-0042",
      content: {
        title: "We've received your request",
        message: "Thanks — your request is in and moving through the workflow.",
        details,
        actions: [],
        openUrl: open,
      },
    },
    "step.action_needed": {
      subject: "Action needed on AM-2026-0042",
      content: {
        title: "A request is waiting for you",
        message: "“Service owner approval” is waiting for your decision.",
        details: [...details, ["Step", "Service owner approval"]],
        actions: [confirm("Approve", "approve"), confirm("Reject", "reject")],
        openUrl: open,
      },
    },
    "step.unassigned": {
      subject: "No one is assigned on AM-2026-0042",
      content: {
        title: "A step has no one assigned",
        message:
          "“Cybersecurity approval” has no assignee. As the form's owner you can act on it.",
        details: [...details, ["Step", "Cybersecurity approval"]],
        actions: [],
        openUrl: open,
      },
    },
    "step.reassigned": {
      subject: "AM-2026-0042 was reassigned",
      content: {
        title: "A step was reassigned",
        message:
          "“Service owner approval” was handed to someone else. You no longer need to act on it.",
        details: [...details, ["Step", "Service owner approval"]],
        actions: [],
        openUrl: open,
      },
    },
    "sla.reminder": {
      subject: "Reminder: SLA threshold crossed",
      content: {
        title: "Reminder: a request is still waiting for you",
        message: "Action still pending (rule: reminder_24h)",
        details: [...details, ["Step", "Service owner approval"]],
        actions: [],
        openUrl: open,
      },
    },
    "request.rejected": {
      subject: "Request returned for correction",
      content: {
        title: "Your request was returned",
        message: "The justification needs the project name. Edit and resubmit.",
        details: [...details, ["Returned by", "Sara Omar"]],
        actions: [],
        openUrl: open,
      },
    },
    "request.closed": {
      subject: "Request closed",
      content: {
        title: "Your request is complete",
        message: "Outcome: Successful",
        details,
        actions: [],
        openUrl: open,
      },
    },
    "request.cancel": {
      subject: "Request cancelled",
      content: {
        title: "A request was cancelled",
        message: "No longer needed — the project was postponed.",
        details,
        actions: [],
        openUrl: open,
      },
    },
    "request.hold": {
      subject: "Request placed on hold",
      content: {
        title: "A request is on hold",
        message: "This request has been paused.",
        details,
        actions: [],
        openUrl: open,
      },
    },
    "request.resume": {
      subject: "Request resumed",
      content: {
        title: "A request is moving again",
        message: "This request is moving again.",
        details,
        actions: [],
        openUrl: open,
      },
    },
  };

  return (Object.keys(WORKFLOW_EMAILS) as WorkflowEmailKey[]).map((key) => ({
    key,
    info: WORKFLOW_EMAILS[key],
    subject: contents[key].subject,
    html: renderWorkflowEmail(contents[key].content),
  }));
}
