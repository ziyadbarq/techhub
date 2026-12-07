"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, confirm, Select } from "@/components/design";
import { workflowLabel } from "@/components/workflows/status-label";
import { UserCombobox } from "@/components/workflows/user-combobox";

interface User {
  id: string;
  name: string | null;
  email: string;
}

export function AdminOverridePanel({
  requestId,
  activeStepInstanceId,
  isTerminal,
  orgUsers,
  activeStepName = null,
  currentAssigneeIds = [],
}: {
  requestId: string;
  activeStepInstanceId: string | null;
  isTerminal: boolean;
  orgUsers: User[];
  /** The step waiting now, to name it in the confirmations. */
  activeStepName?: string | null;
  /** Who the active step is with now. */
  currentAssigneeIds?: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Nobody until chosen: a default person is one click from a wrong
  // assignment.
  const [reassignTo, setReassignTo] = useState<string | null>(null);
  const nameOf = (id: string) => {
    const user = orgUsers.find((u) => u.id === id);
    return user ? user.name?.replace(/\s+/g, " ").trim() || user.email : id;
  };
  const withNow = currentAssigneeIds.map(nameOf);
  // Who loses the step if it goes to the chosen person.
  const removed = currentAssigneeIds
    .filter((id) => id !== reassignTo)
    .map(nameOf);
  const alreadyOnStep =
    !!reassignTo &&
    currentAssigneeIds.length === 1 &&
    currentAssigneeIds[0] === reassignTo;
  const stepLabel = activeStepName ? `“${activeStepName}”` : "the active step";
  const [overrideOutcome, setOverrideOutcome] =
    useState<(typeof OUTCOMES)[number]>("SUCCESSFUL");
  const [overrideNotes, setOverrideNotes] = useState("");

  async function call(
    label: string,
    path: string,
    body: unknown,
  ): Promise<boolean> {
    setBusy(label);
    setError(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          data.message || data.error || `Failed (${response.status})`,
        );
      }
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div className="text-body-sm rounded-md border border-[var(--color-brand-red-dark)] bg-[var(--color-brand-red)]/40 px-3 py-2 text-[var(--color-coral-dark)]">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4">
        <div className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-5">
          <p className="text-micro-uppercase text-stone">Force advance</p>
          <p className="text-caption text-slate mt-1">
            Skip the active step and continue to the next.
          </p>
          <div className="mt-4">
            <Button
              disabled={!activeStepInstanceId || isTerminal || !!busy}
              onClick={async () => {
                if (
                  !(await confirm({
                    title: "Skip this step?",
                    message: `${stepLabel} is marked done without a decision and the request moves to the next step.`,
                    confirmLabel: "Force advance",
                  }))
                )
                  return;
                await call(
                  "force-advance",
                  "/api/workflow/admin/force-advance",
                  { stepInstanceId: activeStepInstanceId },
                );
              }}
              variant="blue"
              size="sm"
            >
              {busy === "force-advance" ? "…" : "Force advance"}
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-5">
          <p className="text-micro-uppercase text-stone">Reassign step</p>
          <p className="text-caption text-slate mt-1">
            {withNow.length > 0
              ? `With ${withNow.join(", ")} now. The person you pick takes over and is emailed; the others are taken off it.`
              : activeStepInstanceId
                ? "No one is assigned now."
                : "No step is waiting."}
          </p>
          <UserCombobox
            users={orgUsers}
            value={reassignTo}
            onChange={setReassignTo}
            marked={currentAssigneeIds}
            placeholder="Search for a person…"
            disabled={!activeStepInstanceId || isTerminal}
            className="mt-3 max-w-md"
          />
          {alreadyOnStep ? (
            <p className="text-caption text-stone mt-1.5">
              Already the only person on this step.
            </p>
          ) : null}
          <div className="mt-4">
            <Button
              disabled={
                !activeStepInstanceId ||
                isTerminal ||
                !reassignTo ||
                alreadyOnStep ||
                !!busy
              }
              onClick={async () => {
                if (!reassignTo) return;
                if (
                  !(await confirm({
                    title: `Reassign to ${nameOf(reassignTo)}?`,
                    message: `${nameOf(reassignTo)} takes over ${stepLabel} and gets an email to act on it.${removed.length ? ` ${removed.join(", ")} can no longer act on it, and the links in their emails stop working.` : ""}`,
                    confirmLabel: "Reassign",
                  }))
                )
                  return;
                const done = await call(
                  "reassign",
                  "/api/workflow/admin/reassign",
                  {
                    stepInstanceId: activeStepInstanceId,
                    toUserId: reassignTo,
                  },
                );
                if (done) setReassignTo(null);
              }}
              variant="blue"
              size="sm"
            >
              {busy === "reassign" ? "…" : "Reassign"}
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-5">
          <p className="text-micro-uppercase text-stone">Override outcome</p>
          <p className="text-caption text-slate mt-1">
            Close the request now with the outcome you choose.
          </p>
          <Select
            value={overrideOutcome}
            onChange={(e) =>
              setOverrideOutcome(e.target.value as typeof overrideOutcome)
            }
            className="mt-3 max-w-md"
          >
            {OUTCOMES.map((outcome) => (
              <option key={outcome} value={outcome}>
                {workflowLabel(outcome)}
              </option>
            ))}
          </Select>
          {overrideOutcome !== "SUCCESSFUL" ? (
            <textarea
              value={overrideNotes}
              onChange={(e) => setOverrideNotes(e.target.value)}
              rows={2}
              placeholder="Reason (required unless the outcome is Successful)"
              className="text-body-sm mt-3 w-full max-w-md rounded-md border border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-ink)]"
            />
          ) : null}
          <div className="mt-4">
            <Button
              disabled={
                isTerminal ||
                !!busy ||
                (overrideOutcome !== "SUCCESSFUL" && !overrideNotes.trim())
              }
              onClick={async () => {
                if (
                  !(await confirm({
                    title: "Force-close request?",
                    message: `The request closes as “${workflowLabel(overrideOutcome)}”. No remaining steps will run.`,
                    confirmLabel: "Force-close",
                    danger: true,
                  }))
                )
                  return;
                call(
                  "override-outcome",
                  "/api/workflow/admin/override-outcome",
                  {
                    requestId,
                    outcome: overrideOutcome,
                    notes: overrideNotes.trim() || undefined,
                  },
                );
              }}
              variant="danger"
              size="sm"
            >
              {busy === "override-outcome" ? "…" : "Override & close"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const OUTCOMES = [
  "SUCCESSFUL",
  "SUCCESSFUL_WITH_ISSUES",
  "UNSUCCESSFUL",
  "WITHDRAWN",
  "REJECTED",
  "SUPERSEDED",
  "ABANDONED",
  "EXPIRED",
] as const;
