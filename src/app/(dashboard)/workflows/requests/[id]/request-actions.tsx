"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Eye,
  LoaderCircle,
  Pause,
  Play,
  Reply,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button, Select, TextArea } from "@/components/design";
import { FormRenderer } from "@/components/workflows/form-renderer";
import {
  fieldStateAt,
  isEmptyValue,
  isSystemFilled,
} from "@/core/domain/workflow/step-field-state";

// "Expired" is left to the policy that closes stale requests.
const CANCEL_OUTCOMES = [
  {
    value: "WITHDRAWN",
    label: "Withdrawn",
    hint: "The requester no longer needs it.",
  },
  {
    value: "REJECTED",
    label: "Rejected",
    hint: "It won't be done, and can't be resubmitted.",
  },
  {
    value: "SUPERSEDED",
    label: "Superseded",
    hint: "Another request replaces it.",
  },
  {
    value: "ABANDONED",
    label: "Abandoned",
    hint: "It went stale with no reply.",
  },
] as const;
type CancelOutcome = (typeof CANCEL_OUTCOMES)[number]["value"];

/** What each decision says once it went through. */
const DONE_MESSAGE: Record<ActionKind, string> = {
  APPROVE: "Approved. The request moves to the next step.",
  REJECT: "Rejected. The requester gets your reason.",
  COMPLETE: "Marked complete.",
  ACKNOWLEDGE: "Acknowledged.",
  REQUEST_INFO: "Asked the requester for more information.",
  PROVIDE_INFO: "Information sent.",
};

function Spinner() {
  return <LoaderCircle className="h-4 w-4 animate-spin" />;
}

interface OutcomeCode {
  id: string;
  key: string;
  label: string;
  genericOutcome: string;
  formId: string | null;
}

interface FormSchema {
  fields: Array<{
    key: string;
    label: string;
    type: string;
    required?: boolean;
    position: number;
    config?: Record<string, unknown>;
  }>;
  perStepFieldState?: Record<
    string,
    Record<string, "EDITABLE" | "READ_ONLY" | "HIDDEN">
  >;
}

const sameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
interface User {
  id: string;
  name: string | null;
  email: string;
}

type ActionKind =
  | "APPROVE"
  | "REJECT"
  | "COMPLETE"
  | "ACKNOWLEDGE"
  | "REQUEST_INFO"
  | "PROVIDE_INFO";

