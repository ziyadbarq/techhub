import { ChevronRight, Download, Search } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type React from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PillTab, PillTabs } from "@/components/ui/pill-tabs";
import { getRequestsListPage } from "@/interface-adapters/queries/workflow-requests.query";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { hasPermission, requirePermission } from "@/lib/permissions/server";
import { stepName } from "@/lib/workflows/builder/graph";
import { formatDateTimeWithTz } from "@/lib/utils/date-format";
import {
  QUICK_FILTER_LABEL,
  QUICK_FILTERS,
  quickFilterOfStatus,
  relativeTime,
  resolveQuickFilter,
  type QuickFilter,
} from "@/lib/workflows/request-list-filters";
import { resolveRequestListScope } from "@/lib/workflows/request-list-scope";

import { workflowLabel } from "@/components/workflows/status-label";
import {
  UserQuickCard,
  UserQuickList,
} from "@/components/workflows/user-quick-card";

import { RequestSearchInput } from "./request-search-input";
import { SavedFiltersBar } from "./saved-filters-bar";

export const dynamic = "force-dynamic";

const SCOPE_COPY = {
  all: {
    title: "All Requests",
    subtitle: "Everything submitted across your organization.",
  },
  mine: { title: "My Requests", subtitle: "Requests you submitted." },
  forms: {
    title: "My forms",
    subtitle:
      "Every request of the forms you own, manage or view (Form → People).",
  },
  assigned: {
    title: "Assigned to me",
    subtitle:
      "Requests with a step assigned to you — open, finished or closed.",
  },
} as const;

function statusBadge(status: string, outcome: string | null) {
  if (status === "CLOSED") {
    return (
      <Badge variant={outcome === "SUCCESSFUL" ? "success" : "outline"}>
        {workflowLabel(outcome ?? status)}
      </Badge>
    );
  }
  const variant =
    status === "CANCELLED"
      ? "danger"
      : status === "ON_HOLD"
        ? "warning"
        : status === "DRAFT"
          ? "outline"
          : "purple";
  return (
    <Badge variant={variant}>
      {status === "DRAFT" ? "Returned" : workflowLabel(status)}
    </Badge>
  );
}

