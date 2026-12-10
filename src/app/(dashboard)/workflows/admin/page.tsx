import Link from "next/link";

import {
  CalendarDays,
  CalendarOff,
  ChevronRight,
  Eye,
  FileText,
  KeyRound,
  Mail,
  PauseCircle,
  Tags,
  Undo2,
  UserRoundCog,
  Users,
  Workflow,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  PERMISSIONS,
  type PermissionKey,
} from "@/core/domain/value-objects/permission-key";
import { prisma } from "@/infrastructure/database/prisma/client";
import { hasPermission } from "@/lib/permissions/server";
import { requireWorkflowPage } from "@/lib/workflows/page-guard";

export const dynamic = "force-dynamic";

interface Section {
  href: string;
  title: string;
  body: string;
  icon: LucideIcon;
  permission: PermissionKey;
  badgeKey?:
    | "unpublishedForms"
    | "unpublishedWorkflows"
    | "activeDelegations"
    | "failedEmails";
}

// Grouped the way admins think about the engine, each with an icon, like
// TechHub's other settings hubs.
const GROUPS: ReadonlyArray<{ title: string; sections: Section[] }> = [
  {
    title: "Build",
    sections: [
      {
        href: "/workflows/admin/forms",
        title: "Forms",
        body: "Build form definitions, configure fields, draft and publish versions.",
        icon: FileText,
        permission: PERMISSIONS.WORKFLOWS_FORMS_VIEW,
        badgeKey: "unpublishedForms",
      },
      {
        href: "/workflows/designer",
        title: "Workflows",
        body: "Define the steps, routing, and assignment for each form.",
        icon: Workflow,
        permission: PERMISSIONS.WORKFLOWS_DEFINITIONS_VIEW,
        badgeKey: "unpublishedWorkflows",
      },
      {
        href: "/workflows/admin/access-services",
        title: "Access services",
        body: "The IT access service catalog used in workflow forms.",
        icon: KeyRound,
        permission: PERMISSIONS.WORKFLOWS_ACCESS_SERVICES_VIEW,
      },
    ],
  },
  {
    title: "Request rules",
    sections: [
      {
        href: "/workflows/admin/hold-reasons",
        title: "Hold reasons",
        body: "Reasons that can pause an in-flight request.",
        icon: PauseCircle,
        permission: PERMISSIONS.WORKFLOWS_HOLD_REASONS_MANAGE,
      },
      {
        href: "/workflows/admin/rejection-policies",
        title: "Rejection policies",
        body: "What happens when a request is rejected: full restart or resume.",
        icon: Undo2,
        permission: PERMISSIONS.WORKFLOWS_REJECTION_POLICIES_MANAGE,
      },
      {
        href: "/workflows/admin/outcome-codes",
        title: "Outcome codes",
        body: "Outcome labels attached when closing a request (e.g. rolled back, deferred).",
        icon: Tags,
        permission: PERMISSIONS.WORKFLOWS_OUTCOME_CODES_MANAGE,
      },
    ],
  },
  {
    title: "Scheduling",
    sections: [
      {
        href: "/workflows/admin/calendars",
        title: "Business calendars",
        body: "Working hours and holidays used by SLA computations.",
        icon: CalendarDays,
        permission: PERMISSIONS.WORKFLOWS_CALENDARS_MANAGE,
      },
      {
        href: "/workflows/admin/maintenance-windows",
        title: "Maintenance windows",
        body: "Recurring time ranges for Schedule steps.",
        icon: Wrench,
        permission: PERMISSIONS.WORKFLOWS_MAINTENANCE_WINDOWS_MANAGE,
      },
      {
        href: "/workflows/admin/blackout-periods",
        title: "Blackout periods",
        body: "Date ranges where Schedule steps must block, warn or ignore.",
        icon: CalendarOff,
        permission: PERMISSIONS.WORKFLOWS_BLACKOUT_PERIODS_MANAGE,
      },
    ],
  },
  {
    title: "People & notifications",
    sections: [
      {
        href: "/workflows/admin/users",
        title: "Users",
        body: "Members of this organisation, their roles, and current activity.",
        icon: Users,
        permission: PERMISSIONS.WORKFLOWS_FORMS_VIEW,
      },
      {
        href: "/workflows/admin/delegations",
        title: "Delegations",
        body: "Out-of-office routing: assignments redirect to the delegate.",
        icon: UserRoundCog,
        permission: PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE,
        badgeKey: "activeDelegations",
      },
      {
        href: "/workflows/admin/watcher-subscriptions",
        title: "Watcher subscriptions",
        body: "Auto-watch every request from a form for everyone in a role.",
        icon: Eye,
        permission: PERMISSIONS.WORKFLOWS_WATCHERS_MANAGE,
      },
      {
        href: "/workflows/admin/email-templates",
        title: "Email templates",
        body: "Subject and HTML body used by the notification dispatcher.",
        icon: Mail,
        permission: PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE,
      },
      {
        href: "/workflows/admin/emails",
        title: "Workflow emails",
        body: "Turn each email on or off, and review who was emailed.",
        icon: Mail,
        permission: PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE,
        badgeKey: "failedEmails",
      },
    ],
  },
];

