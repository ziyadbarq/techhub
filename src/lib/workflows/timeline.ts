/**
 * Turns a request's audit entries into plain sentences for the timeline
 * page and its CSV export: step names instead of keys, people's names
 * instead of ids, and words instead of enum values.
 */
import { workflowLabel } from "@/components/workflows/status-label";

/** Timeline times are shown in Riyadh time, whatever the server's zone. */
export const TIMELINE_TIME_ZONE = "Asia/Riyadh";

function zoned(date: Date, options: Intl.DateTimeFormatOptions) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMELINE_TIME_ZONE,
    hourCycle: "h23",
    ...options,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return get;
}

/** "Tuesday, 17 November 2026" in Riyadh. */
export function riyadhDay(date: Date): string {
  const get = zoned(date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${get("weekday")}, ${get("day")} ${get("month")} ${get("year")}`;
}

/** "Tue, 17 Nov 2026" in Riyadh. */
export function riyadhShortDay(date: Date): string {
  const get = zoned(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${get("weekday")}, ${get("day")} ${get("month")} ${get("year")}`;
}

/** "2026-11-17" in Riyadh. */
export function riyadhDate(date: Date): string {
  const get = zoned(date, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** "15:45" (or "15:45:18" with seconds) in Riyadh. */
export function riyadhTime(date: Date, withSeconds = false): string {
  const get = zoned(date, {
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
  });
  return [
    get("hour"),
    get("minute"),
    ...(withSeconds ? [get("second")] : []),
  ].join(":");
}

export interface TimelineAuditEntry {
  id: string;
  action: string;
  createdAt: Date;
  stepInstanceId: string | null;
  actorId?: string | null;
  actorName: string | null;
  actorSystem: string | null;
  payload: unknown;
}

export interface TimelineContext {
  /** The step's name as the workflow shows it, by step instance id. */
  stepNameOf: (stepInstanceId: string | null) => string | null;
  /** A step key from a payload, as a name. */
  stepNameOfKey: (stepKey: string) => string;
  userName: (userId: string) => string | null;
  holdReason: (id: string) => string | null;
  outcomeCode: (id: string) => string | null;
  /** Current assignees of a step instance (user ids). */
  assigneesOf: (stepInstanceId: string) => string[];
}

export type TimelineTone =
  | "submit"
  | "waiting"
  | "approved"
  | "rejected"
  | "done"
  | "warning"
  | "admin"
  | "neutral";

export type TimelineIcon =
  | "send"
  | "clock"
  | "check"
  | "x"
  | "user"
  | "skip"
  | "pause"
  | "play"
  | "ban"
  | "flag"
  | "pencil"
  | "bell"
  | "link"
  | "dot";

export interface TimelineItem {
  id: string;
  at: Date;
  /** What happened: "Approved", "Submitted the request". */
  title: string;
  /** The step it happened on, when there is one. */
  step: string | null;
  /** Who did it; null when TechHub did it on its own. */
  by: string | null;
  byUserId?: string | null;
  /** How: "by email", "as form owner", "automatically". */
  via: string | null;
  /** Short facts under the title, each a full sentence. */
  lines: string[];
  /** Words someone wrote (a comment or a reason). */
  quote: { label: string; text: string } | null;
  /** A short status word, e.g. the outcome. */
  badge: string | null;
  /** How long the step waited before this decision, in ms. */
  waitedMs: number | null;
  tone: TimelineTone;
  icon: TimelineIcon;
  /** The audit entry carries changed answers to show under it. */
  showsAnswers: boolean;
}

const DECISIONS: Record<
  string,
  { title: string; tone: TimelineTone; icon: TimelineIcon }
> = {
  "step.approve": { title: "Approved", tone: "approved", icon: "check" },
  "step.reject": { title: "Rejected", tone: "rejected", icon: "x" },
  "step.complete": { title: "Marked done", tone: "approved", icon: "check" },
  "step.acknowledge": {
    title: "Acknowledged",
    tone: "approved",
    icon: "check",
  },
};

const SYSTEM_ACTORS: Record<string, string> = {
  email_action_token: "by email",
  sla_escalation: "automatically",
  schedule_tick: "automatically",
  wait_for_event: "automatically",
};

const SKIP_REASONS: Record<string, string> = {
  SERVICE_DOES_NOT_REQUIRE_MANAGER_APPROVAL:
    "The chosen service doesn't need the manager's approval.",
};

/** Same-moment entries in the order they make sense to read. */
function rank(action: string): number {
  if (action === "request.submit" || action === "request.resubmit") return 0;
  if (action === "step.skip") return 2;
  if (action === "step.activate") return 3;
  if (action === "step.unassigned") return 4;
  if (action === "request.close") return 5;
  return 1;
}

export function sortTimelineEntries<T extends TimelineAuditEntry>(
  entries: readonly T[],
): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        a.entry.createdAt.getTime() - b.entry.createdAt.getTime() ||
        rank(a.entry.action) - rank(b.entry.action) ||
        a.index - b.index,
    )
    .map(({ entry }) => entry);
}

function obj(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === "object"
    ? (payload as Record<string, unknown>)
    : {};
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function ids(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return "less than a minute";
  if (minutes % (60 * 24) === 0) return plural(minutes / (60 * 24), "day");
  if (minutes < 60) return plural(Math.round(minutes), "minute");
  if (minutes < 60 * 24) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h} h ${m} min` : plural(h, "hour");
  }
  const d = Math.floor(minutes / (60 * 24));
  const h = Math.round((minutes % (60 * 24)) / 60);
  return h ? `${plural(d, "day")} ${plural(h, "hour")}` : plural(d, "day");
}

export function outcomeLabel(outcome: string): string {
  if (outcome === "SUCCESSFUL") return "Done";
  if (outcome === "SUCCESSFUL_WITH_ISSUES") return "Done with issues";
  if (outcome === "UNSUCCESSFUL") return "Not done";
  return workflowLabel(outcome);
}

/**
 * Who each step was with when it started. Reassigning now replaces the
 * people (its entry lists who it was taken from); older reassignments only
 * added someone, so they're taken off the current list instead.
 */
function startingAssignees(
  stepInstanceId: string,
  entries: readonly TimelineAuditEntry[],
  ctx: TimelineContext,
): string[] {
  const reassigns = entries.filter(
    (e) => e.action === "step.reassign" && e.stepInstanceId === stepInstanceId,
  );
  const first = reassigns[0];
  if (first && Array.isArray(obj(first.payload).fromUserIds)) {
    const p = obj(first.payload);
    const from = ids(p.fromUserIds);
    const to = str(p.toUserId);
    // The new person may have been on the step already.
    return p.toWasAssigned === true && to ? [...from, to] : from;
  }
  const added = new Set(
    reassigns.map((e) => str(obj(e.payload).toUserId)).filter(Boolean),
  );
  return ctx.assigneesOf(stepInstanceId).filter((id) => !added.has(id));
}

export function describeTimeline(
  rawEntries: readonly TimelineAuditEntry[],
  ctx: TimelineContext,
): TimelineItem[] {
  const entries = sortTimelineEntries(rawEntries);
  const startedAt = new Map<string, Date>();
  const unassigned = new Set(
    entries
      .filter((e) => e.action === "step.unassigned" && e.stepInstanceId)
      .map((e) => e.stepInstanceId!),
  );
  const items: TimelineItem[] = [];

  for (const e of entries) {
    const p = obj(e.payload);
    const step =
      ctx.stepNameOf(e.stepInstanceId) ??
      (str(p.stepKey) ? ctx.stepNameOfKey(str(p.stepKey)!) : null);
    const actingAs =
      p.actingAs === "FORM_OWNER"
        ? "as form owner"
        : p.actingAs === "FORM_MANAGER"
          ? "as form manager"
          : null;
    const systemVia = e.actorSystem
      ? (SYSTEM_ACTORS[e.actorSystem] ?? "automatically")
      : null;
    const base: TimelineItem = {
      id: e.id,
      at: e.createdAt,
      title: "Updated the request",
      step,
      by: e.actorName,
      byUserId: e.actorId ?? null,
      via: actingAs ?? systemVia,
      lines: [],
      quote: null,
      badge: null,
      waitedMs: null,
      tone: "neutral",
      icon: "dot",
      showsAnswers: false,
    };
    const name = (id: string) => ctx.userName(id) ?? "a removed user";

    const decision = DECISIONS[e.action];
    if (decision) {
      const since = e.stepInstanceId ? startedAt.get(e.stepInstanceId) : null;
      const comment = str(p.comment) ?? str(p.reason);
      items.push({
        ...base,
        ...decision,
        quote: comment
          ? {
              label: e.action === "step.reject" ? "Reason" : "Comment",
              text: comment,
            }
          : null,
        waitedMs: since ? e.createdAt.getTime() - since.getTime() : null,
        showsAnswers: true,
      });
      continue;
    }

    switch (e.action) {
      case "request.submit":
        items.push({
          ...base,
          title: "Submitted the request",
          step: null,
          tone: "submit",
          icon: "send",
          showsAnswers: true,
        });
        break;
      case "request.resubmit":
        items.push({
          ...base,
          title: "Sent the request again with changes",
          step: null,
          tone: "submit",
          icon: "send",
          showsAnswers: true,
        });
        break;
      case "request.return_to_draft_after_reject": {
        const comment = str(p.comment);
        items.push({
          ...base,
          title: "Returned to the requester to fix",
          step: null,
          tone: "warning",
          icon: "pencil",
          quote: comment ? { label: "Comment", text: comment } : null,
        });
        break;
      }
      case "request.fields_corrected": {
        const n = ids(p.fieldKeys).length;
        items.push({
          ...base,
          title: n ? `Corrected ${plural(n, "answer")}` : "Corrected answers",
          step: null,
          tone: "admin",
          icon: "pencil",
          showsAnswers: true,
        });
        break;
      }
      case "step.activate": {
        if (e.stepInstanceId) startedAt.set(e.stepInstanceId, e.createdAt);
        const people = e.stepInstanceId
          ? startingAssignees(e.stepInstanceId, entries, ctx).map(name)
          : [];
        const lines: string[] = [];
        if (people.length) lines.push(`With ${joinNames(people)}.`);
        if (e.stepInstanceId && unassigned.has(e.stepInstanceId)) {
          lines.push(
            "No one was assigned, so the form's owner or an admin can act on it.",
          );
        }
        items.push({
          ...base,
          title: "Started",
          // Starting a step follows from the last action; not a person's doing.
          by: null,
          via: null,
          lines,
          tone:
            e.stepInstanceId && unassigned.has(e.stepInstanceId)
              ? "warning"
              : "waiting",
          icon: "clock",
        });
        break;
      }
      case "step.unassigned":
        // Shown on the step's "Started" entry.
        if (!e.stepInstanceId) {
          items.push({
            ...base,
            title: "No one assigned",
            by: null,
            via: null,
            lines: ["The form's owner or an admin can act on it."],
            tone: "warning",
            icon: "user",
          });
        }
        break;
      case "step.skip": {
        const reason = str(p.reason);
        const service = str(p.serviceName);
        items.push({
          ...base,
          title: "Skipped",
          by: null,
          via: null,
          lines: [
            reason && SKIP_REASONS[reason]
              ? service
                ? SKIP_REASONS[reason].replace("The chosen service", service)
                : SKIP_REASONS[reason]
              : "Not needed for this request.",
          ],
          tone: "neutral",
          icon: "skip",
        });
        break;
      }
      case "step.reassign": {
        const to = str(p.toUserId);
        const from = ids(p.fromUserIds).map(name);
        const lines: string[] = [];
        if (to) lines.push(`Now with ${name(to)}.`);
        if (from.length) lines.push(`Taken from ${joinNames(from)}.`);
        items.push({
          ...base,
          title: Array.isArray(p.fromUserIds) ? "Reassigned" : "Person added",
          lines,
          tone: "admin",
          icon: "user",
        });
        break;
      }
      case "step.force_advance":
        items.push({
          ...base,
          title: "Moved on by an admin",
          lines: ["The step was marked done without a decision."],
          tone: "admin",
          icon: "flag",
        });
        break;
      case "step.sla_escalation": {
        const kind = str(p.actionKind)?.toUpperCase();
        const minutes =
          typeof p.thresholdMinutes === "number" ? p.thresholdMinutes : null;
        const after =
          minutes != null ? ` after ${formatDuration(minutes)}` : "";
        items.push({
          ...base,
          title:
            kind === "ESCALATE" || kind === "ESCALATION"
              ? "Escalated"
              : "Reminder sent",
          lines: after ? [`The step had been waiting${after}.`] : [],
          tone: "warning",
          icon: "bell",
        });
        break;
      }
      case "step.sub_workflow_resumed": {
        const outcome = str(p.childOutcome);
        items.push({
          ...base,
          title: "Linked request finished",
          lines: ["This request carries on."],
          badge: outcome ? outcomeLabel(outcome) : null,
          tone: "neutral",
          icon: "link",
        });
        break;
      }
      case "request.hold": {
        const reason = str(p.holdReasonId)
          ? ctx.holdReason(str(p.holdReasonId)!)
          : null;
        items.push({
          ...base,
          title: "Put on hold",
          step: null,
          quote: reason ? { label: "Reason", text: reason } : null,
          tone: "warning",
          icon: "pause",
        });
        break;
      }
      case "request.resume":
        items.push({
          ...base,
          title: "Taken off hold",
          step: null,
          tone: "neutral",
          icon: "play",
        });
        break;
      case "request.cancel": {
        const outcome = str(p.outcome);
        const note = str(p.note);
        items.push({
          ...base,
          title: "Cancelled the request",
          step: null,
          badge: outcome ? outcomeLabel(outcome) : null,
          quote: note ? { label: "Reason", text: note } : null,
          tone: "rejected",
          icon: "ban",
        });
        break;
      }
      case "request.close": {
        const outcome = str(p.outcome);
        const notes = str(p.notes);
        items.push({
          ...base,
          title: "Request finished",
          step: null,
          by: null,
          via: null,
          badge: outcome ? outcomeLabel(outcome) : null,
          quote: notes ? { label: "Note", text: notes } : null,
          tone:
            outcome === "SUCCESSFUL" || outcome === "SUCCESSFUL_WITH_ISSUES"
              ? "done"
              : "rejected",
          icon: "flag",
        });
        break;
      }
      case "request.override_outcome": {
        const outcome = str(p.outcome);
        const code = str(p.outcomeCodeId)
          ? ctx.outcomeCode(str(p.outcomeCodeId)!)
          : null;
        const notes = str(p.notes);
        items.push({
          ...base,
          title: "Outcome set by an admin",
          step: null,
          badge: code ?? (outcome ? outcomeLabel(outcome) : null),
          quote: notes ? { label: "Note", text: notes } : null,
          tone: "admin",
          icon: "flag",
        });
        break;
      }
      default:
        items.push(base);
    }
  }
  return items;
}
