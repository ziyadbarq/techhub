import { format } from "date-fns";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";

import { Badge, Card, LinkButton } from "@/components/design";
import { CommentThread } from "@/components/workflows/comment-thread";
import {
  UserQuickCard,
  UserQuickList,
} from "@/components/workflows/user-quick-card";
import { WorkflowGraph } from "@/components/workflows/workflow-graph";
import { workflowLabel } from "@/components/workflows/status-label";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import {
  actionLabel,
  expectedAssignees,
  STEP_DECISION_ACTIONS,
  type StepActor,
  type StepPeople,
  type StepPeopleContext,
} from "@/lib/workflows/step-people";
import { stepName } from "@/lib/workflows/builder/graph";
import {
  canCancelRequest,
  canSeeRequest,
  getFormAccess,
} from "@/lib/workflows/request-access";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasPermission } from "@/lib/permissions/server";

import { CorrectFieldsPanel } from "./correct-fields-panel";
import { RequestActions } from "./request-actions";
import { AdminOverridePanel } from "./admin-override-panel";

export const dynamic = "force-dynamic";

function statusBadge(status: string, outcome: string | null) {
  if (status === "CLOSED") {
    return (
      <Badge tone={outcome === "SUCCESSFUL" ? "success" : "neutral"}>
        {workflowLabel(outcome ?? status)}
      </Badge>
    );
  }
  // Same readable labels as the Requests list ("In review", not IN_REVIEW).
  const tone =
    status === "CANCELLED"
      ? "danger"
      : status === "ON_HOLD"
        ? "yellow"
        : status === "DRAFT"
          ? "neutral"
          : "purple";
  return <Badge tone={tone}>{workflowLabel(status)}</Badge>;
}

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const { id } = await params;

  const userId = await getCurrentUserId();
  if (!userId) {
    redirect(`/login?from=${encodeURIComponent(`/workflows/requests/${id}`)}`);
  }

  const req = await prisma.request.findFirst({
    where: { id },
    include: {
      form: { select: { id: true, name: true } },
      formVersion: { select: { schemaJson: true, versionNumber: true } },
      workflowVersion: { select: { graphJson: true, versionNumber: true } },
      requester: { select: { id: true, name: true, email: true } },
      holdReason: { select: { key: true, label: true } },
      outcomeCode: { select: { key: true, label: true } },
    },
  });
  if (!req) notFound();

  // Visible to its requester, anyone assigned to one of its steps (finished
  // ones included), the form's people, or users with global view.
  // Redirect explicitly instead of throwing into the dashboard error boundary.
  if (!(await canSeeRequest(userId, req.id))) {
    redirect(
      `/unauthorized?required=${encodeURIComponent(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN)}&path=${encodeURIComponent(`/workflows/requests/${req.id}`)}`,
    );
  }
  const formAccess = await getFormAccess(userId, req.form.id);

  const stepInstances = await prisma.stepInstance.findMany({
    where: { requestId: req.id },
    orderBy: { createdAt: "asc" },
    include: {
      snapshots: {
        select: {
          viaDelegationChainJson: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  const fieldValuesRows = await prisma.requestFieldValue.findMany({
    where: { requestId: req.id },
    select: { fieldKey: true, valueJson: true },
  });
  const fieldValues: Record<string, unknown> = {};
  for (const row of fieldValuesRows) {
    const v = row.valueJson as { value?: unknown } | null;
    fieldValues[row.fieldKey] =
      v && typeof v === "object" && "value" in v ? v.value : v;
  }

  const orgUsers = await prisma.user.findMany({
    select: { id: true, name: true, email: true },
    orderBy: { createdAt: "asc" },
  });
  const userNameById = new Map(
    orgUsers.map((user) => [user.id, user.name?.trim() || user.email]),
  );

  const holdReasons = await prisma.holdReason.findMany({
    where: { isActive: true },
    select: { id: true, label: true },
  });

  const activeStep = stepInstances.find((s) => s.status === "ACTIVE");
  const wfGraph = req.workflowVersion.graphJson as {
    steps?: Array<{ key: string; type: string }>;
  } | null;
  const activeStepType =
    activeStep && wfGraph?.steps
      ? (wfGraph.steps.find((g) => g.key === activeStep.stepKey)?.type ?? null)
      : null;
  const isAssignee =
    activeStep?.snapshots.some((s) => s.user.id === userId) ?? false;
  const isRequester = req.requesterId === userId;
  const canOverride = await hasPermission(
    PERMISSIONS.WORKFLOWS_REQUESTS_OVERRIDE,
  );
  // What the server will allow, so the page never offers a button that fails.
  const [mayCancel, mayHold] = await Promise.all([
    canCancelRequest(userId, req),
    hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_HOLD),
  ]);

  const schema = req.formVersion.schemaJson as {
    fields: Array<{
      key: string;
      label: string;
      type: string;
      position: number;
      visibility?: "VISIBLE" | "HIDDEN" | "ADMINISTRATIVE";
      config?: Record<string, unknown>;
    }>;
  };
  const visibleFields = schema.fields.filter((f) => {
    const v = f.visibility ?? "VISIBLE";
    if (v === "HIDDEN") return false;
    if (v === "ADMINISTRATIVE")
      return canOverride || formAccess.canCorrectFields;
    // SECTION_HEADER has no value; exclude from data display
    if (f.type === "SECTION_HEADER") return false;
    return true;
  });

  // Load immutable snapshots for SYSTEM_FIELD and LOOKUP[ACCESS_SERVICES] display
  const requesterSnapshot = await prisma.requesterIdentitySnapshot.findUnique({
    where: { requestId: req.id },
  });
  const serviceSnapshots = await prisma.accessServiceRequestSnapshot.findMany({
    where: { requestId: req.id },
    include: {
      assigneeRows: {
        select: { userId: true, userName: true, userEmail: true, role: true },
      },
    },
  });
  // Map from field key to snapshotted service name
  const serviceNameByFieldKey = new Map<string, string>(
    serviceSnapshots.map((s) => [s.sourceFieldKey, s.serviceName]),
  );
  // System field display values from snapshot (not live session)
  const systemFieldSnapshotValues: Record<string, string> = {};
  if (requesterSnapshot) {
    systemFieldSnapshotValues["REQUESTER_NAME"] =
      requesterSnapshot.requesterName;
    systemFieldSnapshotValues["REQUESTER_EMAIL"] =
      requesterSnapshot.requesterEmail;
    if (requesterSnapshot.managerName) {
      systemFieldSnapshotValues["REQUESTER_MANAGER_NAME"] =
        requesterSnapshot.managerName;
    }
  }

  // Who each step is for: who acted, who it waits for, who it goes to next.
  const [decisions, roles] = await Promise.all([
    prisma.auditEntry.findMany({
      where: { requestId: req.id, action: { in: STEP_DECISION_ACTIONS } },
      orderBy: { createdAt: "asc" },
      select: {
        stepInstanceId: true,
        action: true,
        payloadJson: true,
        actor: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.role.findMany({
      select: { id: true, name: true, displayName: true },
    }),
  ]);
  const stepPeople = buildStepPeople({
    graph: req.workflowVersion.graphJson as {
      steps?: Array<{ key: string; type: string; config?: unknown }>;
    } | null,
    stepInstances,
    decisions,
    context: {
      nameOfUser: (id) => userNameById.get(id) ?? null,
      roleLabel: (id) => {
        const role = roles.find((r) => r.id === id);
        return role ? role.displayName || role.name : null;
      },
      fieldLabel: (key) => {
        const field = schema.fields.find((f) => f.key === key);
        return field ? `“${field.label}”` : `“${key}”`;
      },
      fieldValues,
      requesterId: req.requester.id,
      requesterName: req.requester.name || req.requester.email,
      managerId: requesterSnapshot?.managerUserId ?? null,
      managerName: requesterSnapshot?.managerName ?? null,
      serviceAssignees: (fieldKey, role) =>
        serviceSnapshots
          .find((snap) => snap.sourceFieldKey === fieldKey)
          ?.assigneeRows.filter((row) => row.role === role)
          .map((row) => ({
            id: row.userId,
            name: row.userName || row.userEmail,
          })) ?? [],
    },
  });

  // For REQUEST_LINK fields, resolve target request ids → reference numbers.
  const linkIds = new Set<string>();
  for (const f of visibleFields) {
    if (f.type !== "REQUEST_LINK") continue;
    const v = fieldValues[f.key];
    if (typeof v === "string" && v.length > 0) linkIds.add(v);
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
  const linkRefById = new Map<string, { ref: string; title: string }>(
    linkedRequests.map((r) => {
      const ref = r.referenceNumber ?? r.id;
      const titleRow =
        r.fieldValues.find((v) => v.fieldKey === "title") ??
        r.fieldValues.find((v) => v.fieldKey === "name") ??
        r.fieldValues.find((v) => v.fieldKey === "summary");
      const titleRaw = (titleRow?.valueJson as { value?: unknown } | null)
        ?.value;
      const title = typeof titleRaw === "string" ? titleRaw.trim() : "";
      return [r.id, { ref, title }];
    }),
  );

  // ---- What the page shows ------------------------------------------------

  const isTerminal = req.status === "CLOSED" || req.status === "CANCELLED";
  // The person who can move the request now gets the action first, at the
  // top of the page; everyone else finds hold / cancel in the side panel.
  const yourTurn =
    (!!activeStep &&
      (isAssignee || formAccess.canActOnAnyStep) &&
      req.status !== "ON_HOLD" &&
      !isTerminal) ||
    (req.status === "DRAFT" && isRequester);
  const graphSteps = (
    (
      req.workflowVersion.graphJson as {
        steps?: Array<{ key: string; name?: string; position: number }>;
      } | null
    )?.steps ?? []
  ).sort((a, b) => a.position - b.position);
  const activeIndex = activeStep
    ? graphSteps.findIndex((g) => g.key === activeStep.stepKey)
    : -1;
  const activeName = activeStep
    ? stepName({
        key: activeStep.stepKey,
        name: graphSteps.find((g) => g.key === activeStep.stepKey)?.name,
      })
    : null;
  // Answers, without the requester's own details (shown on their card).
  const answers = visibleFields
    .filter((f) => f.type !== "SYSTEM_FIELD")
    .sort((a, b) => a.position - b.position)
    .map((f) => {
      const value = fieldValues[f.key];
      const isAccessServiceLookup =
        f.type === "LOOKUP" &&
        (f.config?.dataSource as string | undefined) === "ACCESS_SERVICES";
      const serviceName = isAccessServiceLookup
        ? (serviceNameByFieldKey.get(f.key) ?? null)
        : null;
      const linkInfo =
        f.type === "REQUEST_LINK" && typeof value === "string"
          ? linkRefById.get(value)
          : undefined;
      const people =
        f.type === "USER_PICKER" && typeof value === "string"
          ? [{ id: value, name: userNameById.get(value) ?? value }]
          : f.type === "MULTI_USER_PICKER" && Array.isArray(value)
            ? value
                .filter((id): id is string => typeof id === "string" && !!id)
                .map((id) => ({ id, name: userNameById.get(id) ?? id }))
            : null;
      const empty =
        !serviceName && (isBlank(value) || (people !== null && !people.length));
      const wide =
        f.type === "LONG_TEXT" ||
        f.type === "FILE" ||
        f.type === "REPEATER" ||
        (typeof value === "string" && value.length > 60);
      let node: ReactNode;
      if (serviceName) node = serviceName;
      else if (people) node = <UserQuickList users={people} max={10} />;
      else if (f.type === "FILE") node = <FileList value={value} />;
      else if (linkInfo)
        node = (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="text-charcoal font-mono">{linkInfo.ref}</span>
            {linkInfo.title ? (
              <Badge tone="yellow">{linkInfo.title}</Badge>
            ) : null}
          </span>
        );
      else if (
        Array.isArray(value) &&
        value.every((v) => typeof v === "string")
      )
        node = (
          <span className="flex flex-wrap gap-1.5">
            {value.map((v) => (
              <span
                key={v}
                className="text-caption rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-[var(--color-ink)]"
              >
                {v}
              </span>
            ))}
          </span>
        );
      else node = renderFieldValue(value, f);
      return {
        field: f,
        node,
        empty,
        wide,
        adminOnly: (f.visibility ?? "VISIBLE") === "ADMINISTRATIVE",
      };
    });
  const answered = answers.filter((a) => !a.empty);
  const blank = answers.filter((a) => a.empty);

  const requesterName =
    systemFieldSnapshotValues.REQUESTER_NAME ||
    req.requester.name ||
    req.requester.email;
  const requesterEmail =
    systemFieldSnapshotValues.REQUESTER_EMAIL || req.requester.email;

  const actions = (
    <RequestActions
      requestId={req.id}
      formId={req.form.id}
      activeStepInstanceId={activeStep?.id ?? null}
      activeStepKey={activeStep?.stepKey ?? null}
      activeStepType={activeStepType}
      status={req.status}
      isAssignee={isAssignee}
      isRequester={isRequester}
      isFormOwner={formAccess.canActOnAnyStep}
      mayCancel={mayCancel}
      mayHold={mayHold}
      activeStepUnassigned={!!activeStep && activeStep.snapshots.length === 0}
      holdReasons={holdReasons}
      orgUsers={orgUsers}
      schema={schema as never}
      currentValues={fieldValues}
    />
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <LinkButton href="/workflows/requests" variant="ghost" size="sm">
        ← Requests
      </LinkButton>

      {/* Header: what it is, where it stands */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-caption text-stone font-mono">
            {req.referenceNumber}
          </p>
          <h1 className="text-h2 mt-1">{req.form.name}</h1>
          <p className="text-body-sm text-slate mt-1">
            {req.submittedAt
              ? `Submitted ${format(new Date(req.submittedAt), "EEE, d MMM yyyy 'at' HH:mm")}`
              : "Not submitted yet"}
            {activeName && !isTerminal ? (
              <>
                {" · Now at "}
                <span className="text-ink font-medium">{activeName}</span>
                {activeIndex >= 0
                  ? ` (step ${activeIndex + 1} of ${graphSteps.length})`
                  : null}
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {statusBadge(req.status, req.outcome)}
          {req.holdReason ? (
            <span className="text-caption text-[var(--color-yellow-dark)]">
              On hold: {req.holdReason.label}
            </span>
          ) : null}
        </div>
      </header>

      {isTerminal && (req.outcome || req.outcomeNotes) ? (
        <Card tone={req.outcome === "SUCCESSFUL" ? "white" : "yellow"}>
          <p className="text-body-sm-medium text-ink">
            {req.status === "CANCELLED" ? "Cancelled" : "Completed"}
            {req.outcome ? (
              <>
                {" — "}
                {workflowLabel(req.outcome)}
              </>
            ) : null}
            {req.outcomeCode ? (
              <span className="text-stone font-normal">
                {" · "}
                {req.outcomeCode.label}
              </span>
            ) : null}
          </p>
          {req.outcomeNotes ? (
            <p className="text-body-sm text-charcoal mt-1 whitespace-pre-wrap">
              {req.outcomeNotes}
            </p>
          ) : null}
        </Card>
      ) : null}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
        {/* Main column */}
        <div className="min-w-0 space-y-6">
          {yourTurn ? (
            <Card
              size="feature"
              className="border-blue-600/40 ring-1 ring-blue-600/20"
            >
              <h2 className="text-h4">
                {req.status === "DRAFT"
                  ? "Returned to you"
                  : isAssignee
                    ? "Waiting for you"
                    : "You can act on this step"}
              </h2>
              <p className="text-body-sm text-stone mt-1">
                {req.status === "DRAFT"
                  ? "Edit what was asked and send it again."
                  : isAssignee
                    ? `“${activeName}” is waiting for your decision.`
                    : `As the form's owner you can move “${activeName}”.`}
              </p>
              <div className="mt-4">{actions}</div>
            </Card>
          ) : null}

          <Card size="feature">
            <h2 className="text-h4">Details</h2>
            {answered.length > 0 ? (
              <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {answered.map((a) => (
                  <div
                    key={a.field.key}
                    className={a.wide ? "min-w-0 sm:col-span-2" : "min-w-0"}
                  >
                    <dt className="text-caption text-stone flex flex-wrap items-center gap-2">
                      {a.field.label}
                      {a.adminOnly ? (
                        <span className="rounded-full bg-[var(--color-yellow-light)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-yellow-dark)]">
                          Admin only
                        </span>
                      ) : null}
                    </dt>
                    <dd className="text-body-md text-ink mt-1 wrap-break-word whitespace-pre-wrap">
                      {a.node}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-body-sm text-stone mt-3">No answers.</p>
            )}
            {blank.length > 0 ? (
              <p className="text-caption text-stone mt-5 border-t border-[var(--color-hairline-soft)] pt-4">
                Left blank: {blank.map((b) => b.field.label).join(", ")}
              </p>
            ) : null}
          </Card>

          <Card size="feature">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex items-baseline gap-3">
                <h2 className="text-h4">Progress</h2>
                {activeIndex >= 0 && !isTerminal ? (
                  <p className="text-body-sm text-stone">
                    Step {activeIndex + 1} of {graphSteps.length}
                  </p>
                ) : null}
              </div>
              <Link
                href={`/workflows/requests/${req.id}/timeline`}
                className="text-caption-bold text-[var(--color-brand-blue)] hover:underline"
              >
                Full history →
              </Link>
            </div>
            <div className="mt-5">
              <WorkflowGraph
                graph={req.workflowVersion.graphJson as never}
                stepInstances={stepInstances.map((s) => ({
                  stepKey: s.stepKey,
                  status: s.status,
                  activatedAt: s.activatedAt,
                  completedAt: s.completedAt,
                }))}
                activeStepKey={activeStep?.stepKey ?? null}
                people={stepPeople}
                stepper
              />
            </div>
          </Card>

          {formAccess.canCorrectFields &&
          !["DRAFT", "CLOSED", "CANCELLED"].includes(req.status) ? (
            <CorrectFieldsPanel
              requestId={req.id}
              schema={req.formVersion.schemaJson as never}
              values={fieldValues}
              orgUsers={orgUsers}
            />
          ) : null}

          <CommentThread requestId={req.id} />

          {canOverride ? (
            <Card tone="lavender" size="feature">
              <h2 className="text-h4">Admin overrides</h2>
              <p className="text-body-sm text-charcoal/80 mt-1">
                Use only when the standard flow is stuck. Every override is
                recorded in the audit trail.
              </p>
              <div className="mt-4">
                <AdminOverridePanel
                  requestId={req.id}
                  activeStepInstanceId={activeStep?.id ?? null}
                  isTerminal={isTerminal}
                  orgUsers={orgUsers}
                  activeStepName={activeName}
                  currentAssigneeIds={
                    activeStep?.snapshots.map((s) => s.user.id) ?? []
                  }
                />
              </div>
            </Card>
          ) : null}
        </div>

        {/* Side panel: stays in view while the page scrolls. The Manage
            card (hold / cancel) comes first so its buttons are always in
            view; the details under it scroll, when taller than the screen. */}
        <aside className="mt-6 flex flex-col gap-4 lg:sticky lg:top-20 lg:mt-0 lg:max-h-[calc(100vh-6rem)]">
          {!yourTurn ? (
            <div className="shrink-0 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4 shadow-sm">
              <p className="text-body-sm-medium text-ink mb-3">Manage</p>
              {actions}
            </div>
          ) : null}
          <div className="min-h-0 space-y-4 lg:overflow-y-auto lg:overscroll-contain">
            <div className="rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4">
              <p className="text-caption text-stone">Requested by</p>
              <div className="mt-2 flex items-center gap-3">
                <span
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-ink)] text-xs font-semibold text-[var(--color-canvas)]"
                >
                  {initials(requesterName)}
                </span>
                <div className="min-w-0">
                  <p className="text-body-sm-medium text-ink truncate">
                    <UserQuickCard
                      userId={req.requester.id}
                      name={requesterName}
                    />
                  </p>
                  <p className="text-caption text-stone truncate">
                    {requesterEmail}
                  </p>
                </div>
              </div>
              {systemFieldSnapshotValues.REQUESTER_MANAGER_NAME ? (
                <p className="text-caption text-stone mt-3 border-t border-[var(--color-hairline-soft)] pt-3">
                  Line manager{" "}
                  <UserQuickCard
                    userId={requesterSnapshot?.managerUserId ?? null}
                    name={systemFieldSnapshotValues.REQUESTER_MANAGER_NAME}
                    className="text-ink font-medium"
                  />
                </p>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function isBlank(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function initials(name: string): string {
  const parts = name.split(/[\s@.]+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "?") +
    (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

/** A FILE field's attachments as download links (the route checks access). */
function FileList({ value }: { value: unknown }) {
  const files = (Array.isArray(value) ? value : []).filter(
    (item): item is { id: string; name?: string } =>
      !!item && typeof item === "object" && typeof item.id === "string",
  );
  if (files.length === 0) return <>—</>;
  return (
    <ul className="space-y-1">
      {files.map((file) => (
        <li key={file.id}>
          <a
            href={`/api/workflow/attachments/${file.id}`}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--color-brand-blue)] hover:underline"
          >
            {file.name || "Attachment"}
          </a>
        </li>
      ))}
    </ul>
  );
}

function renderFieldValue(v: unknown, field?: { type: string }): string {
  if (v === null || v === undefined) return "—";
  if (field?.type === "DATE" && typeof v === "string") {
    const d = new Date(`${v.slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? v : format(d, "EEE, d MMM yyyy");
  }
  if (field?.type === "DATETIME" && typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime())
      ? v.replace("T", " ")
      : format(d, "EEE, d MMM yyyy 'at' HH:mm");
  }
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.length === 0 ? "—" : v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Steps that wait for a person; only they get a "who" line. */
const PERSON_STEP_TYPES = new Set(["APPROVAL", "EXECUTION", "INFO_ACK"]);

/** Who each step of this request is for, by step key. */
function buildStepPeople(input: {
  graph: {
    steps?: Array<{ key: string; type: string; config?: unknown }>;
  } | null;
  stepInstances: Array<{
    id: string;
    stepKey: string;
    status: string;
    snapshots: Array<{
      viaDelegationChainJson?: unknown;
      user: { id: string; name: string | null; email: string };
    }>;
  }>;
  decisions: Array<{
    stepInstanceId: string | null;
    action: string;
    payloadJson: unknown;
    actor: { id: string; name: string | null; email: string } | null;
  }>;
  context: StepPeopleContext;
}): Record<string, StepPeople> {
  const people: Record<string, StepPeople> = {};
  // The latest run of each step: a rejected request runs steps again.
  const latest = new Map(input.stepInstances.map((s) => [s.stepKey, s]));

  for (const step of input.graph?.steps ?? []) {
    if (!PERSON_STEP_TYPES.has(step.type)) continue;
    const instance = latest.get(step.key);
    if (!instance) {
      const assignees = (step.config as { assignees?: unknown } | undefined)
        ?.assignees;
      people[step.key] = {
        state: "upcoming",
        expected: expectedAssignees(assignees, input.context),
      };
      continue;
    }
    const assigned = instance.snapshots.map((s) => {
      const chain = Array.isArray(s.viaDelegationChainJson)
        ? s.viaDelegationChainJson.filter(
            (id): id is string => typeof id === "string" && !!id,
          )
        : [];
      const originalId =
        chain.length > 1 && chain[0] !== s.user.id ? chain[0] : null;
      return {
        id: s.user.id,
        name: s.user.name || s.user.email,
        delegatedFrom: originalId
          ? {
              id: originalId,
              name: input.context.nameOfUser(originalId) ?? originalId,
            }
          : null,
      };
    });
    if (instance.status === "ACTIVE" || instance.status === "PENDING") {
      people[step.key] = { state: "waiting", assigned };
      continue;
    }
    const actors: StepActor[] = input.decisions
      .filter((d) => d.stepInstanceId === instance.id && d.actor)
      .map((d) => ({
        id: d.actor!.id,
        name: d.actor!.name || d.actor!.email,
        action: actionLabel(d.action) ?? "Acted",
        asFormOwner:
          (d.payloadJson as { actingAs?: unknown } | null)?.actingAs ===
          "FORM_OWNER",
      }));
    people[step.key] = { state: "done", actors, assigned };
  }
  return people;
}
