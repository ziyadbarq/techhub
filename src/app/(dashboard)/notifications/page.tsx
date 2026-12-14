import Link from "next/link";
import { redirect } from "next/navigation";

import { AnimatedCount } from "@/components/ui/animated-count";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AutoRefresh } from "@/components/workflows/auto-refresh";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { getUserNotificationsPage } from "@/interface-adapters/queries/workflow-notifications.query";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";

import { NotificationsActions } from "@/app/(dashboard)/workflows/notifications/notifications-actions";

import { NotificationItemCard } from "./notification-item-card";
import {
  NotificationPreferencesPanel,
  type FormChannelPreference,
} from "./notification-preferences-panel";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

interface PageProps {
  searchParams: Promise<{
    unread?: string;
    page?: string;
  }>;
}

export default async function NotificationsPage(props: PageProps) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_NOTIFICATIONS_VIEW);

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?from=%2Fnotifications");

  const params = await props.searchParams;
  const onlyUnread = params.unread === "1";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const { notifications, total, unreadCount, forms, userPrefs, emails } =
    await getUserNotificationsPage({
      userId,
      onlyUnread,
      page,
      pageSize: PAGE_SIZE,
    });

  const emailed = new Set(emails.map(sameNotification));

  const prefMap = new Map(userPrefs.map((p) => [p.formId, p.channel]));
  const preferenceRows: FormChannelPreference[] = forms.map((f) => ({
    formId: f.id,
    formName: f.name,
    channel: prefMap.get(f.id) ?? "DEFAULT",
  }));

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const buildHref = (opts: { unread?: boolean; page?: number }) => {
    const next = new URLSearchParams();
    if (opts.unread) next.set("unread", "1");
    if (opts.page && opts.page > 1) next.set("page", String(opts.page));
    const q = next.toString();
    return `/notifications${q ? `?${q}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={20_000} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">
            TechHub Notifications
          </h1>
          <p className="text-base text-muted-foreground">
            {unreadCount > 0 ? (
              <>
                <AnimatedCount value={unreadCount} /> unread
              </>
            ) : (
              "You're all caught up."
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            variant={!onlyUnread ? "default" : "ghost"}
            size="sm"
          >
            <Link href={buildHref({ unread: false })}>All</Link>
          </Button>
          <Button
            asChild
            variant={onlyUnread ? "default" : "ghost"}
            size="sm"
          >
            <Link href={buildHref({ unread: true })}>
              Unread ({unreadCount})
            </Link>
          </Button>
          {unreadCount > 0 ? <NotificationsActions /> : null}
        </div>
      </header>

      <NotificationPreferencesPanel initial={preferenceRows} />

      {notifications.length === 0 ? (
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">
            {onlyUnread ? "No unread notifications." : "No notifications yet."}
          </p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {notifications.map((n) => (
            <li key={n.id}>
              <NotificationItemCard
                item={{
                  id: n.id,
                  subject: n.subject,
                  body: n.body,
                  readAt: n.readAt?.toISOString() ?? null,
                  createdAt: n.createdAt.toISOString(),
                  emailedToo: emailed.has(sameNotification(n)),
                  request: n.request
                    ? {
                        id: n.request.id,
                        referenceNumber: n.request.referenceNumber ?? "",
                        formName: n.request.form.name,
                      }
                    : null,
                }}
              />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={buildHref({ unread: onlyUnread, page: page - 1 })}>
                  ← Newer
                </Link>
              </Button>
            ) : null}
            {page < pages ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={buildHref({ unread: onlyUnread, page: page + 1 })}>
                  Older →
                </Link>
              </Button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

/** The same notification on another channel: same request, step and text. */
function sameNotification(n: {
  requestId: string | null;
  stepInstanceId: string | null;
  templateKey: string | null;
  subject: string;
}): string {
  return [n.requestId, n.stepInstanceId, n.templateKey, n.subject].join(
    "\u0001",
  );
}
