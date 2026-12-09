/**
 * Read-only linear visualization of a workflow graph. Highlights the active
 * step on a request and shows routing arrows between steps. Renders as a
 * vertical pill chain — no SVG dependency, fully accessible.
 *
 * Reads routing the way the engine does (see `@/lib/workflows/builder/graph`):
 * approved → the approve route; rejected → back to the requester.
 */
import {
  Check,
  CheckCircle2,
  CornerUpLeft,
  Flag,
  Hourglass,
  UserCheck,
  Users,
} from "lucide-react";

import { format } from "date-fns";

import { cn } from "@/lib/utils";
import {
  happyNext,
  STEP_TYPE_LABEL,
  stepName,
  type StepDef,
} from "@/lib/workflows/builder/graph";
import type { StepPeople } from "@/lib/workflows/step-people";

import { STEP_STATUS, STEP_TYPE_TONE, TONE } from "./tones";
import { UserQuickCard, UserQuickList } from "./user-quick-card";

interface StepNode {
  key: string;
  name?: string;
  type: string;
  position: number;
  next?: { default?: string; onAction?: Record<string, string> };
}

interface Graph {
  start: string;
  steps: StepNode[];
}

interface StepInstanceLite {
  stepKey: string;
  status: string;
  activatedAt?: Date | string | null;
  completedAt?: Date | string | null;
}

function asStepDef(step: StepNode): StepDef {
  return {
    key: step.key,
    type: step.type as StepDef["type"],
    position: step.position,
    name: step.name,
    next: step.next as StepDef["next"],
    config: {},
  };
}

