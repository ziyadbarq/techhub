import { notFound, redirect } from "next/navigation";

import { Badge, Card, LinkButton } from "@/components/design";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { canSeeRequest } from "@/lib/workflows/request-access";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

export const dynamic = "force-dynamic";

interface FieldDef {
  key: string;
  label: string;
  type: string;
  config?: { targetFormName?: string; dataSource?: string };
}

export default async function TimelinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");

  const { id } = await params;

  const req = await prisma.request.findFirst({
    where: { id },
    select: {
      id: true,
      referenceNumber: true,
      requesterId: true,
      form: { select: { name: true } },
      formVersion: { select: { schemaJson: true } },
    },
  });
  if (!req) notFound();

  // Same rule as the request page: requester, step assignees (past ones
  // too), the form's people, or global view.
  if (!(await canSeeRequest(userId, req.id))) {
    redirect(
      `/unauthorized?required=${encodeURIComponent(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN)}&path=${encodeURIComponent(`/workflows/requests/${req.id}/timeline`)}`,
    );
  }

  const auditEntries = await prisma.auditEntry.findMany({
    where: { requestId: req.id },
    orderBy: { createdAt: "asc" },
    include: { actor: { select: { name: true, email: true } } },
  });

  const fieldHistory = await prisma.fieldHistoryEntry.findMany({
    where: { requestId: req.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      fieldKey: true,
      valueJson: true,
      auditEntryId: true,
      createdAt: true,
    },
  });

  const schema = req.formVersion.schemaJson as { fields?: FieldDef[] } | null;
  const fieldByKey = new Map<string, FieldDef>();
  for (const f of schema?.fields ?? []) fieldByKey.set(f.key, f);

  // LOOKUP[ACCESS_SERVICES] stores the catalog id; show the snapshotted name
  // (same source as the request detail page) instead of the raw cuid.
  const serviceSnapshots = await prisma.accessServiceRequestSnapshot.findMany({
    where: { requestId: req.id },
    select: {
      sourceFieldKey: true,
      accessServiceId: true,
      serviceName: true,
    },
  });
  const serviceNameByFieldKey = new Map(
    serviceSnapshots.map((s) => [s.sourceFieldKey, s.serviceName]),
  );
  const serviceNameById = new Map(
    serviceSnapshots.map((s) => [s.accessServiceId, s.serviceName]),
  );

  const linkIds = new Set<string>();
  const unresolvedServiceIds = new Set<string>();
  const noteServiceId = (value: unknown) => {
    if (typeof value === "string" && value && !serviceNameById.has(value)) {
      unresolvedServiceIds.add(value);
    }
  };
  for (const h of fieldHistory) {
    const def = fieldByKey.get(h.fieldKey);
    const value = (h.valueJson as { value?: unknown } | null)?.value;
    if (def?.type === "REQUEST_LINK") {
      if (typeof value === "string" && value.length > 0) linkIds.add(value);
      continue;
    }
    if (isAccessServicesLookup(def)) noteServiceId(value);
  }
  for (const entry of auditEntries) {
    const previous =
      entry.payloadJson && typeof entry.payloadJson === "object"
        ? (entry.payloadJson as { previous?: Record<string, unknown> }).previous
        : undefined;
    if (!previous) continue;
    for (const [fieldKey, previousValue] of Object.entries(previous)) {
      if (isAccessServicesLookup(fieldByKey.get(fieldKey))) {
        noteServiceId(previousValue);
      }
    }
  }
  if (unresolvedServiceIds.size > 0) {
    const rows = await prisma.accessService.findMany({
      where: { id: { in: Array.from(unresolvedServiceIds) } },
      select: { id: true, name: true },
    });
    for (const row of rows) serviceNameById.set(row.id, row.name);
  }
  const linkedRequests =
    linkIds.size > 0
      ? await prisma.request.findMany({
          where: {
            id: { in: Array.from(linkIds) },
          },
          select: {
            id: true,
            referenceNumber: true,
            fieldValues: {
              where: { fieldKey: { in: ["title", "name", "summary"] } },
              select: { fieldKey: true, valueJson: true },
            },
          },
        })
      : [];
  const linkRefById = new Map(
    linkedRequests.map((r) => {
      const ref = r.referenceNumber ?? r.id;
      const titleRow =
        r.fieldValues.find((v) => v.fieldKey === "title") ??
        r.fieldValues.find((v) => v.fieldKey === "name") ??
        r.fieldValues.find((v) => v.fieldKey === "summary");
      const titleRaw = (titleRow?.valueJson as { value?: unknown } | null)
        ?.value;
      const title = typeof titleRaw === "string" ? titleRaw.trim() : "";
      return [r.id, title ? `${ref} · ${title}` : ref];
    }),
  );

  const historyByAudit = new Map<string, typeof fieldHistory>();
  for (const h of fieldHistory) {
    const arr = historyByAudit.get(h.auditEntryId) ?? [];
    arr.push(h);
    historyByAudit.set(h.auditEntryId, arr);
  }

  return (
    <div className="space-y-6">
      <LinkButton
        href={`/workflows/requests/${req.id}`}
        variant="ghost"
        size="sm"
      >
        ← Back to request
      </LinkButton>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <span className="text-caption text-stone font-mono">
            {req.referenceNumber}
          </span>
          <h1 className="text-h2">Timeline</h1>
          <p className="text-subtitle text-slate">{req.form.name}</p>
        </div>
        <a
          href={`/api/workflow/requests/${req.id}/timeline/export`}
          className="text-body-sm-medium text-charcoal inline-flex items-center gap-2 rounded-md border border-[var(--color-hairline)] px-3 py-1.5 transition hover:bg-[var(--color-surface-soft)]"
          download
        >
          Export CSV
        </a>
      </header>

      <Card>
        <ol className="relative space-y-5 border-l-2 border-[var(--color-hairline)] pl-6">
          {auditEntries.map((e) => {
            const fh = historyByAudit.get(e.id) ?? [];
            const action = formatAction(e.action);
            const tone = toneFor(e.action);
            const summary = summarisePayload(
              e.action,
              e.payloadJson,
              fh.length,
            );
            return (
              <li key={e.id} className="relative">
                <span
                  aria-hidden
                  className={`absolute -left-8.25 mt-1 block h-3 w-3 rounded-full ring-4 ring-[var(--color-canvas)] ${tone.dot}`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body-md-medium text-ink">{action}</p>
                  {summary ? (
                    <Badge tone={tone.badge as never}>{summary}</Badge>
                  ) : null}
                </div>
                <p className="text-caption text-stone mt-0.5">
                  {e.actor
                    ? e.actor.name || e.actor.email
                    : e.actorSystem || "system"}
                  {actingAsLabel(e.payloadJson) ? (
                    <>
                      {" "}
                      <Badge tone="yellow">
                        {actingAsLabel(e.payloadJson)}
                      </Badge>
                    </>
                  ) : null}{" "}
                  · {new Date(e.createdAt).toLocaleString()}
                </p>

                {fh.length > 0 ? (
                  <ul className="text-body-sm text-slate mt-2 space-y-1">
                    {fh.map((h) => {
                      const def = fieldByKey.get(h.fieldKey);
                      const rawValue = (h.valueJson as { value?: unknown })
                        ?.value;
                      const display = renderValue(rawValue, def, {
                        linkRefs: linkRefById,
                        serviceNameByFieldKey,
                        serviceNameById,
                        fieldKey: h.fieldKey,
                      });
                      return (
                        <li key={h.id} className="flex flex-wrap gap-x-2">
                          <span className="text-charcoal font-medium">
                            {def?.label ?? h.fieldKey}
                          </span>
                          <span className="text-stone">·</span>
                          <span className="text-ink wrap-break-word">
                            {display}
                          </span>
                          {previousOf(e.payloadJson, h.fieldKey) ? (
                            <span className="text-stone wrap-break-word">
                              (was{" "}
                              {renderValue(
                                previousOf(e.payloadJson, h.fieldKey)!.value,
                                def,
                                {
                                  linkRefs: linkRefById,
                                  serviceNameByFieldKey,
                                  serviceNameById,
                                  fieldKey: h.fieldKey,
                                },
                              )}
                              )
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
          {auditEntries.length === 0 ? (
            <li className="text-body-sm text-stone">
              No timeline entries yet.
            </li>
          ) : null}
        </ol>
      </Card>
    </div>
  );
}

function formatAction(action: string): string {
  const map: Record<string, string> = {
    "request.submit": "Request submitted",
    "request.resubmit": "Request resubmitted",
    "request.cancel": "Request cancelled",
    "request.close": "Request closed",
    "request.hold": "Placed on hold",
    "request.resume": "Resumed from hold",
    "request.return_to_draft_after_reject": "Returned for correction",
    "request.override_outcome": "Outcome overridden by admin",
    "request.fields_corrected": "Fields corrected",
    "step.activate": "Step activated",
    "step.unassigned":
      "No one assigned — waits for the form's owner or an admin",
    "step.advance": "Step completed",
    "step.reject": "Step rejected",
    "step.reassign": "Step reassigned",
    "step.force_advance": "Force-advanced by admin",
    "step.action": "Action taken",
    "step.sla_escalation": "SLA escalation fired",
  };
  return (
    map[action] ??
    action
      .split(".")
      .map((s) => s.replace(/_/g, " "))
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" — ")
  );
}

function toneFor(action: string): {
  dot: string;
  badge: "success" | "neutral" | "yellow" | "danger" | "purple";
} {
  if (action === "request.submit")
    return { dot: "bg-[var(--color-brand-yellow)]", badge: "yellow" };
  if (action === "step.unassigned")
    return { dot: "bg-[var(--color-brand-yellow-deep)]", badge: "yellow" };
  if (action === "request.close")
    return { dot: "bg-[var(--color-success-accent)]", badge: "success" };
  if (action === "request.cancel")
    return { dot: "bg-[var(--color-brand-coral)]", badge: "danger" };
  if (action.startsWith("step.reject"))
    return { dot: "bg-[var(--color-brand-coral)]", badge: "danger" };
  if (action === "step.advance")
    return { dot: "bg-[var(--color-success-accent)]", badge: "success" };
  if (action === "request.hold")
    return { dot: "bg-[var(--color-brand-yellow-deep)]", badge: "yellow" };
  if (action === "request.resume")
    return { dot: "bg-[var(--color-brand-teal)]", badge: "neutral" };
  if (action === "step.activate")
    return { dot: "bg-[var(--color-brand-blue)]", badge: "purple" };
  return { dot: "bg-[var(--color-stone)]", badge: "neutral" };
}

function summarisePayload(
  action: string,
  payload: unknown,
  fieldCount: number,
): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as Record<string, unknown>;
  if (
    (action === "step.activate" || action === "step.unassigned") &&
    typeof p.stepKey === "string"
  ) {
    return `${humanizeIdentifier(p.stepKey)}${p.stepType ? ` · ${humanizeIdentifier(String(p.stepType))}` : ""}`;
  }
  if (
    (action === "request.close" || action === "request.cancel") &&
    typeof p.outcome === "string"
  ) {
    return p.outcome;
  }
  if (action === "step.sla_escalation") {
    return summariseSlaEscalation(p);
  }
  if (action === "request.submit" && fieldCount > 0) {
    return `${fieldCount} field${fieldCount === 1 ? "" : "s"}`;
  }
  return "";
}

function summariseSlaEscalation(payload: Record<string, unknown>): string {
  const kind =
    typeof payload.actionKind === "string"
      ? payload.actionKind.toUpperCase()
      : "";
  const thresholdMinutes =
    typeof payload.thresholdMinutes === "number"
      ? payload.thresholdMinutes
      : null;
  const after =
    thresholdMinutes != null ? ` after ${formatDuration(thresholdMinutes)}` : "";

  if (kind === "REMINDER") return `Reminder${after}`;
  if (kind === "ESCALATE" || kind === "ESCALATION") return `Escalation${after}`;
  if (kind) return `${humanizeIdentifier(kind)}${after}`;
  return after ? `Notice${after}` : "";
}

function formatDuration(minutes: number): string {
  if (minutes % (60 * 24) === 0) {
    const days = minutes / (60 * 24);
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function humanizeIdentifier(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** "as form owner" / "as form manager" when the entry was made in that role. */
function actingAsLabel(payload: unknown): string | null {
  const actingAs =
    payload && typeof payload === "object"
      ? (payload as { actingAs?: unknown }).actingAs
      : null;
  if (actingAs === "FORM_OWNER") return "as form owner";
  if (actingAs === "FORM_MANAGER") return "as form manager";
  return null;
}

/** A corrected field's value before the correction, if the entry has one. */
function previousOf(
  payload: unknown,
  fieldKey: string,
): { value: unknown } | null {
  const previous =
    payload && typeof payload === "object"
      ? (payload as { previous?: Record<string, unknown> }).previous
      : undefined;
  if (!previous || !(fieldKey in previous)) return null;
  return { value: previous[fieldKey] };
}

function isAccessServicesLookup(def: FieldDef | undefined): boolean {
  return (
    def?.type === "LOOKUP" && def.config?.dataSource === "ACCESS_SERVICES"
  );
}

function renderValue(
  v: unknown,
  def: FieldDef | undefined,
  ctx: {
    linkRefs: Map<string, string>;
    serviceNameByFieldKey: Map<string, string>;
    serviceNameById: Map<string, string>;
    fieldKey: string;
  },
): string {
  if (v === null || v === undefined) return "—";
  if (def?.type === "REQUEST_LINK" && typeof v === "string") {
    const ref = ctx.linkRefs.get(v);
    return ref ?? v;
  }
  if (isAccessServicesLookup(def) && typeof v === "string") {
    // Prefer id → name so corrected "previous" values stay accurate.
    return (
      ctx.serviceNameById.get(v) ??
      ctx.serviceNameByFieldKey.get(ctx.fieldKey) ??
      v
    );
  }
  if (def?.type === "USER_PICKER" && typeof v === "string") {
    return v.slice(0, 12);
  }
  if (def?.type === "DATE" && typeof v === "string") return v;
  if (def?.type === "DATETIME" && typeof v === "string")
    return v.replace("T", " ");
  if (def?.type === "CHECKBOX") return v === true ? "Yes" : "No";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
