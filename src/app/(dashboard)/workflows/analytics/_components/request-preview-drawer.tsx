"use client";

import {
  Check,
  Clock,
  ExternalLink,
  Hourglass,
  LoaderCircle,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import {
  formatBusinessDaysCompact,
  formatSmartBusinessDays,
  type SeverityLevel,
} from "@/lib/workflows/analytics";
import { ContactActions, SeverityBadge } from "./shared";

interface PreviewPayload {
  id: string;
  referenceNumber: string;
  formName: string;
  status: string;
  outcome: string | null;
  outcomeCode: string | null;
  holdReason: string | null;
  requesterName: string;
  requesterEmail: string;
  requesterDepartment: string | null;
  submittedAt: string;
  closedAt: string | null;
  fields: Array<{ key: string; label: string; value: string }>;
  steps: Array<{
    id: string;
    stepName: string;
    status: string;
    activatedAt: string;
    completedAt: string;
    businessDays: number | null;
    severity: SeverityLevel | null;
    assignees: Array<{ userId: string; name: string; email: string }>;
  }>;
}

export function RequestPreviewDrawer({
  requestId,
  onClose,
}: {
  requestId: string | null;
  onClose: () => void;
}) {
  const [result, setResult] = useState<{
    requestId: string | null;
    data: PreviewPayload | null;
    error: string | null;
  }>({ requestId: null, data: null, error: null });

  const loading = Boolean(requestId) && result.requestId !== requestId;
  const data = requestId && result.requestId === requestId ? result.data : null;
  const error =
    requestId && result.requestId === requestId ? result.error : null;

  useEffect(() => {
    if (!requestId) return;
    let cancelled = false;

    fetch(
      `/api/workflow/analytics/request-preview/${encodeURIComponent(requestId)}`,
    )
      .then((res) => {
        if (!res.ok) throw new Error("Could not load request preview");
        return res.json() as Promise<PreviewPayload>;
      })
      .then((payload) => {
        if (!cancelled) setResult({ requestId, data: payload, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            requestId,
            data: null,
            error: err instanceof Error ? err.message : "Failed to load",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestId]);

  useEffect(() => {
    if (!requestId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestId, onClose]);

  if (!requestId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Request quick preview"
    >
      <div
        className="bg-background flex h-full w-full max-w-xl flex-col border-l shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-semibold">
                {data?.referenceNumber ?? "Loading..."}
              </span>
              {data ? (
                <Badge
                  variant={
                    data.status === "CLOSED"
                      ? "success"
                      : data.status === "CANCELLED"
                        ? "danger"
                        : data.status === "ON_HOLD"
                          ? "warning"
                          : "purple"
                  }
                >
                  {data.status}
                </Badge>
              ) : null}
            </div>
            {data ? (
              <p className="text-muted-foreground text-xs">{data.formName}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/workflows/requests/${requestId}`}
              className="bg-card hover:bg-muted inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium"
            >
              Full page
              <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-8 w-8 items-center justify-center rounded-md border"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="text-muted-foreground flex h-40 items-center justify-center gap-2 text-sm">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Loading request details...
            </div>
          ) : error ? (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          ) : data ? (
            <>
              {/* Requester & Dates */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Requester
                  </div>
                  <div className="mt-1 font-semibold">{data.requesterName}</div>
                  <div className="text-muted-foreground truncate">
                    {data.requesterDepartment ?? data.requesterEmail}
                  </div>
                </div>
                <div className="bg-muted/30 rounded-lg border p-3">
                  <div className="text-muted-foreground text-[11px] uppercase">
                    Submitted (Riyadh)
                  </div>
                  <div className="mt-1 font-semibold">{data.submittedAt}</div>
                  {data.closedAt ? (
                    <div className="text-muted-foreground">
                      Closed: {data.closedAt}
                    </div>
                  ) : data.holdReason ? (
                    <div className="text-amber-600 dark:text-amber-400">
                      Hold: {data.holdReason}
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Step Timeline */}
              <div className="space-y-2.5">
                <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Workflow timeline ({data.steps.length})
                </h4>
                <div className="space-y-2">
                  {data.steps.map((step) => {
                    const isActive = step.status === "ACTIVE";
                    const isCompleted = step.status === "COMPLETED";
                    return (
                      <div
                        key={step.id}
                        className={`rounded-lg border p-3 text-xs ${
                          isActive
                            ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/20"
                            : "bg-card"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold">
                            {isActive ? (
                              <Hourglass className="h-3.5 w-3.5 text-amber-500" />
                            ) : isCompleted ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Clock className="text-muted-foreground h-3.5 w-3.5" />
                            )}
                            <span>{step.stepName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {step.businessDays !== null ? (
                              <span className="text-muted-foreground tabular-nums">
                                {isActive
                                  ? formatSmartBusinessDays(step.businessDays)
                                  : formatBusinessDaysCompact(
                                      step.businessDays,
                                    )}
                              </span>
                            ) : null}
                            {step.severity ? (
                              <SeverityBadge severity={step.severity} />
                            ) : (
                              <Badge
                                variant={isCompleted ? "success" : "outline"}
                              >
                                {step.status}
                              </Badge>
                            )}
                          </div>
                        </div>

                        {step.assignees.length > 0 ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {step.assignees.map((a) => (
                              <span
                                key={a.userId}
                                className="bg-muted/60 inline-flex items-center gap-1.5 rounded-md px-2 py-1"
                              >
                                <span className="font-medium">{a.name}</span>
                                {isActive ? (
                                  <ContactActions
                                    email={a.email}
                                    subject={`Pending approval: ${data.referenceNumber} (${step.stepName})`}
                                  />
                                ) : null}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Submitted Form Fields */}
              {data.fields.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Submitted fields ({data.fields.length})
                  </h4>
                  <div className="divide-y rounded-lg border">
                    {data.fields.map((field) => (
                      <div
                        key={field.key}
                        className="grid grid-cols-[140px_1fr] gap-3 px-3 py-2 text-xs"
                      >
                        <span className="text-muted-foreground font-medium">
                          {field.label}
                        </span>
                        <span className="break-words whitespace-pre-wrap">
                          {field.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
