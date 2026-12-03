import { NextResponse, type NextRequest } from "next/server";

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { isFeatureEnabled } from "@/lib/features/server";
import type {
  EmailActionTokenDetails,
  IEmailActionTokenService,
} from "@/infrastructure/services/workflow/email-action-tokens.service";
import { requestUrl } from "@/infrastructure/services/workflow/workflow-emails";
import { WorkflowEngineError } from "@/core/domain/workflow";
import { getCurrentUserId } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * An action button in a workflow email (Approve / Reject / …).
 *
 * GET only shows what the link would do, with a button to confirm: mail
 * scanners (Outlook Safe Links, Defender) open every link in an email, so a
 * link that acted on GET could approve — or reject — a request by itself.
 * POST (the confirm button) consumes the single-use token and acts.
 *
 * Auth: a TechHub session (the app's proxy sends anyone signed out to the
 * login page, and back here after) for the person the link was sent to — a
 * forwarded email can't be used by someone else — plus the token itself
 * (single-use, expiring, tied to that person, step and action).
 */

const ACTION_LABEL: Record<string, { verb: string; button: string }> = {
  APPROVE: { verb: "approve", button: "Approve" },
  REJECT: { verb: "reject", button: "Reject" },
  COMPLETE: { verb: "mark complete", button: "Mark complete" },
  ACKNOWLEDGE: { verb: "acknowledge", button: "Acknowledge" },
  REQUEST_INFO: { verb: "ask for more information on", button: "Ask for info" },
  PROVIDE_INFO: { verb: "provide information on", button: "Provide info" },
};

function service(): IEmailActionTokenService {
  return getContainer().get<IEmailActionTokenService>(
    DI_TOKENS.IWorkflowEmailActionTokenService,
  );
}

function html(body: string, status = 200): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      // Nothing here should be cached or indexed.
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  if (!(await isFeatureEnabled(FEATURE_FLAGS.WORKFLOW_ENGINE))) {
    return html(
      page(
        "Requests are switched off",
        "The workflow engine is currently disabled.",
      ),
      503,
    );
  }
  const { token } = await context.params;
  const details = await service().peek(token);

  if (!details) {
    return html(
      page(
        "Link not valid",
        "This link isn't valid. Open the request in TechHub instead.",
      ),
      404,
    );
  }
  if (!(await isRecipient(details))) return html(notYoursPage(details), 403);
  if (details.status !== "ACTIVE" || !details.stepActive) {
    return html(
      page(
        details.status === "CONSUMED" ? "Already done" : "Link no longer valid",
        details.status === "CONSUMED"
          ? "This action was already recorded."
          : details.status === "EXPIRED"
            ? "This link has expired. Open the request in TechHub to act on it."
            : "This step isn't waiting for this action any more. Open the request in TechHub to see where it is.",
        details,
      ),
      410,
    );
  }
  return html(confirmPage(details));
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  if (!(await isFeatureEnabled(FEATURE_FLAGS.WORKFLOW_ENGINE))) {
    return html(
      page(
        "Requests are switched off",
        "The workflow engine is currently disabled.",
      ),
      503,
    );
  }
  const { token } = await context.params;
  const details = await service().peek(token);
  if (!details) {
    return html(
      page(
        "Link not valid",
        "This link isn't valid. Open the request in TechHub instead.",
      ),
      404,
    );
  }
  if (!(await isRecipient(details))) return html(notYoursPage(details), 403);
  const form = await request.formData().catch(() => null);
  const comment = String(form?.get("comment") ?? "").trim() || undefined;

  try {
    await service().consume(token, comment);
    return html(
      page(
        "Done",
        `Your decision to ${ACTION_LABEL[details?.action ?? ""]?.verb ?? "act on"} this request was recorded.`,
        details ?? undefined,
      ),
    );
  } catch (error) {
    const message =
      error instanceof WorkflowEngineError || error instanceof Error
        ? error.message
        : "Unknown error";
    return html(page("Couldn't record it", message, details ?? undefined), 400);
  }
}