export function RequestActions({
  requestId,
  activeStepInstanceId,
  activeStepKey,
  activeStepType,
  status,
  isAssignee,
  isRequester,
  isFormOwner = false,
  mayCancel,
  mayHold,
  activeStepUnassigned = false,
  holdReasons,
  orgUsers,
  schema,
  currentValues,
  formId,
}: {
  requestId: string;
  activeStepInstanceId: string | null;
  activeStepKey: string | null;
  activeStepType: string | null;
  status: string;
  isAssignee: boolean;
  isRequester: boolean;
  /** The form's owner may act on any active step without being assigned. */
  isFormOwner?: boolean;
  /** The server allows this person to cancel this request. */
  mayCancel: boolean;
  /** The person may put requests on hold and resume them. */
  mayHold: boolean;
  /** The active step resolved no assignees: it waits for an owner or admin. */
  activeStepUnassigned?: boolean;
  holdReasons: Array<{ id: string; label: string }>;
  orgUsers: User[];
  schema: FormSchema;
  currentValues: Record<string, unknown>;
  formId: string;
}) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  /** The decision being sent, for its button's spinner. */
  const [acting, setActing] = useState<ActionKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [holdReasonId, setHoldReasonId] = useState(holdReasons[0]?.id ?? "");
  const [resubmitValues, setResubmitValues] = useState(currentValues);
  const [showResubmitForm, setShowResubmitForm] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelOutcome, setCancelOutcome] =
    useState<CancelOutcome>("WITHDRAWN");
  // Approve / reject: choose, then confirm. A link from the inbox can
  // open the page with the choice made (?decide=reject).
  const decideParam = useSearchParams().get("decide");
  const [decision, setDecision] = useState<"APPROVE" | "REJECT" | null>(
    decideParam === "reject"
      ? "REJECT"
      : decideParam === "approve"
        ? "APPROVE"
        : null,
  );
  const [cancelNotes, setCancelNotes] = useState("");
  const [cancelCodeId, setCancelCodeId] = useState("");
  const [outcomeCodes, setOutcomeCodes] = useState<OutcomeCode[]>([]);

  // Fields the assignee may change at this step (the workflow's
  // "What people see at each step"), sent with the action.
  const stepSchema = useMemo(() => {
    if (!activeStepKey) return null;
    const fields = schema.fields.filter(
      (f) =>
        !isSystemFilled(f) &&
        fieldStateAt(schema, activeStepKey, f) === "EDITABLE",
    );
    return fields.length > 0 ? { ...schema, fields } : null;
  }, [schema, activeStepKey]);
  const [stepEdits, setStepEdits] = useState<Record<string, unknown>>({});
  const [stepShown, setStepShown] = useState<string[] | null>(null);
  const stepValues = { ...currentValues, ...stepEdits };
  const missingStepFields = (stepSchema?.fields ?? []).filter(
    (f) =>
      f.required &&
      (stepShown ?? []).includes(f.key) &&
      isEmptyValue(stepValues[f.key]),
  );
  const [stepFieldsOpen, setStepFieldsOpen] = useState(false);
  const showStepFields = stepFieldsOpen || missingStepFields.length > 0;

  useEffect(() => {
    if (!showCancelDialog) return;
    fetch(`/api/workflow/outcome-codes?formId=${formId}`)
      .then((r) => (r.ok ? r.json() : { codes: [] }))
      .then((b: { codes: OutcomeCode[] }) => setOutcomeCodes(b.codes ?? []))
      .catch(() => setOutcomeCodes([]));
  }, [showCancelDialog, formId]);

  async function callApi(path: string, body?: unknown, done?: string) {
    setError(null);
    setBusy(path);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) {
        const text = await response.json().catch(() => ({}));
        throw new Error(
          text.message || text.error || `Request failed (${response.status})`,
        );
      }
      if (done) toast.success(done);
      router.refresh();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function takeAction(action: ActionKind) {
    if (!activeStepInstanceId) return;
    if (
      (action === "APPROVE" || action === "COMPLETE") &&
      missingStepFields.length > 0
    ) {
      setError(
        `Fill ${missingStepFields.map((f) => f.label).join(", ")} first.`,
      );
      return;
    }
    // Only answers that changed, and only for fields shown right now.
    const shown = new Set(stepShown ?? []);
    const fieldUpdates = Object.fromEntries(
      Object.entries(stepEdits).filter(
        ([key, value]) =>
          shown.has(key) && !sameValue(value, currentValues[key]),
      ),
    );
    if (action === "REJECT" && !comment.trim()) {
      setError(
        "Say why you are rejecting: the requester needs it to fix the request.",
      );
      return;
    }
    setActing(action);
    const ok = await callApi(
      `/api/workflow/step-instances/${activeStepInstanceId}/actions`,
      {
        action,
        comment: comment.trim() || undefined,
        fieldUpdates:
          Object.keys(fieldUpdates).length > 0 ? fieldUpdates : undefined,
      },
      DONE_MESSAGE[action],
    );
    setActing(null);
    if (ok) {
      setDecision(null);
      setComment("");
    }
  }

  async function placeOnHold() {
    if (!holdReasonId) return;
    await callApi(
      `/api/workflow/requests/${requestId}/hold`,
      { holdReasonId },
      "Placed on hold. SLA timers are paused.",
    );
  }

  async function resume() {
    await callApi(
      `/api/workflow/requests/${requestId}/resume`,
      undefined,
      "Resumed.",
    );
  }

  async function cancel() {
    if (!cancelNotes.trim()) {
      setError("Give a reason for cancelling.");
      return;
    }
    const ok = await callApi(
      `/api/workflow/requests/${requestId}/cancel`,
      {
        outcome: cancelOnlyWithdraw ? "WITHDRAWN" : cancelOutcome,
        note: cancelNotes.trim(),
        outcomeCodeId: cancelCodeId || undefined,
      },
      "Request cancelled. The people on it are told.",
    );
    // On failure keep the dialog and the notes, so nothing is retyped.
    if (!ok) return;
    setShowCancelDialog(false);
    setCancelNotes("");
    setCancelCodeId("");
  }

  const relevantCodes = outcomeCodes.filter(
    (c) => c.genericOutcome === cancelOutcome,
  );

  async function resubmit() {
    const ok = await callApi(
      `/api/workflow/requests/${requestId}/resubmit`,
      { fieldUpdates: resubmitValues },
      "Resubmitted.",
    );
    if (ok) setShowResubmitForm(false);
  }

  const isTerminal = status === "CLOSED" || status === "CANCELLED";
  const canTakeAction =
    (isAssignee || isFormOwner) &&
    status !== "ON_HOLD" &&
    !isTerminal &&
    activeStepInstanceId;
  const actingAsOwner = isFormOwner && !isAssignee;
  const canHold =
    mayHold &&
    !isTerminal &&
    status !== "ON_HOLD" &&
    status !== "DRAFT" &&
    (isAssignee || isRequester);
  const canResume =
    mayHold && status === "ON_HOLD" && (isAssignee || isRequester);
  const canCancel = mayCancel && !isTerminal;
  // A requester cancelling their own request withdraws it; the other
  // outcomes are for the people handling it.
  const cancelOnlyWithdraw = isRequester && !isAssignee && !isFormOwner;
  const canResubmit = status === "DRAFT" && isRequester;

  return (
    <div className="flowbit-busy-region space-y-5" data-busy={!!busy}>
      {error ? (
        <div className="text-body-sm rounded-md border border-[var(--color-brand-red-dark)] bg-[var(--color-brand-red)]/40 px-3 py-2 text-[var(--color-coral-dark)]">
          {error}
        </div>
      ) : null}

      {canResubmit ? (
        <div className="rounded-[20px] border border-[var(--color-brand-yellow-deep)]/30 bg-[var(--color-yellow-light)] p-4">
          <p className="text-body-sm-medium text-[var(--color-yellow-dark)]">
            This request was returned. Edit the fields and resubmit.
          </p>
          {showResubmitForm ? (
            <div className="mt-3 space-y-3">
              <FormRenderer
                schema={schema}
                stepKey="SUBMIT"
                values={resubmitValues}
                onChange={setResubmitValues}
                users={orgUsers}
              />
              <div className="flex gap-2">
                <Button
                  onClick={resubmit}
                  disabled={!!busy}
                  variant="primary"
                  size="sm"
                >
                  <Reply className="h-4 w-4" />
                  {busy ? "Submitting…" : "Resubmit"}
                </Button>
                <Button
                  onClick={() => setShowResubmitForm(false)}
                  variant="ghost"
                  size="sm"
                >
                  Cancel edit
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-2">
              <Button
                onClick={() => setShowResubmitForm(true)}
                variant="yellow"
                size="sm"
              >
                <Reply className="h-4 w-4" /> Edit & resubmit
              </Button>
            </div>
          )}
        </div>
      ) : null}

      {canTakeAction ? (
        <div className="rounded-[16px] border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] p-5">
          <p className="text-micro-uppercase text-stone">Your decision</p>
          {activeStepUnassigned ? (
            <p className="text-caption mt-2 rounded-md bg-[var(--color-surface-soft)] px-2.5 py-1.5 text-[var(--color-charcoal)]">
              No one is assigned to this step, so it waits for you.
            </p>
          ) : null}
          {actingAsOwner ? (
            <p className="text-caption mt-2 rounded-md bg-[var(--color-yellow-light)] px-2.5 py-1.5 text-[var(--color-yellow-dark)]">
              You aren&apos;t assigned to this step — you&apos;re acting as the
              form&apos;s owner. Your decision completes the step and is
              recorded as made by the owner.
            </p>
          ) : null}
          {stepSchema ? (
            <div className="mt-4 rounded-[12px] border border-[var(--color-hairline-soft)] bg-[var(--color-canvas)] p-4">
              {showStepFields ? (
                <>
                  <p className="text-body-sm-medium text-[var(--color-ink)]">
                    Fields you can change at this step
                  </p>
                  {missingStepFields.length > 0 ? (
                    <p className="text-caption text-stone mt-0.5">
                      Fill the required ones before you{" "}
                      {activeStepType === "EXECUTION" ? "complete" : "approve"}.
                    </p>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepFieldsOpen(true)}
                  className="text-body-sm-medium text-[var(--color-brand-blue)] hover:underline"
                >
                  Change fields at this step ({stepSchema.fields.length})
                </button>
              )}
              {/* Rendered even when collapsed: it reports which fields
                  are shown, which decides what is required. */}
              <div className={showStepFields ? "mt-3" : "hidden"}>
                <FormRenderer
                  schema={stepSchema}
                  stepKey={activeStepKey ?? undefined}
                  values={stepValues}
                  onChange={(next) =>
                    setStepEdits(
                      Object.fromEntries(
                        stepSchema.fields
                          .filter(
                            (f) =>
                              !sameValue(next[f.key], currentValues[f.key]),
                          )
                          .map((f) => [f.key, next[f.key]]),
                      ),
                    )
                  }
                  users={orgUsers}
                  onVisibleFieldsChange={setStepShown}
                />
              </div>
            </div>
          ) : null}
          {activeStepType === "APPROVAL" ? (
            <div className="mt-4 space-y-4">
              <div
                role="radiogroup"
                aria-label="Your decision"
                className="grid grid-cols-2 gap-3"
              >
                {(
                  [
                    ["APPROVE", "Approve", Check, "emerald"],
                    ["REJECT", "Reject", X, "red"],
                  ] as const
                ).map(([kind, label, Icon, tone]) => {
                  const chosen = decision === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      disabled={!!busy}
                      onClick={() => {
                        setDecision(chosen ? null : kind);
                        setError(null);
                      }}
                      className={
                        "text-body-sm-medium flex items-center justify-center gap-2 rounded-lg border px-4 py-3 transition disabled:opacity-60 " +
                        (chosen
                          ? tone === "emerald"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-red-600 bg-red-600 text-white"
                          : tone === "emerald"
                            ? "border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-emerald-700 hover:border-emerald-600 dark:text-emerald-400"
                            : "border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-red-700 hover:border-red-600 dark:text-red-400")
                      }
                    >
                      <Icon className="h-4 w-4" /> {label}
                    </button>
                  );
                })}
              </div>

              {decision ? (
                <>
                  <label className="block">
                    <span className="text-body-sm-medium text-ink">
                      {decision === "REJECT" ? (
                        <>
                          Reason{" "}
                          <span className="text-[var(--color-coral-dark)]">
                            *
                          </span>
                        </>
                      ) : (
                        "Comment (optional)"
                      )}
                    </span>
                    <TextArea
                      // Focus moves here once the decision is chosen.
                      key={decision}
                      autoFocus
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          (e.metaKey || e.ctrlKey) &&
                          !busy
                        ) {
                          e.preventDefault();
                          void takeAction(decision);
                        }
                      }}
                      placeholder={
                        decision === "REJECT"
                          ? "What should the requester fix?"
                          : "Anything the requester or the next step should know"
                      }
                      rows={3}
                      className="mt-2"
                    />
                    <span className="text-caption text-stone mt-1.5 block">
                      {decision === "REJECT"
                        ? "The requester sees this and can correct and resubmit."
                        : "Shown in the request's history."}
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      onClick={() => takeAction(decision)}
                      disabled={
                        !!busy || (decision === "REJECT" && !comment.trim())
                      }
                      variant={decision === "APPROVE" ? "success" : "danger"}
                      size="sm"
                    >
                      {acting === decision ? (
                        <Spinner />
                      ) : decision === "APPROVE" ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <X className="h-4 w-4" />
                      )}
                      {acting === decision
                        ? decision === "APPROVE"
                          ? "Approving…"
                          : "Rejecting…"
                        : decision === "APPROVE"
                          ? "Confirm approval"
                          : "Reject and return"}
                    </Button>
                    <Button
                      onClick={() => {
                        setDecision(null);
                        setError(null);
                      }}
                      disabled={!!busy}
                      variant="ghost"
                      size="sm"
                    >
                      Back
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-caption text-stone">
                  Choose a decision, then confirm it.
                </p>
              )}
            </div>
          ) : (
            <>
              <TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Comment (optional)"
                rows={2}
                className="mt-4"
              />
              <div className="mt-4 flex flex-wrap gap-3">
                {activeStepType === "EXECUTION" ? (
                  <Button
                    onClick={() => takeAction("COMPLETE")}
                    disabled={!!busy}
                    variant="primary"
                    size="sm"
                  >
                    {acting === "COMPLETE" ? (
                      <Spinner />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    {acting === "COMPLETE" ? "Completing…" : "Complete"}
                  </Button>
                ) : null}
                {activeStepType === "INFO_ACK" ? (
                  <Button
                    onClick={() => takeAction("ACKNOWLEDGE")}
                    disabled={!!busy}
                    variant="primary"
                    size="sm"
                  >
                    {acting === "ACKNOWLEDGE" ? (
                      <Spinner />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                    {acting === "ACKNOWLEDGE" ? "Saving…" : "Acknowledge"}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}

      {canHold ? (
        <div className="rounded-[16px] border border-[var(--color-hairline-soft)] p-5">
          <p className="text-micro-uppercase text-stone">Place on hold</p>
          <p className="text-caption text-stone mt-1">
            Pick a reason — SLA timers pause until you resume.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {holdReasons.map((h) => {
              const active = holdReasonId === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHoldReasonId(h.id)}
                  aria-pressed={active}
                  className={
                    "text-caption-bold inline-flex items-center rounded-full border px-3.5 py-1.5 transition " +
                    (active
                      ? "border-[var(--color-brand-yellow-deep)] bg-[var(--color-yellow-light)] text-[var(--color-yellow-dark)]"
                      : "border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-charcoal)] hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-surface-soft)]")
                  }
                >
                  {h.label}
                </button>
              );
            })}
          </div>
          <div className="mt-5">
            <Button
              onClick={placeOnHold}
              disabled={!!busy || !holdReasonId}
              variant="secondary"
              size="sm"
            >
              {busy?.endsWith("/hold") ? (
                <Spinner />
              ) : (
                <Pause className="h-4 w-4" />
              )}{" "}
              {busy?.endsWith("/hold") ? "Placing on hold…" : "Hold"}
            </Button>
          </div>
        </div>
      ) : null}

      {canResume ? (
        <Button onClick={resume} disabled={!!busy} variant="primary" size="sm">
          {busy?.endsWith("/resume") ? (
            <Spinner />
          ) : (
            <Play className="h-4 w-4" />
          )}{" "}
          {busy?.endsWith("/resume") ? "Resuming…" : "Resume from hold"}
        </Button>
      ) : null}

      {canCancel && !showCancelDialog ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-hairline-soft)] pt-5">
          <p className="text-caption text-stone">
            No longer needed? Cancelling stops it for everyone.
          </p>
          <Button
            onClick={() => setShowCancelDialog(true)}
            disabled={!!busy}
            variant="danger"
            size="sm"
          >
            <XCircle className="h-4 w-4" /> Cancel request
          </Button>
        </div>
      ) : null}

      {canCancel && showCancelDialog ? (
        <div
          className="space-y-5 rounded-[16px] border border-[var(--color-brand-red-dark)] bg-[var(--color-brand-red)]/30 p-5"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) {
              setShowCancelDialog(false);
              setError(null);
            }
          }}
        >
          <div>
            <p className="text-body-sm-medium text-[var(--color-coral-dark)]">
              Cancel this request?
            </p>
            <p className="text-caption text-stone mt-0.5">
              {cancelOnlyWithdraw
                ? "It is withdrawn and stops here. The people on it are told."
                : "It stops here and no remaining steps run. The requester and the people on it are told."}
            </p>
          </div>

          {cancelOnlyWithdraw ? null : (
            <fieldset>
              <legend className="text-body-sm-medium text-ink">Outcome</legend>
              <div className="mt-2 grid gap-2">
                {CANCEL_OUTCOMES.map((o) => (
                  <label
                    key={o.value}
                    className={
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition " +
                      (cancelOutcome === o.value
                        ? "border-[var(--color-coral-dark)] bg-[var(--color-canvas)]"
                        : "border-[var(--color-hairline)] bg-[var(--color-canvas)]/60 hover:border-[var(--color-hairline-strong)]")
                    }
                  >
                    <input
                      type="radio"
                      name="cancel-outcome"
                      value={o.value}
                      checked={cancelOutcome === o.value}
                      onChange={() => {
                        setCancelOutcome(o.value);
                        setCancelCodeId("");
                      }}
                      className="mt-0.5 accent-[var(--color-coral-dark)]"
                    />
                    <span>
                      <span className="text-body-sm-medium text-ink block">
                        {o.label}
                      </span>
                      <span className="text-caption text-stone block">
                        {o.hint}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {relevantCodes.length > 0 ? (
            <label className="block">
              <span className="text-body-sm-medium text-ink">
                Outcome code (optional)
              </span>
              <Select
                value={cancelCodeId}
                onChange={(e) => setCancelCodeId(e.target.value)}
                className="mt-1"
              >
                <option value="">— None —</option>
                {relevantCodes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}

          <label className="block">
            <span className="text-body-sm-medium text-ink">
              Reason <span className="text-[var(--color-coral-dark)]">*</span>
            </span>
            <TextArea
              autoFocus
              value={cancelNotes}
              onChange={(e) => setCancelNotes(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) {
                  e.preventDefault();
                  void cancel();
                }
              }}
              rows={3}
              placeholder={
                cancelOnlyWithdraw
                  ? "Why don't you need it anymore?"
                  : "Why is this request being cancelled?"
              }
              className="mt-1"
            />
            <span className="text-caption text-stone mt-1 block">
              Shown in the request&apos;s history and in the email.
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={cancel}
              disabled={!cancelNotes.trim() || !!busy}
              variant="danger"
              size="sm"
            >
              {busy?.endsWith("/cancel") ? (
                <Spinner />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              {busy?.endsWith("/cancel") ? "Cancelling…" : "Cancel request"}
            </Button>
            <Button
              onClick={() => {
                setShowCancelDialog(false);
                setError(null);
              }}
              disabled={!!busy}
              variant="ghost"
              size="sm"
            >
              Keep request
            </Button>
          </div>
        </div>
      ) : null}

      {!canTakeAction &&
      !canHold &&
      !canResume &&
      !canCancel &&
      !canResubmit ? (
        <div className="rounded-[16px] border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] p-4">
          <p className="text-body-sm-medium text-charcoal">
            No actions available for you on this request.
          </p>
          <p className="text-caption text-stone mt-1">
            {explainNoActions({
              status,
              isAssignee,
              isRequester,
              activeStepKey,
              activeStepUnassigned,
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function explainNoActions(args: {
  status: string;
  isAssignee: boolean;
  isRequester: boolean;
  activeStepKey: string | null;
  activeStepUnassigned?: boolean;
}): string {
  if (args.status === "CLOSED") {
    return "This request is closed. The audit trail is read-only.";
  }
  if (args.status === "CANCELLED") {
    return "This request was cancelled. The audit trail is read-only.";
  }
  if (args.status === "ON_HOLD") {
    return "This request is on hold. Only the requester or current assignee can resume it.";
  }
  if (args.activeStepUnassigned && args.activeStepKey) {
    return `No one is assigned to step "${args.activeStepKey}". The form's owner or an admin can move it.`;
  }
  if (!args.isRequester && !args.isAssignee) {
    return args.activeStepKey
      ? `Step "${args.activeStepKey}" is waiting for someone else. You're not on the assignee snapshot.`
      : "You're not assigned to the active step.";
  }
  if (args.isAssignee && args.activeStepKey === null) {
    return "No step is active right now.";
  }
  return "Check back when the next step activates.";
}
