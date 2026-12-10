"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  Button,
  Card,
  FieldLabel,
  LinkButton,
  TextArea,
} from "@/components/design";
import type { EmailActionTokenDetails } from "@/infrastructure/services/workflow/email-action-tokens.service";

const ACTION_LABEL: Record<string, { verb: string; button: string }> = {
  APPROVE: { verb: "approve", button: "Approve" },
  REJECT: { verb: "reject", button: "Reject" },
  COMPLETE: { verb: "mark complete", button: "Mark complete" },
  ACKNOWLEDGE: { verb: "acknowledge", button: "Acknowledge" },
  REQUEST_INFO: { verb: "ask for more information on", button: "Ask for info" },
  PROVIDE_INFO: { verb: "provide information on", button: "Provide info" },
};

export function EmailActionConfirmClient({
  token,
  details,
}: {
  token: string;
  details: EmailActionTokenDetails;
}) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = ACTION_LABEL[details.action] ?? {
    verb: "act on",
    button: "Confirm",
  };
  const requestHref = `/workflows/requests/${details.requestId}`;

  async function confirmAction(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/workflow/email-tokens/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          comment: comment.trim() || undefined,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
        };
        throw new Error(
          body.message || body.error || "Could not record action",
        );
      }
      setDone(true);
      toast.success("Decision recorded");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not record action";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  const summaryRows = [
    ["Reference", details.referenceNumber],
    ["Request", details.formName],
    ["Requested by", details.requesterName],
  ].filter(([, value]) => Boolean(value));

  if (done) {
    return (
      <Card className="space-y-4">
        <h1 className="text-h3 text-ink">Done</h1>
        <p className="text-body-sm text-slate">
          Your decision to {label.verb} this request was recorded.
        </p>
        {summaryRows.length > 0 ? (
          <dl className="border-hairline-soft grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 border-t pt-4 text-sm">
            {summaryRows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-stone">{k}</dt>
                <dd className="text-ink font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <LinkButton href={requestHref} variant="primary" size="sm">
            Open request in TechHub
          </LinkButton>
          <LinkButton href="/workflows/inbox" variant="ghost" size="sm">
            Go to inbox
          </LinkButton>
        </div>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-h3 text-ink">
          {label.button} {details.referenceNumber || "this request"}?
        </h1>
        <p className="text-body-sm text-slate">
          You&apos;re about to {label.verb} this request. Nothing changes until
          you confirm.
        </p>
      </div>

      {summaryRows.length > 0 ? (
        <dl className="border-hairline-soft grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 border-t pt-4 text-sm">
          {summaryRows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-stone">{k}</dt>
              <dd className="text-ink font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <form onSubmit={confirmAction} className="space-y-4 pt-2">
        <div className="space-y-1.5">
          <FieldLabel
            helper={
              details.action === "REJECT"
                ? "Tell the requester what to fix."
                : "Optional note."
            }
          >
            Comment
          </FieldLabel>
          <TextArea
            id="email-action-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            disabled={busy}
          />
        </div>

        {error ? (
          <p className="text-body-sm text-red-700 dark:text-red-400">{error}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            disabled={busy}
            variant={details.action === "REJECT" ? "danger" : "primary"}
          >
            {busy ? "Recording…" : label.button}
          </Button>
          <LinkButton href={requestHref} variant="ghost" size="sm">
            Open in TechHub
          </LinkButton>
        </div>
      </form>
    </Card>
  );
}