/** Only the person the email was sent to may use its buttons. */
async function isRecipient(details: EmailActionTokenDetails): Promise<boolean> {
  return (await getCurrentUserId()) === details.userId;
}

function notYoursPage(details: EmailActionTokenDetails): string {
  return page(
    "This link isn't for you",
    "It was sent to someone else, so it can't be used from your account. If it's for you, sign in with the account it was sent to.",
    details,
  );
}

/* -------------------------------------------------------------------------- */
/*                                    pages                                    */
/* -------------------------------------------------------------------------- */

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function summary(details: EmailActionTokenDetails): string {
  const rows = [
    ["Reference", details.referenceNumber],
    ["Request", details.formName],
    ["Requested by", details.requesterName],
  ].filter(([, value]) => value);
  return `<dl>${rows
    .map(
      ([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`,
    )
    .join("")}</dl>`;
}

function confirmPage(details: EmailActionTokenDetails): string {
  const label = ACTION_LABEL[details.action] ?? {
    verb: "act on",
    button: "Confirm",
  };
  const tone =
    details.action === "REJECT"
      ? "reject"
      : details.action === "APPROVE"
        ? "approve"
        : "";
  return shell(
    `${label.button} ${details.referenceNumber || "this request"}?`,
    `<p>You're about to ${escape(label.verb)} this request. Nothing changes until you confirm.</p>
${summary(details)}
<form method="post">
  <label for="comment">Comment${details.action === "REJECT" ? " (tell the requester what to fix)" : " (optional)"}</label>
  <textarea id="comment" name="comment" rows="3"></textarea>
  <div class="row">
    <button type="submit" class="${tone}">${escape(label.button)}</button>
    <a class="secondary" href="${escape(requestUrl(details.requestId, ""))}">Open in TechHub</a>
  </div>
</form>`,
  );
}

function page(
  title: string,
  message: string,
  details?: EmailActionTokenDetails,
): string {
  return shell(
    title,
    `<p>${escape(message)}</p>${details ? summary(details) : ""}
<div class="row"><a class="secondary" href="${escape(details ? requestUrl(details.requestId, "") : "/workflows/inbox")}">${details ? "Open in TechHub" : "Open TechHub"}</a></div>`,
  );
}

function shell(title: string, content: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title>
<style>
  body { margin:0; background:#F4F4F6; font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; color:#111; }
  main { max-width:480px; margin:48px auto; background:#fff; border:1px solid #E5E7EB; border-radius:12px; padding:28px; }
  .brand { font-size:14px; font-weight:700; color:#111; margin-bottom:20px; }
  .brand span { color:#9CA3AF; font-weight:500; }
  h1 { font-size:20px; margin:0 0 8px; }
  p { color:#374151; line-height:1.6; margin:0; font-size:14px; }
  dl { display:grid; grid-template-columns:120px 1fr; gap:8px 12px; margin:20px 0 0; padding-top:16px; border-top:1px solid #F0F0F3; font-size:14px; }
  dt { color:#6B7280; } dd { margin:0; font-weight:500; }
  form { margin-top:20px; }
  label { display:block; font-size:13px; color:#374151; margin-bottom:6px; }
  textarea { width:100%; box-sizing:border-box; border:1px solid #E5E7EB; border-radius:8px; padding:10px; font:inherit; font-size:14px; }
  .row { display:flex; gap:10px; align-items:center; margin-top:16px; flex-wrap:wrap; }
  button { border:0; border-radius:8px; padding:10px 18px; font-size:14px; font-weight:600; color:#fff; background:#111; cursor:pointer; }
  button.approve { background:#1F7A4D; } button.reject { background:#B42318; }
  a.secondary { color:#1D4ED8; font-size:14px; font-weight:600; text-decoration:none; }
</style></head>
<body><main><div class="brand">TechHub <span>&middot; Requests</span></div><h1>${escape(title)}</h1>${content}</main></body></html>`;
}
