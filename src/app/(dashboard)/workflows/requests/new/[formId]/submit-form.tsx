"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Button, Card } from "@/components/design";
import {
  FormRenderer,
  type RequesterIdentityIds,
} from "@/components/workflows/form-renderer";
import type {
  Expression,
  LineManagerRequirement,
} from "@/core/domain/workflow";

interface FormSchema {
  fields: Array<{
    key: string;
    label: string;
    type: string;
    required?: boolean;
    position: number;
    config?: Record<string, unknown>;
    visibilityRules?: Expression;
  }>;
}

interface User {
  id: string;
  name: string | null;
  email: string;
}

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
}

const WIDE = "(min-width: 1024px)";

/** Wide enough for the side panel (lg). False on the server. */
function useIsWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

export function SubmitRequestForm({
  formId,
  schema,
  users,
  formNameToId,
  systemFieldValues,
  requesterIdentity,
  lineManagerRequirement,
}: {
  formId: string;
  schema: FormSchema;
  users: User[];
  formNameToId?: Record<string, string>;
  systemFieldValues?: Record<string, string>;
  requesterIdentity?: RequesterIdentityIds;
  lineManagerRequirement?: LineManagerRequirement;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  /** Fields the form currently shows; null until the form reports them. */
  const [visibleKeys, setVisibleKeys] = useState<string[] | null>(null);
  /** Whether each chosen ACCESS_SERVICES field requires manager approval. */
  const [serviceManagerRequired, setServiceManagerRequired] = useState<
    Record<string, boolean>
  >({});
  const isShown = (key: string) => !visibleKeys || visibleKeys.includes(key);
  const fieldValue = (field: FormSchema["fields"][number]) => {
    if (field.type !== "SYSTEM_FIELD") return values[field.key];
    const systemKey = field.config?.systemField;
    return typeof systemKey === "string"
      ? systemFieldValues?.[systemKey]
      : undefined;
  };
  // Wide screens: the requester and the submit button sit in a side panel
  // that stays in view while the questions scroll. The approval path stays
  // in the form, under the service, where there is room to read it.
  const isWide = useIsWide();
  const [requesterPanel, setRequesterPanel] = useState<HTMLElement | null>(
    null,
  );

  const requiredShown = schema.fields.filter(
    (f) => f.required && !NOT_VALIDATED_ON_SUBMIT.has(f.type) && isShown(f.key),
  );
  const answered = requiredShown.filter((f) => !isEmpty(fieldValue(f)));
  const remaining = requiredShown.filter((f) => isEmpty(fieldValue(f)));
  // Required requester details the account doesn't have (e.g. no line
  // manager): only an administrator can fill them, so they are named up
  // front instead of after pressing Submit.
  const unavailable = remaining.filter((f) => f.type === "SYSTEM_FIELD");
  const toAnswer = remaining.filter((f) => f.type !== "SYSTEM_FIELD");
  const hasLineManager = !isEmpty(systemFieldValues?.REQUESTER_MANAGER_NAME);
  const workflowNeedsLineManager =
    lineManagerRequirement?.kind === "always" ||
    (lineManagerRequirement?.kind === "when_service_requires" &&
      lineManagerRequirement.serviceFieldKeys.some(
        (key) => serviceManagerRequired[key] === true,
      ));
  const missingWorkflowLineManager =
    workflowNeedsLineManager && !hasLineManager;
  // The button stays off until every required value shown is there, so
  // nobody has to press it to find out what is missing.
  const canSubmit = remaining.length === 0 && !missingWorkflowLineManager;

  function validate(): string[] {
    // A field hidden by its condition (e.g. "GCP project" when the service
    // isn't GCP) is not required.
    const requiredFields = schema.fields.filter(
      (f) =>
        f.required && !NOT_VALIDATED_ON_SUBMIT.has(f.type) && isShown(f.key),
    );
    return requiredFields
      .filter((f) => isEmpty(fieldValue(f)))
      .map((f) => f.key);
  }

  /** Drop answers to fields that are hidden by their condition right now. */
  function submittedValues(): Record<string, unknown> {
    const hidden = new Set(
      schema.fields
        .filter((f) => f.visibilityRules && !isShown(f.key))
        .map((f) => f.key),
    );
    return Object.fromEntries(
      Object.entries(values).filter(([key]) => !hidden.has(key)),
    );
  }

  async function handleSubmit() {
    setError(null);
    const empty = validate();
    if (empty.length > 0) {
      setMissing(empty);
      const missingFields = schema.fields.filter((f) => empty.includes(f.key));
      const labels = missingFields
        .filter((f) => f.type !== "SYSTEM_FIELD")
        .map((f) => f.label);
      const systemLabels = missingFields
        .filter((f) => f.type === "SYSTEM_FIELD")
        .map((f) => f.label);
      setError(
        [
          labels.length
            ? `Please fill the required field${labels.length === 1 ? "" : "s"}: ${labels.join(", ")}.`
            : null,
          systemLabels.length
            ? `Required requester information is unavailable: ${systemLabels.join(", ")}. Contact your administrator.`
            : null,
        ]
          .filter(Boolean)
          .join(" "),
      );
      return;
    }
    if (missingWorkflowLineManager) {
      setError(
        "You cannot submit this request because you do not have an active line manager assigned in your profile. Contact your administrator.",
      );
      return;
    }
    setMissing([]);
    setSubmitting(true);
    try {
      const response = await fetch("/api/workflow/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formId, fieldValues: submittedValues() }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || body.error || "Submission failed");
      }
      const body = (await response.json()) as {
        requestId: string;
        referenceNumber: string;
      };
      router.push(`/workflows/requests/${body.requestId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const errorBox = error ? (
    <p className="text-body-sm rounded-md border border-[var(--color-brand-red-dark)] bg-[var(--color-brand-red)]/40 px-3 py-2 text-[var(--color-coral-dark)]">
      {error}
    </p>
  ) : null;
  const unavailableBox =
    !error && (unavailable.length > 0 || missingWorkflowLineManager) ? (
      <p className="text-body-sm rounded-md border border-[var(--color-brand-red-dark)] bg-[var(--color-brand-red)]/40 px-3 py-2 text-[var(--color-coral-dark)]">
        {unavailable.length > 0
          ? `Required requester information is unavailable: ${unavailable.map((f) => f.label).join(", ")}. Contact your administrator.`
          : "You cannot submit this request because you do not have an active line manager assigned in your profile. Contact your administrator."}
      </p>
    ) : null;
  const submitButton = (
    <Button
      onClick={handleSubmit}
      disabled={submitting || !canSubmit}
      variant="primary"
      title={
        canSubmit
          ? undefined
          : unavailable.length > 0 || missingWorkflowLineManager
            ? "Your account is missing required details"
            : "Answer the required questions to submit"
      }
    >
      {submitting ? "Submitting…" : "Submit request"}
    </Button>
  );
  const goTo = (key: string) =>
    document
      .getElementById(`field-${key}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
      <Card size="feature" className="min-w-0">
        <FormRenderer
          schema={schema}
          // The submission's own field states (perStepFieldState.SUBMIT), as
          // the server applies them when it validates the submission.
          stepKey="SUBMIT"
          values={values}
          onChange={(v) => {
            setValues(v);
            if (missing.length > 0) {
              const stillMissing = missing.filter((key) => {
                const field = schema.fields.find((f) => f.key === key);
                return field?.type === "SYSTEM_FIELD"
                  ? isEmpty(fieldValue(field))
                  : isEmpty(v[key]);
              });
              setMissing(stillMissing);
              if (stillMissing.length === 0) setError(null);
            }
          }}
          users={users}
          invalidFieldKeys={missing}
          formNameToId={formNameToId}
          systemFieldValues={systemFieldValues}
          requesterIdentity={requesterIdentity}
          onVisibleFieldsChange={setVisibleKeys}
          onServiceManagerRequirementChange={setServiceManagerRequired}
          panels={
            isWide ? { requester: requesterPanel, route: null } : undefined
          }
        />
        {/* Narrow screens: submit at the end of the form. */}
        <div className="mt-6 space-y-3 lg:hidden">
          {errorBox}
          {unavailableBox}
          {submitButton}
          {toAnswer.length > 0 ? (
            <p className="text-caption text-[var(--color-stone)]">
              To submit, answer:{" "}
              {toAnswer.map((f, i) => (
                <span key={f.key}>
                  {i > 0 ? ", " : null}
                  <button
                    type="button"
                    onClick={() => goTo(f.key)}
                    className="text-[var(--color-charcoal)] underline underline-offset-2"
                  >
                    {f.label}
                  </button>
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </Card>

      {isWide ? (
        // The submit card comes first, so it is in view from the start and
        // while scrolling; only the details under it scroll, and only when
        // they are taller than the screen.
        <aside className="sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col gap-4">
          <div className="shrink-0 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-body-sm-medium text-[var(--color-ink)]">
                {remaining.length === 0
                  ? "Ready to submit"
                  : `${remaining.length} required ${remaining.length === 1 ? "field" : "fields"} left`}
              </p>
              <p className="text-caption text-[var(--color-stone)]">
                {answered.length}/{requiredShown.length}
              </p>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-soft)]">
              <div
                className="h-full rounded-full bg-[var(--color-ink)] transition-[width] duration-300"
                style={{
                  width: `${requiredShown.length ? (answered.length / requiredShown.length) * 100 : 100}%`,
                }}
              />
            </div>
            {remaining.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {remaining.slice(0, MAX_LISTED).map((f) => (
                  <li key={f.key}>
                    {f.type === "SYSTEM_FIELD" ? (
                      <span className="text-caption block px-1.5 py-1 text-[var(--color-charcoal)]">
                        {f.label} (unavailable)
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => goTo(f.key)}
                        className="text-caption w-full truncate rounded px-1.5 py-1 text-left text-[var(--color-charcoal)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
                      >
                        {f.label}
                      </button>
                    )}
                  </li>
                ))}
                {remaining.length > MAX_LISTED ? (
                  <li className="text-caption px-1.5 py-1 text-[var(--color-stone)]">
                    and {remaining.length - MAX_LISTED} more
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="text-caption mt-3 flex items-center gap-1.5 text-[var(--color-stone)]">
                <Check className="h-3.5 w-3.5" /> All required fields are
                complete.
              </p>
            )}
            <div className="mt-4 space-y-3">
              {errorBox}
              {unavailableBox}
              <div className="[&>button]:w-full">{submitButton}</div>
            </div>
          </div>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain">
            <div ref={setRequesterPanel} />
          </div>
        </aside>
      ) : null}
    </div>
  );
}

/** Required answers named in the submit card; the rest are counted. */
const MAX_LISTED = 4;

const NOT_VALIDATED_ON_SUBMIT = new Set(["SECTION_HEADER", "COMPUTED"]);
