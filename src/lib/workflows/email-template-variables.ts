/**
 * Canonical catalog of variables available to workflow email templates.
 *
 * Shared by TemplateRendererService (runtime variable bag), the built-in email
 * preview reference, and the custom email template editor so documented/insertable
 * placeholders always match what is actually populated at send time.
 */

export interface EmailTemplateVariable {
  key: string;
  description: string;
  sample: string;
  /** Shown as a clickable pill in the template editor. */
  insertable?: boolean;
}

export const WORKFLOW_EMAIL_TEMPLATE_VARIABLES: ReadonlyArray<EmailTemplateVariable> =
  [
    {
      key: "request.referenceNumber",
      description: "Reference number, e.g. AM-2026-0042",
      sample: "AM-2026-0042",
      insertable: true,
    },
    {
      key: "request.url",
      description: "Direct link to the request page in TechHub",
      sample: "https://techhub.barq.com/workflows/requests/req-0001",
      insertable: true,
    },
    {
      key: "request.status",
      description:
        "Current request status (DRAFT, IN_REVIEW, ON_HOLD, CLOSED…)",
      sample: "IN_REVIEW",
      insertable: true,
    },
    {
      key: "request.outcome",
      description: "Final outcome (only populated when closed)",
      sample: "SUCCESSFUL",
      insertable: true,
    },
    {
      key: "request_id",
      description: "Internal request ID",
      sample: "req-0001",
      insertable: true,
    },
    {
      key: "form_name",
      description: "Request form name (e.g. Access Management)",
      sample: "Access Management",
      insertable: true,
    },
    {
      key: "requester_name",
      description: "Full name of the person who submitted the request",
      sample: "Ahmed Ali",
      insertable: true,
    },
    {
      key: "requester_email",
      description: "Email address of the requester",
      sample: "ahmed@barq.com",
      insertable: true,
    },
    {
      key: "step_label",
      description: "Human-readable name of the active step",
      sample: "Service owner approval",
      insertable: true,
    },
    {
      key: "step_name",
      description: "Machine key of the active step",
      sample: "service_owner_approval",
      insertable: true,
    },
    {
      key: "step_assignees",
      description: "Comma-separated names of users assigned to the active step",
      sample: "Sara Omar",
      insertable: true,
    },
    {
      key: "field.<key>",
      description: "Any form field value by its field key",
      sample: "(field value)",
      insertable: false,
    },
  ];

export const EMAIL_TEMPLATE_SAMPLE_VALUES: Record<string, string> =
  Object.fromEntries(
    WORKFLOW_EMAIL_TEMPLATE_VARIABLES.filter((v) => v.insertable).map((v) => [
      v.key,
      v.sample,
    ]),
  );
