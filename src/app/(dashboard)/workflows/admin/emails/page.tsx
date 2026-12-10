import Link from "next/link";

import { Badge, LinkButton } from "@/components/design";
import type { Prisma } from "@/generated/prisma";
import { prisma } from "@/infrastructure/database/prisma/client";
import {
  WORKFLOW_EMAILS,
  isWorkflowEmailKey,
  type WorkflowEmailKey,
} from "@/infrastructure/services/workflow/workflow-emails";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { riyadhShortDay, riyadhTime } from "@/lib/workflows/timeline";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { EmailLogFilters } from "./email-log-filters";
import { EmailSwitches } from "./email-switches";
import { EmailsAccordion } from "./emails-accordion";
import { RetryEmailButton } from "./retry-email-button";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const RECENT_DAYS = 30;

interface PageProps {
  searchParams: Promise<{
    type?: string;
    status?: string;
    q?: string;
    page?: string;
  }>;
}

function emailLabel(key: string | null): string {
  if (isWorkflowEmailKey(key)) return WORKFLOW_EMAILS[key].label;
  return key ? "Form rule email" : "Other";
}

export default async function WorkflowEmailsPage(props: PageProps) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE);

  const params = await props.searchParams;
  const type = params.type ?? "";
  const status = params.status ?? "";
  const q = (params.q ?? "").trim().slice(0, 200);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const hasLogQuery = Boolean(type || status || q || params.page);

  const keys = Object.keys(WORKFLOW_EMAILS) as WorkflowEmailKey[];
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - RECENT_DAYS);

  const baseWhere: Prisma.NotificationWhereInput = {
    channel: "EMAIL",
    ...(type === "__other__"
      ? { OR: [{ templateKey: null }, { templateKey: { notIn: keys } }] }
      : type
        ? { templateKey: type }
        : {}),
    ...(q
      ? {
          AND: [
            {
              OR: [
                { emailTo: { contains: q, mode: "insensitive" } },
                { subject: { contains: q, mode: "insensitive" } },
                { user: { name: { contains: q, mode: "insensitive" } } },
                { user: { email: { contains: q, mode: "insensitive" } } },
                {
                  request: {
                    referenceNumber: { contains: q, mode: "insensitive" },
                  },
                },
              ],
            },
          ],
        }
      : {}),
  };

  const where: Prisma.NotificationWhereInput = {
    ...baseWhere,
    ...(status === "sent"
      ? { emailStatus: "SENT" }
      : status === "failed"
        ? { emailStatus: "FAILED" }
        : {}),
  };

  const [settings, recent, recentFailed, total, sentCount, failedCount, rows] =
    await Promise.all([
      prisma.workflowEmailSetting.findMany({
        select: { key: true, enabled: true },
      }),
      prisma.notification.groupBy({
        by: ["templateKey"],
        where: {
          channel: "EMAIL",
          emailStatus: "SENT",
          createdAt: { gte: since },
        },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      prisma.notification.groupBy({
        by: ["templateKey"],
        where: {
          channel: "EMAIL",
          emailStatus: "FAILED",
          createdAt: { gte: since },
        },
        _count: { _all: true },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: { ...baseWhere, emailStatus: "SENT" },
      }),
      prisma.notification.count({
        where: { ...baseWhere, emailStatus: "FAILED" },
      }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          createdAt: true,
          templateKey: true,
          subject: true,
          emailTo: true,
          emailStatus: true,
          emailError: true,
          user: { select: { name: true, email: true } },
          request: { select: { id: true, referenceNumber: true } },
        },
      }),
    ]);

  const enabled = new Map(settings.map((s) => [s.key, s.enabled]));
  const sent = new Map(recent.map((g) => [g.templateKey, g]));
  const failed = new Map(
    recentFailed.map((g) => [g.templateKey, g._count._all]),
  );

  const emailRows = keys.map((key) => {
    const info = WORKFLOW_EMAILS[key];
    const stats = sent.get(key);
    return {
      key,
      label: info.label,
      when: info.when,
      onlyIfAsked: !info.emailByDefault,
      enabled: enabled.get(key) ?? true,
      sentRecently: stats?._count._all ?? 0,
      failedRecently: failed.get(key) ?? 0,
      lastSent: stats?._max.createdAt
        ? `${riyadhShortDay(stats._max.createdAt)}, ${riyadhTime(stats._max.createdAt)}`
        : null,
    };
  });

  const onCount = emailRows.filter((r) => r.enabled).length;
  const offCount = emailRows.length - onCount;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (n: number) => {
    const next = new URLSearchParams();
    if (type) next.set("type", type);
    if (status) next.set("status", status);
    if (q) next.set("q", q);
    if (n > 1) next.set("page", String(n));
    const query = next.toString();
    return `/workflows/admin/emails${query ? `?${query}` : ""}`;
  };

  const defaultOpen = hasLogQuery ? ["log", "settings"] : ["settings", "log"];

  return (
    <div className="space-y-6">
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="space-y-1">
        <h1 className="text-h2">Workflow emails</h1>
        <p className="text-subtitle text-slate max-w-2xl">
          Turn each email on or off, and review what was sent. Off stops the
          email only — people still see the in-app notification.
        </p>
      </header>

      <EmailsAccordion
        defaultOpen={defaultOpen}
        settingsSummary={`${onCount} on · ${offCount} off`}
        settings={<EmailSwitches emails={emailRows} recentDays={RECENT_DAYS} />}
        logSummary={
          total === 0
            ? "Nothing matches"
            : `${total.toLocaleString("en")} email${total === 1 ? "" : "s"} · ${sentCount.toLocaleString("en")} sent · ${failedCount.toLocaleString("en")} failed`
        }
        log={
          <>
            <EmailLogFilters
              types={[
                ...keys.map((key) => ({
                  key,
                  label: WORKFLOW_EMAILS[key].label,
                })),
                { key: "__other__", label: "Form rule / other" },
              ]}
              type={type}
              status={status}
              q={q}
            />

            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)]">
                  <tr className="text-micro-uppercase text-stone">
                    <th className="px-4 py-3 font-medium">When</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">To</th>
                    <th className="px-4 py-3 font-medium">Request</th>
                    <th className="px-4 py-3 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="text-muted-foreground px-4 py-12 text-center"
                      >
                        {hasLogQuery
                          ? "No emails match these filters."
                          : "No emails sent yet."}
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-[var(--color-hairline-soft)] align-top last:border-0 hover:bg-[var(--color-surface-soft)]/50"
                      >
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="text-ink">
                            {riyadhShortDay(row.createdAt)}
                          </p>
                          <p className="text-muted-foreground text-xs tabular-nums">
                            {riyadhTime(row.createdAt)}
                          </p>
                        </td>
                        <td className="max-w-[20rem] px-4 py-3">
                          <p className="text-ink font-medium">
                            {emailLabel(row.templateKey)}
                          </p>
                          <p
                            className="text-muted-foreground truncate text-xs"
                            title={row.subject}
                          >
                            {row.subject}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-ink font-medium">
                            {row.user.name || row.user.email}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {row.emailTo ?? row.user.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {row.request ? (
                            <Link
                              href={`/workflows/requests/${row.request.id}`}
                              className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                            >
                              {row.request.referenceNumber}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="max-w-[16rem] px-4 py-3">
                          {row.emailStatus === "SENT" ? (
                            <Badge tone="success">Sent</Badge>
                          ) : row.emailStatus === "FAILED" ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Badge tone="danger">Not sent</Badge>
                                <RetryEmailButton notificationId={row.id} />
                              </div>
                              {row.emailError ? (
                                <p
                                  className="text-muted-foreground text-xs break-words"
                                  title={row.emailError}
                                >
                                  {row.emailError}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span
                              className="text-muted-foreground text-xs"
                              title="Sent before delivery results were recorded"
                            >
                              Not recorded
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {pages > 1 ? (
              <nav className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Page {page} of {pages}
                </span>
                <div className="flex gap-2">
                  {page > 1 ? (
                    <LinkButton
                      href={pageHref(page - 1)}
                      variant="ghost"
                      size="sm"
                    >
                      ← Newer
                    </LinkButton>
                  ) : null}
                  {page < pages ? (
                    <LinkButton
                      href={pageHref(page + 1)}
                      variant="ghost"
                      size="sm"
                    >
                      Older →
                    </LinkButton>
                  ) : null}
                </div>
              </nav>
            ) : null}
          </>
        }
      />
    </div>
  );
}