export function WorkflowGraph({
  graph,
  stepInstances = [],
  activeStepKey,
  people,
  compact = false,
  stepper = false,
}: {
  graph: Graph;
  stepInstances?: StepInstanceLite[];
  activeStepKey?: string | null;
  /** Who each step is for, by step key (see `@/lib/workflows/step-people`). */
  people?: Record<string, StepPeople>;
  /**
   * One line per step and who it is for, without routing details — for a
   * narrow side panel.
   */
  compact?: boolean;
  /**
   * The request's progress for a wide column: one step under the other,
   * each with its state, who it is for and when.
   */
  stepper?: boolean;
}) {
  if (!graph?.steps?.length) {
    return (
      <p className="text-body-sm text-[var(--color-stone)]">
        No workflow definition to render.
      </p>
    );
  }

  const sorted = [...graph.steps].sort((a, b) => a.position - b.position);
  const statusByKey = new Map(stepInstances.map((s) => [s.stepKey, s.status]));
  const instanceByKey = new Map(stepInstances.map((s) => [s.stepKey, s]));
  const nameOf = (key: string | null) => {
    if (!key) return "Request completed";
    const target = graph.steps.find((s) => s.key === key);
    return target ? stepName(target) : stepName({ key });
  };

  const compactList = (
    <ol>
      {sorted.map((step, i) => {
        const status = statusByKey.get(step.key);
        const isActive = step.key === activeStepKey;
        const skipped = status === "SKIPPED";
        const done = status === "COMPLETED";
        const failed = status === "FAILED";
        const upcoming = !status && !isActive;
        return (
          <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
            {i < sorted.length - 1 ? (
              <span
                aria-hidden
                className={cn(
                  "absolute top-7 bottom-0 left-[13px] w-px",
                  done
                    ? "bg-emerald-600/40 dark:bg-emerald-400/40"
                    : "bg-[var(--color-hairline)]",
                )}
              />
            ) : null}
            <span
              className={cn(
                "relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                failed
                  ? "bg-rose-600 text-white"
                  : done
                    ? "bg-emerald-600 text-white dark:bg-emerald-500"
                    : isActive
                      ? "bg-blue-600 text-white ring-4 ring-blue-600/15 dark:bg-blue-500"
                      : skipped
                        ? "border border-dashed border-[var(--color-hairline-strong)] text-[var(--color-stone)]"
                        : "border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-stone)]",
              )}
            >
              {done ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : skipped ? (
                "–"
              ) : (
                i + 1
              )}
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex items-center gap-2">
                <p
                  className={cn(
                    "text-body-sm-medium truncate",
                    upcoming || skipped
                      ? "text-[var(--color-stone)]"
                      : "text-[var(--color-ink)]",
                  )}
                >
                  {stepName(asStepDef(step))}
                </p>
                {isActive ? (
                  <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-semibold text-white dark:bg-blue-500">
                    Now
                  </span>
                ) : null}
              </div>
              {skipped ? (
                <p className="text-caption mt-0.5 text-[var(--color-stone)]">
                  Not needed for this request
                </p>
              ) : people?.[step.key] ? (
                <StepPeopleLine people={people[step.key]} indent="" />
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );

  if (compact) return compactList;

  if (stepper) {
    return (
      <ol>
        {sorted.map((step, i) => {
          const instance = instanceByKey.get(step.key);
          const status = instance?.status;
          const isActive = step.key === activeStepKey;
          const skipped = status === "SKIPPED";
          const done = status === "COMPLETED";
          const failed = status === "FAILED";
          const upcoming = !status && !isActive;
          const state = failed
            ? { label: "Failed", tone: TONE.danger }
            : done
              ? { label: "Done", tone: TONE.success }
              : isActive
                ? { label: "In progress", tone: TONE.info }
                : skipped
                  ? { label: "Skipped", tone: TONE.neutral }
                  : { label: "Upcoming", tone: TONE.neutral };
          const when = done
            ? instance?.completedAt
            : isActive
              ? instance?.activatedAt
              : null;
          return (
            <li key={step.key} className="relative flex gap-4 pb-3 last:pb-0">
              {i < sorted.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-9 bottom-0 left-[17px] w-0.5 rounded-full",
                    done
                      ? "bg-emerald-600/40 dark:bg-emerald-400/40"
                      : "bg-[var(--color-hairline)]",
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-[1] mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  failed
                    ? "bg-rose-600 text-white"
                    : done
                      ? "bg-emerald-600 text-white dark:bg-emerald-500"
                      : isActive
                        ? "bg-blue-600 text-white ring-4 ring-blue-600/15 dark:bg-blue-500"
                        : skipped
                          ? "border border-dashed border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-stone)]"
                          : "border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-stone)]",
                )}
              >
                {done ? (
                  <Check className="h-4 w-4" strokeWidth={3} />
                ) : skipped ? (
                  "–"
                ) : (
                  i + 1
                )}
              </span>
              <div
                className={cn(
                  "min-w-0 flex-1 rounded-lg px-4 py-3",
                  isActive
                    ? "bg-blue-50 ring-1 ring-blue-600/25 dark:bg-blue-400/10 dark:ring-blue-400/30"
                    : "bg-[var(--color-surface-soft)]",
                )}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p
                    className={cn(
                      "text-body-md min-w-0 font-medium",
                      upcoming || skipped
                        ? "text-[var(--color-stone)]"
                        : "text-[var(--color-ink)]",
                    )}
                  >
                    {stepName(asStepDef(step))}
                  </p>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      state.tone,
                    )}
                  >
                    {state.label}
                  </span>
                  {when ? (
                    <span className="text-caption ml-auto text-[var(--color-stone)]">
                      {done ? "" : "Since "}
                      {format(new Date(when), "EEE d MMM, HH:mm")}
                    </span>
                  ) : null}
                </div>
                {skipped ? (
                  <p className="text-caption mt-1 text-[var(--color-stone)]">
                    Not needed for this request
                  </p>
                ) : people?.[step.key] ? (
                  <StepPeopleLine people={people[step.key]} indent="" />
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="space-y-2">
      {sorted.map((step, i) => {
        const def = asStepDef(step);
        const status = statusByKey.get(step.key);
        const statusMeta = status
          ? (STEP_STATUS[status] ?? { label: status, tone: TONE.neutral })
          : null;
        const isActive = step.key === activeStepKey;
        const isCompleted = status === "COMPLETED" || status === "SKIPPED";
        const isFailed = status === "FAILED";
        const isStart = step.key === graph.start;
        const next = happyNext(def);

        return (
          <li key={step.key} className="relative">
            <div
              className={cn(
                "rounded-2xl border-2 px-4 py-3 transition-colors",
                isActive
                  ? "border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-400/10"
                  : isCompleted
                    ? "border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)]"
                    : isFailed
                      ? "border-rose-300 bg-rose-50 dark:border-rose-400/40 dark:bg-rose-400/10"
                      : "border-[var(--color-hairline)] bg-[var(--color-canvas)]",
              )}
            >
              {/* Row 1 — number + step name + first-step / status pills */}
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    "text-caption-bold inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                    STEP_TYPE_TONE[step.type] ?? TONE.neutral,
                  )}
                >
                  {i + 1}
                </span>
                <span className="text-body-sm-medium min-w-0 flex-1 truncate text-[var(--color-ink)]">
                  {stepName(def)}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {isStart ? (
                    <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                      First step
                    </span>
                  ) : null}
                  {statusMeta ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        statusMeta.tone,
                      )}
                    >
                      {statusMeta.label}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Row 2 — type */}
              <p className="text-caption mt-1.5 pl-11 text-[var(--color-stone)]">
                {STEP_TYPE_LABEL[def.type] ?? step.type}
              </p>

              {/* Row 3 — who */}
              {status !== "SKIPPED" && people?.[step.key] ? (
                <StepPeopleLine people={people[step.key]} />
              ) : null}

              {/* Row 4 — where it goes */}
              <div className="text-caption mt-1 space-y-0.5 pl-11 text-[var(--color-stone)]">
                {status === "SKIPPED" ? (
                  <p>Not needed for this request, so it was skipped.</p>
                ) : step.type === "APPROVAL" ? (
                  <>
                    <p className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      If approved →{" "}
                      <span className="text-[var(--color-ink)]">
                        {nameOf(next)}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <CornerUpLeft className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      If rejected →{" "}
                      <span className="text-[var(--color-ink)]">
                        Back to the requester
                      </span>
                    </p>
                  </>
                ) : next ? (
                  <p>
                    Then →{" "}
                    <span className="text-[var(--color-ink)]">
                      {nameOf(next)}
                    </span>
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5">
                    <Flag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Then the request is completed
                  </p>
                )}
              </div>
            </div>
            {i < sorted.length - 1 ? (
              <div className="my-0.5 ml-4 h-3 w-px bg-[var(--color-hairline)]" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function StepPeopleLine({
  people,
  indent = "pl-11",
}: {
  people: StepPeople;
  /** Left padding lining the line up under the step name. */
  indent?: string;
}) {
  if (people.state === "done") {
    if (people.actors.length === 0) {
      return people.assigned.length > 0 ? (
        <p
          className={`text-caption mt-1 flex items-start gap-1.5 ${indent} text-[var(--color-stone)]`}
        >
          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Assigned to{" "}
            <span className="text-[var(--color-ink)]">
              <UserQuickList users={people.assigned} />
            </span>
          </span>
        </p>
      ) : null;
    }
    return (
      <div
        className={`text-caption mt-1 space-y-0.5 ${indent} text-[var(--color-stone)]`}
      >
        {people.actors.map((actor, index) => (
          <p
            key={`${actor.id ?? actor.name}-${index}`}
            className="flex flex-wrap items-center gap-1.5"
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {actor.action} by{" "}
            <UserQuickCard
              userId={actor.id}
              name={actor.name}
              className="font-medium text-[var(--color-ink)]"
            />
            {actor.asFormOwner ? (
              <span className="rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
                as form owner
              </span>
            ) : null}
          </p>
        ))}
      </div>
    );
  }

  if (people.state === "waiting") {
    return (
      <p
        className={`text-caption mt-1 flex items-start gap-1.5 ${indent} text-[var(--color-stone)]`}
      >
        <Hourglass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
        {people.assigned.length > 0 ? (
          <span title={people.assigned.map((p) => p.name).join(", ")}>
            Waiting for{" "}
            <span className="font-medium text-[var(--color-ink)]">
              <UserQuickList users={people.assigned} />
            </span>
          </span>
        ) : (
          <span>
            No one assigned — the form&apos;s owner or an admin can move it.
          </span>
        )}
      </p>
    );
  }

  if (people.expected.length === 0) return null;
  return (
    <p
      className={`text-caption mt-1 flex items-start gap-1.5 ${indent} text-[var(--color-stone)]`}
    >
      <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span title={people.expected.map((p) => p.name).join(", ")}>
        Goes to{" "}
        <span className="text-[var(--color-ink)]">
          <UserQuickList users={people.expected} />
        </span>
      </span>
    </p>
  );
}
