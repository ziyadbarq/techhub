/**
 * The dashboard's request widgets: the numbers, what is waiting for your
 * decision, your own requests, and the forms you can start from.
 *
 * The data comes from the server (see `app/(dashboard)/dashboard/dashboard-data.ts`),
 * so these render at once, without a loading state.
 */

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  CornerUpLeft,
  FilePlus2,
  Hourglass,
  Inbox,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/workflows/request-list-filters";

import type { MyRequest, WorkflowSummary } from "../dashboard-types";

const REQUESTS = "/workflows/requests";

/** Request status → label and colour, as the requests list shows them. */
const STATUS: Record<string, { label: string; tone: string }> = {
  SUBMITTED: {
    label: "Submitted",
    tone: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
  },
  IN_REVIEW: {
    label: "In review",
    tone: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300",
  },
  IN_PROGRESS: {
    label: "In progress",
    tone: "bg-blue-100 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300",
  },
  ON_HOLD: {
    label: "On hold",
    tone: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  },
  DRAFT: {
    label: "Returned to you",
    tone: "bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300",
  },
  CLOSED: {
    label: "Completed",
    tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200",
  },
};

function joinNames(names: string[]): string {
  if (names.length <= 2) return names.join(" or ");
  return `${names.slice(0, 2).join(", ")} or ${names.length - 2} more`;
}

/* -------------------------------------------------------------------------- */
/* Numbers                                                                    */
/* -------------------------------------------------------------------------- */

