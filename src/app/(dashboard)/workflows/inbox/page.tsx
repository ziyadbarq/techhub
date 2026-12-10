import { Inbox as InboxIcon } from "lucide-react";
import Link from "next/link";

import { AnimatedCount, Badge, Card, LinkButton } from "@/components/design";
import { AutoRefresh } from "@/components/workflows/auto-refresh";
import { InboxQuickActions } from "@/components/workflows/inbox-quick-actions";
import { UserQuickCard } from "@/components/workflows/user-quick-card";
import { RequestSearchInput } from "@/app/(dashboard)/workflows/requests/request-search-input";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { prisma } from "@/infrastructure/database/prisma/client";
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

  const where = {
    status: "ACTIVE" as const,
    snapshots: { some: { userId } },
    request: {
      status: {
        notIn: ["ON_HOLD", "CLOSED", "CANCELLED"] as Array<
          "ON_HOLD" | "CLOSED" | "CANCELLED"
        >,
      },
      ...(q
        ? {
            OR: [
              {
                referenceNumber: { contains: q, mode: "insensitive" as const },
              },
              { form: { name: { contains: q, mode: "insensitive" as const } } },
              {
                requester: {
                  name: { contains: q, mode: "insensitive" as const },
                },
              },
              {
                requester: {
                  email: { contains: q, mode: "insensitive" as const },
                },
              },
            ],
          }
        : {}),
    },
  };

  const [totalCount, steps] = await Promise.all([
    prisma.stepInstance.count({ where }),
    prisma.stepInstance.findMany({
      where,
      include: {
        request: {
          select: {
            id: true,
            referenceNumber: true,
            status: true,
            createdAt: true,
            submittedAt: true,
            form: { select: { name: true } },
            requester: { select: { id: true, name: true, email: true } },
          },
        },
        workflowVersion: { select: { graphJson: true } },
      },
      orderBy: { activatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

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
          <h1 className="text-h2">Inbox</h1>
          <p className="text-subtitle text-slate max-w-2xl">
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
            <LinkButton href="/workflows/forms" variant="primary" size="sm">
              Submit a request
            </LinkButton>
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
                className="transition-shadow hover:shadow-[var(--shadow-2)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/workflows/requests/${s.request.id}`}
                      className="block"
                    >
                      <p className="text-caption text-stone font-mono">
                        {s.request.referenceNumber}
                      </p>
                      <h3 className="text-h5 text-ink mt-1 hover:underline">
                        {s.request.form.name}
                      </h3>
                      <p className="text-body-sm text-slate mt-1">
                        <span className="text-charcoal font-medium">
                          {stepNameByInstance.get(s.id)}
                        </span>
                        {s.activatedAt
                          ? ` · activated ${formatDateTimeWithTz(s.activatedAt)}`
                          : null}
                      </p>
                    </Link>
                    <p className="text-caption text-stone mt-1">
                      Requester:{" "}
                      <UserQuickCard
                        userId={s.request.requester.id}
                        name={
                          s.request.requester.name || s.request.requester.email
                        }
                        className="text-charcoal"
                      />
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex items-center gap-1.5">
                      {slaState === "breached" ? (
                        <Badge tone="danger">SLA breached</Badge>
                      ) : slaState === "warning" ? (
                        <Badge tone="yellow">SLA due soon</Badge>
                      ) : null}
                      <Badge tone="purple">Action needed</Badge>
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
                  <LinkButton
                    href={pageHref(page - 1)}
                    variant="secondary"
                    size="sm"
                  >
                    Previous
                  </LinkButton>
                ) : null}
                {page < totalPages ? (
                  <LinkButton
                    href={pageHref(page + 1)}
                    variant="secondary"
                    size="sm"
                  >
                    Next
                  </LinkButton>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
