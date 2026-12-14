import { Inbox as InboxIcon } from "lucide-react";
import Link from "next/link";

import { AnimatedCount } from "@/components/ui/animated-count";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AutoRefresh } from "@/components/workflows/auto-refresh";
import { InboxQuickActions } from "@/components/workflows/inbox-quick-actions";
import { UserQuickCard } from "@/components/workflows/user-quick-card";
import { RequestSearchInput } from "@/app/(dashboard)/workflows/requests/request-search-input";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { getInboxPage } from "@/interface-adapters/queries/workflow-requests.query";
import { formatDateTimeWithTz } from "@/lib/utils/date-format";
import { stepName } from "@/lib/workflows/builder/graph";
import { requireWorkflowPage } from "@/lib/workflows/page-guard";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

function computeSlaState(
  activatedAt: Date | null,
  durationMin: number | undefined,
): "breached" | "warning" | null {
  if (!durationMin || durationMin <= 0 || !activatedAt) return null;
  const elapsedMin = (Date.now() - activatedAt.getTime()) / 60_000;
  if (elapsedMin >= durationMin) return "breached";
  if (elapsedMin >= durationMin * 0.8) return "warning";
  return null;
}

export default async function InboxPage(props: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { userId } = await requireWorkflowPage(
    PERMISSIONS.WORKFLOWS_INBOX_VIEW,
  );

  const params = await props.searchParams;
  const q = (params.q ?? "").trim().slice(0, 200);
  const rawPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const { totalCount, steps } = await getInboxPage({
    userId,
    q,
    page,
    pageSize: PAGE_SIZE,
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Resolve each step's type, display name, and optional SLA warning state.
  const stepTypeByInstance = new Map<string, string>();
  const stepNameByInstance = new Map<string, string>();
  const slaStateByInstance = new Map<string, "breached" | "warning" | null>();
  for (const s of steps) {
    const graph = s.workflowVersion.graphJson as {
      steps?: Array<{
        key: string;
        type: string;
        name?: string;
        config?: { sla?: { durationMinutes?: number } };
      }>;
    } | null;
    const def = graph?.steps?.find((g) => g.key === s.stepKey);
    stepTypeByInstance.set(s.id, def?.type ?? "");
    stepNameByInstance.set(s.id, stepName({ key: s.stepKey, name: def?.name }));
    slaStateByInstance.set(
      s.id,
      computeSlaState(s.activatedAt, def?.config?.sla?.durationMinutes),
    );
  }

  const pageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (targetPage > 1) sp.set("page", String(targetPage));
    const qs = sp.toString();
    return qs ? `/workflows/inbox?${qs}` : "/workflows/inbox";
  };

  return (
    <div className="space-y-8">
      <AutoRefresh intervalMs={15_000} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">Inbox</h1>
          <p className="text-base text-muted-foreground max-w-2xl">
            {totalCount === 0 ? (
              q ? (
                `No pending approvals match "${q}".`
              ) : (
                "Nothing is waiting on you."
              )
            ) : (
              <>
                <AnimatedCount value={totalCount} /> request
                {totalCount === 1 ? "" : "s"} waiting for your action.
              </>
            )}
          </p>
        </header>
        <form role="search" method="GET" className="w-full sm:w-80">
          <RequestSearchInput
            defaultValue={q}
            placeholder="Search by reference, form, or requester…"
            ariaLabel="Search inbox approvals"
            className="border-input bg-background placeholder:text-muted-foreground h-9 w-full rounded-md border px-3 text-sm"
          />
        </form>
      </div>

      {steps.length === 0 ? (
        <div className="bg-card flex flex-col items-center rounded-xl border px-6 py-12 text-center shadow-sm">
          <div className="bg-muted grid h-12 w-12 place-items-center rounded-full">
            <InboxIcon className="text-muted-foreground h-6 w-6" />
          </div>
          <h3 className="mt-4 font-semibold">No pending approvals</h3>
          <p className="text-muted-foreground mt-1 max-w-sm text-sm">
            Steps assigned to you will appear here.
          </p>
          <div className="mt-5">
            <Button asChild variant="default" size="sm">
              <Link href="/workflows/forms">Submit a request</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {steps.map((s) => {
            const stepType = stepTypeByInstance.get(s.id) ?? "";
            const slaState = slaStateByInstance.get(s.id);
            return (
              <Card
                key={s.id}
                className="p-5 transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/workflows/requests/${s.request.id}`}
                      className="block"
                    >
                      <p className="text-xs text-muted-foreground font-mono">
                        {s.request.referenceNumber}
                      </p>
                      <h3 className="text-base font-semibold text-foreground mt-1 hover:underline">
                        {s.request.form.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        <span className="text-foreground font-medium">
                          {stepNameByInstance.get(s.id)}
                        </span>
                        {s.activatedAt
                          ? ` · activated ${formatDateTimeWithTz(s.activatedAt)}`
                          : null}
                      </p>
                    </Link>
                    <p className="text-xs text-muted-foreground mt-1">
                      Requester:{" "}
                      <UserQuickCard
                        userId={s.request.requester.id}
                        name={
                          s.request.requester.name || s.request.requester.email
                        }
                        className="text-foreground"
                      />
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex items-center gap-1.5">
                      {slaState === "breached" ? (
                        <Badge variant="danger">SLA breached</Badge>
                      ) : slaState === "warning" ? (
                        <Badge variant="warning">SLA due soon</Badge>
                      ) : null}
                      <Badge variant="purple">Action needed</Badge>
                    </div>
                    <InboxQuickActions
                      stepInstanceId={s.id}
                      stepType={stepType}
                      requestId={s.request.id}
                      referenceNumber={s.request.referenceNumber}
                    />
                  </div>
                </div>
              </Card>
            );
          })}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <p className="text-muted-foreground text-sm">
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(page - 1)}>Previous</Link>
                  </Button>
                ) : null}
                {page < totalPages ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={pageHref(page + 1)}>Next</Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
