import { Inbox as InboxIcon } from "lucide-react";
import { stepName } from "@/lib/workflows/builder/graph";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AnimatedCount, Badge, Card, LinkButton } from "@/components/design";
import { AutoRefresh } from "@/components/workflows/auto-refresh";
import { InboxQuickActions } from "@/components/workflows/inbox-quick-actions";
import { UserQuickCard } from "@/components/workflows/user-quick-card";
import { RequestSearchInput } from "@/app/(dashboard)/workflows/requests/request-search-input";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { formatDateTimeWithTz } from "@/lib/utils/date-format";

export const dynamic = "force-dynamic";

export default async function InboxPage(props: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_INBOX_VIEW);

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");

  const params = await props.searchParams;
  const q = (params.q ?? "").trim().slice(0, 200);

  const steps = await prisma.stepInstance.findMany({
    where: {
      status: "ACTIVE",
      snapshots: { some: { userId } },
      ...(q
        ? {
            request: {
              OR: [
                { referenceNumber: { contains: q, mode: "insensitive" } },
                { form: { name: { contains: q, mode: "insensitive" } } },
                { requester: { name: { contains: q, mode: "insensitive" } } },
                { requester: { email: { contains: q, mode: "insensitive" } } },
              ],
            },
          }
        : {}),
    },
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
  });

  // Resolve each step's type from the workflow graph so the quick-action
  // panel knows which buttons to surface.
  const stepTypeByInstance = new Map<string, string>();
  // …and its readable name, so the card says "Line manager approval" rather
  // than the internal key.
  const stepNameByInstance = new Map<string, string>();
  for (const s of steps) {
    const graph = s.workflowVersion.graphJson as {
      steps?: Array<{ key: string; type: string; name?: string }>;
    } | null;
    const def = graph?.steps?.find((g) => g.key === s.stepKey);
    stepTypeByInstance.set(s.id, def?.type ?? "");
    stepNameByInstance.set(s.id, stepName({ key: s.stepKey, name: def?.name }));
  }

  return (
    <div className="space-y-8">
      <AutoRefresh intervalMs={15_000} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <header className="space-y-1">
          <h1 className="text-h2">Inbox</h1>
          <p className="text-subtitle text-slate max-w-2xl">
            {steps.length === 0 ? (
              q ? (
                `No pending approvals match "${q}".`
              ) : (
                "Nothing is waiting on you."
              )
            ) : (
              <>
                <AnimatedCount value={steps.length} /> request
                {steps.length === 1 ? "" : "s"} waiting for your action.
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
                    <Badge tone="purple">Action needed</Badge>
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
        </div>
      )}
    </div>
  );
}
