import { format } from "date-fns";
import {
  Ban,
  Bell,
  Check,
  Circle,
  Clock,
  Flag,
  Link2,
  Pause,
  PencilLine,
  Play,
  Send,
  SkipForward,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";

import { Badge, Card, LinkButton } from "@/components/design";
import {
  UserQuickCard,
  UserQuickList,
} from "@/components/workflows/user-quick-card";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { canSeeRequest } from "@/lib/workflows/request-access";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { buildRequestTimeline } from "@/lib/workflows/timeline-context";
import {
  formatDuration,
  riyadhDay,
  riyadhShortDay,
  riyadhTime,
  type TimelineIcon,
  type TimelineItem,
  type TimelineTone,
} from "@/lib/workflows/timeline";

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
      workflowVersion: { select: { graphJson: true } },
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
    include: { actor: { select: { id: true, name: true, email: true } } },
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

  // People named in person fields, before and after a correction.
  const pickerUserIds = new Set<string>();
  for (const h of fieldHistory)
    if (fieldByKey.get(h.fieldKey)?.type === "USER_PICKER")
      for (const u of asIds((h.valueJson as { value?: unknown })?.value))
        pickerUserIds.add(u);
  for (const e of auditEntries) {
    const previous = (e.payloadJson as { previous?: Record<string, unknown> })
      ?.previous;
    for (const [key, value] of Object.entries(previous ?? {}))
      if (fieldByKey.get(key)?.type === "USER_PICKER")
        for (const u of asIds(value)) pickerUserIds.add(u);
  }

  const { items, userName } = await buildRequestTimeline({
    requestId: req.id,
    graphJson: req.workflowVersion.graphJson,
    entries: auditEntries,
    extraUserIds: pickerUserIds,
  });
  const payloadById = new Map(auditEntries.map((e) => [e.id, e.payloadJson]));
  const valueCtx: ValueCtx = {
    linkRefs: linkRefById,
    serviceNameByFieldKey,
    serviceNameById,
    userName,
  };

  // One heading per day; entries keep their order inside it.
  const days: Array<{ label: string; items: TimelineItem[] }> = [];
  for (const item of items) {
    const label = riyadhDay(item.at);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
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

      <Card className="p-5 sm:p-6">
        {items.length === 0 ? (
          <p className="text-body-sm text-stone">Nothing has happened yet.</p>
        ) : (
          <div className="space-y-8">
            {days.map((day) => (
              <section key={day.label}>
                <h2 className="text-caption text-stone mb-4 font-medium">
                  {day.label}
                </h2>
                <ol>
                  {day.items.map((item, index) => (
                    <TimelineRow
                      key={item.id}
                      item={item}
                      last={index === day.items.length - 1}
                    >
                      {item.showsAnswers ? (
                        <Answers
                          history={historyByAudit.get(item.id) ?? []}
                          payload={payloadById.get(item.id)}
                          fieldByKey={fieldByKey}
                          ctx={valueCtx}
                        />
                      ) : null}
                    </TimelineRow>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

const ICONS: Record<TimelineIcon, LucideIcon> = {
  send: Send,
  clock: Clock,
  check: Check,
  x: X,
  user: UserRound,
  skip: SkipForward,
  pause: Pause,
  play: Play,
  ban: Ban,
  flag: Flag,
  pencil: PencilLine,
  bell: Bell,
  link: Link2,
  dot: Circle,
};

const TONES: Record<
  TimelineTone,
  {
    icon: string;
    badge: "yellow" | "purple" | "success" | "danger" | "teal" | "neutral";
  }
> = {
  submit: {
    icon: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-200",
    badge: "yellow",
  },
  waiting: {
    icon: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-200",
    badge: "teal",
  },
  approved: {
    icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200",
    badge: "success",
  },
  done: {
    icon: "bg-emerald-600 text-white dark:bg-emerald-500",
    badge: "success",
  },
  rejected: {
    icon: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200",
    badge: "danger",
  },
  warning: {
    icon: "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-200",
    badge: "yellow",
  },
  admin: {
    icon: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-200",
    badge: "purple",
  },
  neutral: {
    icon: "bg-[var(--color-surface-soft)] text-[var(--color-slate)]",
    badge: "neutral",
  },
};

function TimelineRow({
  item,
  last,
  children,
}: {
  item: TimelineItem;
  last: boolean;
  children?: ReactNode;
}) {
  const Icon = ICONS[item.icon];
  const tone = TONES[item.tone];
  const hasWho = Boolean(item.by || item.via);
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last ? (
        <span
          aria-hidden
          className="absolute top-9 bottom-1 left-[15px] w-px bg-[var(--color-hairline)]"
        />
      ) : null}
      <span
        aria-hidden
        className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone.icon}`}
      >
        <Icon className="h-4 w-4" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-body-md text-ink">
            <span className="font-medium">{item.title}</span>
            {item.step ? (
              <span className="text-slate"> · {item.step}</span>
            ) : null}
            {item.badge ? (
              <Badge tone={tone.badge} className="ml-2 align-middle">
                {item.badge}
              </Badge>
            ) : null}
          </p>
          <time
            dateTime={item.at.toISOString()}
            className="text-caption text-stone shrink-0 tabular-nums"
            title={`${riyadhShortDay(item.at)}, ${riyadhTime(item.at, true)} (Riyadh time)`}
          >
            {riyadhTime(item.at)}
          </time>
        </div>
        {hasWho || item.waitedMs != null ? (
          <p className="text-caption text-stone mt-0.5">
            {item.by ? (
              <UserQuickCard
                userId={item.byUserId}
                name={item.by}
                className="text-charcoal"
              />
            ) : null}
            {item.by && item.via ? " · " : ""}
            {item.via}
            {hasWho && item.waitedMs != null ? " · " : ""}
            {item.waitedMs != null
              ? `after ${formatDuration(item.waitedMs / 60000)} waiting`
              : ""}
          </p>
        ) : null}
        {item.lines.map((line) => (
          <p key={line} className="text-body-sm text-slate mt-1.5">
            {line}
          </p>
        ))}
        {item.quote ? (
          <blockquote className="text-body-sm text-charcoal mt-2 rounded-md border-l-2 border-[var(--color-hairline-strong)] bg-[var(--color-surface-soft)] px-3 py-2">
            <span className="text-caption text-stone block">
              {item.quote.label}
            </span>
            <span className="wrap-break-word whitespace-pre-line">
              {item.quote.text}
            </span>
          </blockquote>
        ) : null}
        {children}
      </div>
    </li>
  );
}

interface ValueCtx {
  linkRefs: Map<string, string>;
  serviceNameByFieldKey: Map<string, string>;
  serviceNameById: Map<string, string>;
  userName: Map<string, string>;
}

/** The answers saved with an entry, as label → value (old value struck). */
function Answers({
  history,
  payload,
  fieldByKey,
  ctx,
}: {
  history: Array<{ id: string; fieldKey: string; valueJson: unknown }>;
  payload: unknown;
  fieldByKey: Map<string, FieldDef>;
  ctx: ValueCtx;
}) {
  if (history.length === 0) return null;
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-2 rounded-lg border border-[var(--color-hairline-soft)] px-4 py-3 sm:grid-cols-[minmax(8rem,14rem)_1fr]">
      {history.map((h) => {
        const def = fieldByKey.get(h.fieldKey);
        const value = (h.valueJson as { value?: unknown } | null)?.value;
        const before = previousOf(payload, h.fieldKey);
        return (
          <div key={h.id} className="contents">
            <dt className="text-caption text-stone sm:pt-0.5">
              {def?.label ?? "Answer"}
            </dt>
            <dd className="text-body-sm text-ink wrap-break-word">
              {before ? (
                <>
                  <span className="text-stone line-through">
                    {renderValue(before.value, def, h.fieldKey, ctx)}
                  </span>{" "}
                  <span className="text-stone">→</span>{" "}
                </>
              ) : null}
              {renderValue(value, def, h.fieldKey, ctx)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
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
  return def?.type === "LOOKUP" && def.config?.dataSource === "ACCESS_SERVICES";
}

function asIds(value: unknown): string[] {
  if (Array.isArray(value))
    return value.filter((v): v is string => typeof v === "string" && !!v);
  return typeof value === "string" && value ? [value] : [];
}

function renderValue(
  v: unknown,
  def: FieldDef | undefined,
  fieldKey: string,
  ctx: ValueCtx,
): ReactNode {
  if (
    v === null ||
    v === undefined ||
    v === "" ||
    (Array.isArray(v) && v.length === 0)
  )
    return <span className="text-stone">Empty</span>;
  if (def?.type === "REQUEST_LINK" && typeof v === "string") {
    return ctx.linkRefs.get(v) ?? "A linked request";
  }
  if (isAccessServicesLookup(def) && typeof v === "string") {
    // Prefer id → name so corrected "previous" values stay accurate.
    return (
      ctx.serviceNameById.get(v) ??
      ctx.serviceNameByFieldKey.get(fieldKey) ??
      "A removed service"
    );
  }
  if (def?.type === "USER_PICKER" || def?.type === "MULTI_USER_PICKER") {
    const refs = asIds(v).map((id) => ({
      id: ctx.userName.has(id) ? id : null,
      name: ctx.userName.get(id) ?? "A removed user",
    }));
    return <UserQuickList users={refs} max={10} />;
  }
  if (def?.type === "FILE" && Array.isArray(v)) {
    const files = v.filter(
      (f): f is { id: string; name?: string } =>
        !!f && typeof f === "object" && typeof f.id === "string",
    );
    return (
      <span className="flex flex-wrap gap-x-3 gap-y-1">
        {files.map((f) => (
          <a
            key={f.id}
            href={`/api/workflow/attachments/${f.id}`}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--color-brand-blue)] hover:underline"
          >
            {f.name || "Attachment"}
          </a>
        ))}
      </span>
    );
  }
  if (def?.type === "DATE" && typeof v === "string") {
    const d = new Date(`${v.slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? v : format(d, "EEE, d MMM yyyy");
  }
  if (def?.type === "DATETIME" && typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime())
      ? v.replace("T", " ")
      : `${riyadhShortDay(d)} at ${riyadhTime(d)}`;
  }
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v))
    return v.map((x) => (typeof x === "string" ? x : String(x))).join(", ");
  if (typeof v === "object") return "Saved";
  return String(v);
}