function initials(name: string): string {
  const parts = name.split(/[\s@.]+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "?") +
    (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

const EMPTY: Record<string, string> = {
  waiting: "Nothing is waiting for you. You're all caught up.",
  unassigned: "No unassigned requests right now.",
  open: "No open requests here.",
  on_hold: "No requests are on hold.",
  returned: "No requests are back with their requester.",
  completed: "No completed requests yet.",
  cancelled: "No cancelled requests.",
};

export default async function RequestsListPage({
  searchParams,
}: {
  searchParams: Promise<{
    scope?: string;
    status?: string;
    formId?: string;
    q?: string;
    page?: string;
  }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");

  // Ownership-scoped permission: user is viewing their own requests, so
  // pass resourceOwnerId=userId to satisfy the :own check.
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN, {
    resourceOwnerId: userId,
  });

  // "All" is the whole organisation's requests: only with the global view
  // permission. Everyone else sees what they submitted or were assigned to.
  const canViewAll = await hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW);

  const sp = await searchParams;
  const scope = resolveRequestListScope(sp.scope, canViewAll);
  const filter = resolveQuickFilter(sp.status);
  const formIdFilter = sp.formId ?? null;
  const query = (sp.q ?? "").trim();
  const requestedPage = Math.max(1, Math.floor(Number(sp.page) || 1));

  const {
    hasForms,
    listTotal,
    page,
    pageCount,
    requests,
    byStatus,
    waitingCount,
    unassignedCount,
    savedFilters,
    formsForFilter,
    versions,
  } = await getRequestsListPage({
    userId,
    scope,
    filter,
    formIdFilter,
    query,
    requestedPage,
    pageSize: PAGE_SIZE,
  });

  // Counts for the quick filters.
  const counts: Record<QuickFilter, number> = {
    all: 0,
    waiting: waitingCount,
    unassigned: unassignedCount,
    open: 0,
    on_hold: 0,
    returned: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const row of byStatus) {
    counts.all += row._count;
    const f = quickFilterOfStatus(row.status);
    if (f !== "all") counts[f] += row._count;
  }

  const stepNameOf = (versionId: string, key: string) => {
    const graph = versions.find((v) => v.id === versionId)?.graphJson as {
      steps?: Array<{ key: string; name?: string }>;
    } | null;
    return stepName({
      key,
      name: graph?.steps?.find((st) => st.key === key)?.name,
    });
  };

  const rows = requests.map((r) => {
    const active = r.stepInstances[0];
    const people = active ? active.snapshots.map((snap) => snap.user) : [];
    const forMe = people.some((u) => u.id === userId);
    return { r, active, people, forMe };
  });
  // What needs you comes first.
  rows.sort((a, b) => Number(b.forMe) - Number(a.forMe));

  const currentFilter = {
    scope,
    ...(filter !== "all" ? { status: filter } : {}),
    ...(formIdFilter ? { formId: formIdFilter } : {}),
    ...(query ? { q: query } : {}),
  };
  const href = (next: { status?: QuickFilter; page?: number }) => {
    const params = new URLSearchParams({ scope });
    const status = next.status ?? filter;
    if (status !== "all") params.set("status", status);
    if (formIdFilter) params.set("formId", formIdFilter);
    if (query) params.set("q", query);
    // Another filter starts at page one; the pager keeps the rest.
    if (next.page && next.page > 1) params.set("page", String(next.page));
    return `/workflows/requests?${params.toString()}`;
  };
  const firstShown = listTotal === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, listTotal);
  const exportHref = (format: "xlsx" | "csv") => {
    const params = new URLSearchParams({
      type: "submissions",
      format,
      range: "all",
      scope,
    });
    if (filter !== "all") params.set("quickFilter", filter);
    if (formIdFilter) params.set("formId", formIdFilter);
    if (query) params.set("q", query);
    return `/api/workflow/analytics/export?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">
            {SCOPE_COPY[scope].title}
          </h1>
          <p className="text-base text-muted-foreground">
            {SCOPE_COPY[scope].subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportHref("xlsx")}
            download
            className="bg-card text-foreground hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export XLSX
          </a>
          <a
            href={exportHref("csv")}
            download
            className="bg-card text-foreground hover:bg-muted inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </a>
          <PillTabs>
            {canViewAll && (
              <PillTab
                href="/workflows/requests?scope=all"
                active={scope === "all"}
              >
                All
              </PillTab>
            )}
            <PillTab
              href="/workflows/requests?scope=mine"
              active={scope === "mine"}
            >
              Mine
            </PillTab>
            <PillTab
              href="/workflows/requests?scope=assigned"
              active={scope === "assigned"}
            >
              Assigned to me
            </PillTab>
            {hasForms || scope === "forms" ? (
              <PillTab
                href="/workflows/requests?scope=forms"
                active={scope === "forms"}
              >
                My forms
              </PillTab>
            ) : null}
          </PillTabs>
        </div>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search: a plain GET form, so the URL holds it and links work. */}
          <form
            action="/workflows/requests"
            className="relative min-w-[240px] flex-1"
          >
            <input type="hidden" name="scope" value={scope} />
            {filter !== "all" ? (
              <input type="hidden" name="status" value={filter} />
            ) : null}
            {formIdFilter ? (
              <input type="hidden" name="formId" value={formIdFilter} />
            ) : null}
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <RequestSearchInput
              defaultValue={query}
              className="border-input bg-card text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-ring h-10 w-full rounded-md border pr-3 pl-9 text-sm outline-none focus:ring-1"
            />
          </form>
          <SavedFiltersBar
            filters={savedFilters.map((f) => ({
              id: f.id,
              name: f.name,
              filter: f.filterJson as Record<string, unknown>,
            }))}
            currentFilter={currentFilter}
            forms={formsForFilter}
          />
        </div>
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {QUICK_FILTERS.filter(
            (f) =>
              f !== "unassigned" ||
              counts.unassigned > 0 ||
              filter === "unassigned",
          ).map((f) => {
            const active = f === filter;
            const attention = f === "waiting" && counts.waiting > 0;
            const warning = f === "unassigned" && counts.unassigned > 0;
            return (
              <Link
                key={f}
                href={href({ status: f })}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-foreground hover:border-foreground"
                }`}
              >
                {QUICK_FILTER_LABEL[f]}
                <span
                  className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                    active
                      ? "bg-white/20"
                      : warning
                        ? "bg-amber-600 text-white"
                        : attention
                          ? "bg-blue-600 text-white"
                          : "bg-muted text-muted-foreground"
                  }`}
                >
                  {counts[f]}
                </span>
              </Link>
            );
          })}
        </nav>
      </Card>

      <Card className="overflow-hidden p-0">
        {/* Column headings (wide screens) */}
        <div className="text-muted-foreground hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,0.9fr)_96px_20px] gap-4 border-b px-5 py-3 text-xs font-medium md:grid">
          <span>Request</span>
          <span>Requester</span>
          <span>Now</span>
          <span>Status</span>
          <span>Updated</span>
          <span />
        </div>
        <ul>
          {rows.map(({ r, active, people, forMe }) => {
            const requester = r.requester.name || r.requester.email;
            const open = ["SUBMITTED", "IN_REVIEW", "IN_PROGRESS"].includes(
              r.status,
            );
            let now: React.ReactNode;
            if (r.status === "ON_HOLD") {
              now = (
                <span className="text-amber-800 dark:text-amber-300">
                  On hold{r.holdReason ? ` — ${r.holdReason.label}` : ""}
                </span>
              );
            } else if (r.status === "DRAFT") {
              now = (
                <span className="text-muted-foreground">
                  Back with the requester to fix
                </span>
              );
            } else if (r.status === "CLOSED" || r.status === "CANCELLED") {
              now = (
                <span className="text-muted-foreground">
                  {r.status === "CLOSED" ? "Completed" : "Cancelled"}
                </span>
              );
            } else if (open && active) {
              const others = people.filter((u) => u.id !== userId);
              const otherRefs = others.map((u) => ({
                id: u.id,
                name: u.name || u.email,
              }));
              now = (
                <span className="flex min-w-0 flex-col">
                  <span className="text-foreground truncate">
                    {stepNameOf(r.workflowVersionId, active.stepKey)}
                  </span>
                  <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
                    {forMe ? (
                      <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-semibold text-white">
                        You
                      </span>
                    ) : null}
                    <span className="relative z-10 truncate">
                      {people.length === 0 ? (
                        "No one assigned yet"
                      ) : otherRefs.length === 0 ? (
                        "Waiting for your decision"
                      ) : (
                        <>
                          {forMe ? "or " : "Waiting for "}
                          <UserQuickList users={otherRefs} max={2} />
                        </>
                      )}
                    </span>
                  </span>
                </span>
              );
            } else {
              now = <span className="text-muted-foreground">—</span>;
            }
            const when = r.updatedAt;
            return (
              <li
                key={r.id}
                className={`group hover:bg-muted relative grid grid-cols-1 gap-2 border-b px-5 py-3.5 transition-colors last:border-b-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,0.9fr)_96px_20px] md:items-center md:gap-4 ${
                  forMe ? "border-l-[3px] border-l-blue-600 pl-[17px]" : ""
                }`}
              >
                <Link
                  href={`/workflows/requests/${r.id}`}
                  className="min-w-0 after:absolute after:inset-0"
                >
                  <span className="text-foreground block truncate text-sm font-medium">
                    {r.form.name}
                  </span>
                  <span className="text-muted-foreground font-mono text-xs">
                    {r.referenceNumber}
                  </span>
                </Link>
                <span className="text-foreground flex min-w-0 items-center gap-2 text-sm">
                  <span
                    aria-hidden
                    className="bg-muted text-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                  >
                    {initials(requester)}
                  </span>
                  <span className="relative z-10 min-w-0 truncate">
                    <UserQuickCard userId={r.requester.id} name={requester} />
                  </span>
                </span>
                <span className="min-w-0 text-sm">{now}</span>
                <span>{statusBadge(r.status, r.outcome)}</span>
                <span
                  className="text-muted-foreground text-xs"
                  title={`Submitted ${r.submittedAt ? formatDateTimeWithTz(r.submittedAt) : "—"} · updated ${formatDateTimeWithTz(when)}`}
                >
                  {relativeTime(when)}
                </span>
                <ChevronRight
                  aria-hidden
                  className="text-muted-foreground hidden h-4 w-4 transition-transform group-hover:translate-x-0.5 md:block"
                />
              </li>
            );
          })}
        </ul>
        {listTotal > PAGE_SIZE ? (
          <nav
            aria-label="Pages"
            className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
          >
            <span className="text-muted-foreground text-xs">
              Showing {firstShown}–{lastShown} of {listTotal}
            </span>
            <span className="flex items-center gap-2">
              <PagerLink
                href={page > 1 ? href({ page: page - 1 }) : null}
                label="Previous"
              />
              <span className="text-muted-foreground px-1 text-xs">
                Page {page} of {pageCount}
              </span>
              <PagerLink
                href={page < pageCount ? href({ page: page + 1 }) : null}
                label="Next"
              />
            </span>
          </nav>
        ) : null}
        {rows.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-foreground text-sm">
              {query
                ? `No requests match “${query}”.`
                : (EMPTY[filter] ?? "No requests here yet.")}
            </p>
            {query || filter !== "all" || formIdFilter ? (
              <Link
                href={`/workflows/requests?scope=${scope}`}
                className="text-info mt-2 inline-block text-sm font-medium hover:underline"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

/** Requests per page. */
const PAGE_SIZE = 25;

function PagerLink({ href, label }: { href: string | null; label: string }) {
  const className =
    "border-input inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium";
  return href ? (
    <Link
      href={href}
      scroll={false}
      className={`${className} text-foreground hover:bg-muted`}
    >
      {label}
    </Link>
  ) : (
    <span
      aria-disabled
      className={`${className} text-muted-foreground opacity-50`}
    >
      {label}
    </span>
  );
}