function StatCard({
  href,
  title,
  value,
  hint,
  icon: Icon,
  highlight,
}: {
  href: string;
  title: string;
  value: number;
  hint: string;
  icon: typeof Inbox;
  /** Draws the eye when the number asks for action. */
  highlight?: "blue" | "orange";
}) {
  const on = highlight && value > 0;
  return (
    <Link
      href={href}
      className={cn(
        "group bg-card rounded-xl border p-4 transition-colors hover:border-[var(--color-hairline-strong)] hover:shadow-sm",
        on &&
          highlight === "blue" &&
          "border-blue-600/40 ring-1 ring-blue-600/20",
        on &&
          highlight === "orange" &&
          "border-orange-500/40 ring-1 ring-orange-500/20",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm font-medium">{title}</p>
        <Icon
          className={cn(
            "h-4 w-4",
            on && highlight === "blue"
              ? "text-blue-600 dark:text-blue-400"
              : on && highlight === "orange"
                ? "text-orange-600 dark:text-orange-400"
                : "text-muted-foreground",
          )}
        />
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
        {hint}
        <ChevronRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
      </p>
    </Link>
  );
}

export function WorkflowStatsWidget({ summary }: { summary: WorkflowSummary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        href={`${REQUESTS}?scope=assigned&status=waiting`}
        title="Waiting for you"
        value={summary.waitingCount}
        hint="Need your decision"
        icon={Inbox}
        highlight="blue"
      />
      <StatCard
        href={`${REQUESTS}?scope=mine&status=returned`}
        title="Returned to you"
        value={summary.myReturnedCount}
        hint="Edit and send again"
        icon={CornerUpLeft}
        highlight="orange"
      />
      <StatCard
        href={`${REQUESTS}?scope=mine&status=open`}
        title="My open requests"
        value={summary.myOpenCount}
        hint="Still moving"
        icon={Hourglass}
      />
      <StatCard
        href={`${REQUESTS}?scope=mine&status=completed`}
        title="My completed requests"
        value={summary.myCompletedCount}
        hint="Done"
        icon={CheckCircle2}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Waiting for you                                                            */
/* -------------------------------------------------------------------------- */

export function WaitingForYouWidget({
  summary,
  canSubmit,
}: {
  summary: WorkflowSummary;
  canSubmit: boolean;
}) {
  const { waiting, waitingCount } = summary;
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            Waiting for you
            {waitingCount > 0 ? (
              <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-blue-500">
                {waitingCount}
              </span>
            ) : null}
          </CardTitle>
          <CardDescription className="mt-1">
            Requests that need your approval or action, oldest first
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {waiting.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-medium">You&apos;re all caught up</p>
            <p className="text-muted-foreground text-xs">
              Nothing is waiting for your decision.
            </p>
            {canSubmit ? (
              <Button asChild variant="outline" size="sm" className="mt-2">
                <Link href="/workflows/forms">
                  <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
                  New request
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <ul className="divide-y rounded-lg border">
              {waiting.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`${REQUESTS}/${r.id}`}
                    className="group hover:bg-accent/60 flex items-center gap-3 px-3 py-3 transition-colors"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300">
                      <Inbox className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className="truncate text-sm font-medium">
                          {r.formName}
                        </p>
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {r.reference}
                        </span>
                      </div>
                      <p className="text-muted-foreground truncate text-xs">
                        {r.stepName ? (
                          <>
                            <span className="text-foreground">
                              {r.stepName}
                            </span>{" "}
                            ·{" "}
                          </>
                        ) : null}
                        from {r.requester}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {r.since ? (
                        <span className="text-muted-foreground text-[11px]">
                          {relativeTime(new Date(r.since))}
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-0.5 text-xs font-medium text-blue-700 group-hover:underline dark:text-blue-300">
                        Review
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="sm" className="mt-4 w-full">
              <Link href={`${REQUESTS}?scope=assigned&status=waiting`}>
                {waitingCount > waiting.length
                  ? `View all ${waitingCount}`
                  : "Open the list"}
                <ArrowRight className="ml-2 h-3 w-3" />
              </Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* My requests                                                                */
/* -------------------------------------------------------------------------- */

function whereItIs(r: MyRequest): string {
  if (r.status === "DRAFT") return "Returned to you — edit it and send again";
  if (r.status === "CLOSED") return "Completed";
  if (r.status === "CANCELLED") return "Cancelled";
  if (r.status === "ON_HOLD") return "On hold";
  if (!r.stepName) return "Submitted";
  return r.waitingFor.length > 0
    ? `At ${r.stepName} · waiting for ${joinNames(r.waitingFor)}`
    : `At ${r.stepName}`;
}

export function MyRequestsWidget({
  summary,
  canSubmit,
}: {
  summary: WorkflowSummary;
  canSubmit: boolean;
}) {
  // Only what is still moving; finished ones live in the full list.
  const more = summary.myPendingCount - summary.mine.length;
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            My pending requests
            {summary.myPendingCount > 0 ? (
              <span className="bg-muted text-foreground rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums">
                {summary.myPendingCount}
              </span>
            ) : null}
          </CardTitle>
          <CardDescription className="mt-1">
            Your requests that are still in progress
          </CardDescription>
        </div>
        {canSubmit ? (
          <Button asChild size="sm">
            <Link href="/workflows/forms">
              <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
              New request
            </Link>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {summary.mine.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
            <ClipboardList className="text-muted-foreground h-8 w-8" />
            <p className="text-sm font-medium">Nothing pending</p>
            <p className="text-muted-foreground text-xs">
              Requests you submit show here until they&apos;re done.
            </p>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {summary.mine.map((r) => {
              const status = STATUS[r.status] ?? {
                label: r.status,
                tone: STATUS.CANCELLED.tone,
              };
              return (
                <li key={r.id}>
                  <Link
                    href={`${REQUESTS}/${r.id}`}
                    className="hover:bg-accent/60 flex items-center gap-3 px-3 py-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <p className="truncate text-sm font-medium">
                          {r.formName}
                        </p>
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {r.reference}
                        </span>
                      </div>
                      <p className="text-muted-foreground truncate text-xs">
                        {whereItIs(r)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        status.tone,
                      )}
                    >
                      {status.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Button asChild variant="outline" size="sm" className="mt-4 w-full">
          <Link href={`${REQUESTS}?scope=mine`}>
            {more > 0
              ? `All my requests (${more} more pending)`
              : "All my requests"}
            <ArrowRight className="ml-2 h-3 w-3" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Start a request                                                            */
/* -------------------------------------------------------------------------- */

export function StartRequestWidget({ summary }: { summary: WorkflowSummary }) {
  if (summary.forms.length === 0) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Start a request</CardTitle>
          <CardDescription className="mt-1">
            Pick a form to fill in
          </CardDescription>
        </div>
        <Link
          href="/workflows/forms"
          className="text-muted-foreground hover:text-foreground text-xs font-medium"
        >
          All forms →
        </Link>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {summary.forms.map((form) => (
            <li key={form.id}>
              <Link
                href={`${REQUESTS}/new/${form.id}`}
                className="hover:bg-accent/60 flex h-full items-start gap-3 rounded-lg border p-3 transition-colors"
              >
                <FilePlus2 className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{form.name}</p>
                  {form.description ? (
                    <p className="text-muted-foreground line-clamp-2 text-xs">
                      {form.description}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