export default async function AdminOverviewPage() {
  await requireWorkflowPage(PERMISSIONS.WORKFLOWS_FORMS_VIEW);

  const uniquePermissions = Array.from(
    new Set(GROUPS.flatMap((g) => g.sections.map((s) => s.permission))),
  );
  const permissionEntries = await Promise.all(
    uniquePermissions.map(
      async (perm) => [perm, await hasPermission(perm)] as const,
    ),
  );
  const allowedPermissions = new Set(
    permissionEntries.filter(([, ok]) => ok).map(([perm]) => perm),
  );

  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    unpublishedForms,
    unpublishedWorkflows,
    activeDelegations,
    failedEmails,
  ] = await Promise.all([
    allowedPermissions.has(PERMISSIONS.WORKFLOWS_FORMS_VIEW)
      ? prisma.form.count({ where: { publishedVersionId: null } })
      : Promise.resolve(0),
    allowedPermissions.has(PERMISSIONS.WORKFLOWS_DEFINITIONS_VIEW)
      ? prisma.workflowDefinition.count({ where: { publishedVersionId: null } })
      : Promise.resolve(0),
    allowedPermissions.has(PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE)
      ? prisma.delegation.count({
          where: {
            isActive: true,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gte: now } }],
          },
        })
      : Promise.resolve(0),
    allowedPermissions.has(PERMISSIONS.WORKFLOWS_EMAIL_TEMPLATES_MANAGE)
      ? prisma.notification.count({
          where: {
            channel: "EMAIL",
            emailStatus: "FAILED",
            createdAt: { gte: oneDayAgo },
          },
        })
      : Promise.resolve(0),
  ]);

  const badges: Record<
    NonNullable<Section["badgeKey"]>,
    { label: string; variant: "secondary" | "destructive" } | null
  > = {
    unpublishedForms:
      unpublishedForms > 0
        ? { label: `${unpublishedForms} draft`, variant: "secondary" }
        : null,
    unpublishedWorkflows:
      unpublishedWorkflows > 0
        ? { label: `${unpublishedWorkflows} draft`, variant: "secondary" }
        : null,
    activeDelegations:
      activeDelegations > 0
        ? { label: `${activeDelegations} active`, variant: "secondary" }
        : null,
    failedEmails:
      failedEmails > 0
        ? { label: `${failedEmails} failed (24h)`, variant: "destructive" }
        : null,
  };

  const visibleGroups = GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((s) =>
      allowedPermissions.has(s.permission),
    ),
  })).filter((group) => group.sections.length > 0);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-h1">Workflow Admin</h1>
        <p className="text-subtitle text-slate max-w-2xl">
          Forms, workflows and the settings every request is routed by.
        </p>
      </header>

      {visibleGroups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-muted-foreground text-sm font-medium">
            {group.title}
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.sections.map((section) => {
              const Icon = section.icon;
              const badge = section.badgeKey ? badges[section.badgeKey] : null;
              return (
                <Link
                  key={section.href}
                  href={section.href}
                  className="group bg-card hover:bg-muted/40 flex items-start gap-4 rounded-xl border p-4 shadow-sm transition-colors"
                >
                  <div className="bg-muted text-foreground grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{section.title}</p>
                      {badge ? (
                        <Badge variant={badge.variant} className="text-[11px]">
                          {badge.label}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-sm">
                      {section.body}
                    </p>
                  </div>
                  <ChevronRight className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
