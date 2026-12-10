/**
 * Workflow Admin View Queries.
 *
 * Read models for the `/workflows/admin/**` dashboard pages. Pages call these
 * functions instead of querying Prisma directly; each function batches its
 * reads with `Promise.all` where the page needs several collections.
 */

import {
  WORKFLOW_EMAILS,
  type WorkflowEmailKey,
} from "@/core/domain/workflow/workflow-email-catalog";
import type {
  IWorkflowEmailPreviewService,
  WorkflowEmailSample,
} from "@/core/services/workflow-email-preview.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { Prisma } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export function listBlackoutPeriods() {
  return getPrisma().blackoutPeriod.findMany({
    orderBy: { startsAt: "asc" },
  });
}

export function listCalendars() {
  return getPrisma().calendar.findMany({
    orderBy: { name: "asc" },
  });
}

export function listHoldReasons() {
  return getPrisma().holdReason.findMany({
    orderBy: { label: "asc" },
  });
}

export function listMaintenanceWindows() {
  return getPrisma().maintenanceWindow.findMany({
    orderBy: { name: "asc" },
  });
}

export function listRejectionPolicies() {
  return getPrisma().rejectionPolicy.findMany({
    orderBy: { name: "asc" },
  });
}

export async function listOutcomeCodesWithForms() {
  const prisma = getPrisma();
  const [codes, forms] = await Promise.all([
    prisma.outcomeCode.findMany({
      include: { form: { select: { id: true, name: true } } },
      orderBy: { key: "asc" },
    }),
    prisma.form.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { codes, forms };
}

export function listAdminWorkflowDefinitions() {
  return getPrisma().workflowDefinition.findMany({
    include: {
      publishedVersion: { select: { versionNumber: true } },
      _count: { select: { versions: true, forms: true } },
    },
    orderBy: { name: "asc" },
  });
}

export function listAdminForms() {
  return getPrisma().form.findMany({
    include: {
      workflowDefinition: {
        select: { id: true, name: true, publishedVersionId: true },
      },
      publishedVersion: { select: { id: true, versionNumber: true } },
      _count: { select: { versions: true, requests: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function listNewFormWorkflowOptions() {
  return getPrisma().workflowDefinition.findMany({
    select: {
      id: true,
      name: true,
      publishedVersion: { select: { versionNumber: true } },
      _count: { select: { forms: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function listEmailTemplates() {
  return getPrisma().emailTemplate.findMany({
    orderBy: { key: "asc" },
  });
}

export async function listDelegationsWithUsers() {
  const prisma = getPrisma();
  const [delegations, users] = await Promise.all([
    prisma.delegation.findMany({
      include: {
        fromUser: { select: { id: true, name: true, email: true } },
        toUser: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return { delegations, users };
}

/** Form list shape for the admin forms API (includes the published timestamp). */
export function listAdminFormSummaries() {
  return getPrisma().form.findMany({
    include: {
      workflowDefinition: { select: { id: true, name: true } },
      publishedVersion: {
        select: { id: true, versionNumber: true, publishedAt: true },
      },
      _count: { select: { versions: true, requests: true } },
    },
    orderBy: { name: "asc" },
  });
}

export function findFormWithVersions(formId: string) {
  return getPrisma().form.findUnique({
    where: { id: formId },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          status: true,
          publishedAt: true,
          createdAt: true,
        },
      },
      workflowDefinition: { select: { id: true, name: true } },
    },
  });
}

/** Flags the admin form writes check before changing a form. */
export function findFormWriteFlags(formId: string) {
  return getPrisma().form.findUnique({
    where: { id: formId },
    select: { id: true, isBuiltIn: true, publishedVersionId: true },
  });
}

export function findWorkflowDefinitionIdentity(id: string) {
  return getPrisma().workflowDefinition.findUnique({
    where: { id },
    select: { id: true },
  });
}

export function findEmailTemplateIdByKey(key: string) {
  return getPrisma().emailTemplate.findUnique({
    where: { key },
    select: { id: true },
  });
}

export function findRoleIdentity(id: string) {
  return getPrisma().role.findUnique({
    where: { id },
    select: { id: true },
  });
}

export function findLatestDraftVersion(formId: string) {
  return getPrisma().formVersion.findFirst({
    where: { formId, status: "DRAFT" },
    orderBy: { versionNumber: "desc" },
  });
}

export function listFormNotificationBindings(formId: string) {
  return getPrisma().formNotificationBinding.findMany({
    where: { formId },
    orderBy: { createdAt: "asc" },
    include: { role: { select: { id: true, name: true } } },
  });
}

export function findFormNotificationBinding(id: string, formId: string) {
  return getPrisma().formNotificationBinding.findFirst({
    where: { id, formId },
    select: { id: true },
  });
}

/** Workflow list shape for the admin definitions API (includes the published timestamp). */
export function listAdminWorkflowDefinitionSummaries() {
  return getPrisma().workflowDefinition.findMany({
    include: {
      publishedVersion: {
        select: { id: true, versionNumber: true, publishedAt: true },
      },
      _count: { select: { versions: true, forms: true } },
    },
    orderBy: { name: "asc" },
  });
}

export function findWorkflowWithVersions(workflowId: string) {
  return getPrisma().workflowDefinition.findUnique({
    where: { id: workflowId },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          status: true,
          publishedAt: true,
          createdAt: true,
        },
      },
      forms: { select: { id: true, name: true } },
    },
  });
}

/** Flags the admin workflow writes check before changing a definition. */
export function findWorkflowWriteFlags(workflowId: string) {
  return getPrisma().workflowDefinition.findUnique({
    where: { id: workflowId },
    select: { id: true, isBuiltIn: true, publishedVersionId: true },
  });
}

export function findLatestDraftWorkflowVersion(workflowId: string) {
  return getPrisma().workflowVersion.findFirst({
    where: { workflowDefinitionId: workflowId, status: "DRAFT" },
    orderBy: { versionNumber: "desc" },
  });
}

/** Each form linked to the workflow, with the schema of its latest version. */
export function listLinkedFormLatestSchemas(workflowId: string) {
  return getPrisma().form.findMany({
    where: { workflowDefinitionId: workflowId },
    select: {
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        select: { schemaJson: true },
      },
    },
  });
}

export function listOutcomeCodes() {
  return getPrisma().outcomeCode.findMany({
    include: { form: { select: { id: true, name: true } } },
    orderBy: { key: "asc" },
  });
}

export function listDelegations() {
  return getPrisma().delegation.findMany({
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export function listWatcherSubscriptions() {
  return getPrisma().watcherSubscription.findMany({
    include: {
      form: { select: { id: true, name: true } },
      role: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/** The people on a form, oldest first. */
export function listFormMembers(formId: string) {
  return getPrisma().formMember.findMany({
    where: { formId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function formExists(id: string): Promise<boolean> {
  const form = await getPrisma().form.findUnique({
    where: { id },
    select: { id: true },
  });
  return form !== null;
}

export async function listWatcherSubscriptionsWithOptions() {
  const prisma = getPrisma();
  const [subs, forms, roles] = await Promise.all([
    prisma.watcherSubscription.findMany({
      include: {
        form: { select: { id: true, name: true } },
        role: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.form.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.role.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { subs, forms, roles };
}

export async function listAdminUserRows() {
  const prisma = getPrisma();
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      roles: { select: { role: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });

  const allRoles = await prisma.role.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const userIds = users.map((m) => m.id);
  const [activeAssignments, openRequests, delegationsFrom, delegationsTo] =
    await Promise.all([
      prisma.assigneeSnapshot.groupBy({
        by: ["userId"],
        where: {
          userId: { in: userIds },
          stepInstance: { status: "ACTIVE" },
        },
        _count: { _all: true },
      }),
      prisma.request.groupBy({
        by: ["requesterId"],
        where: {
          requesterId: { in: userIds },
          status: { notIn: ["CLOSED", "CANCELLED"] },
        },
        _count: { _all: true },
      }),
      prisma.delegation.groupBy({
        by: ["fromUserId"],
        where: { fromUserId: { in: userIds }, isActive: true },
        _count: { _all: true },
      }),
      prisma.delegation.groupBy({
        by: ["toUserId"],
        where: { toUserId: { in: userIds }, isActive: true },
        _count: { _all: true },
      }),
    ]);

  const assignmentCount = new Map(
    activeAssignments.map((g) => [g.userId, g._count._all]),
  );
  const openCount = new Map(
    openRequests.map((g) => [g.requesterId, g._count._all]),
  );
  const delegFromCount = new Map(
    delegationsFrom.map((g) => [g.fromUserId, g._count._all]),
  );
  const delegToCount = new Map(
    delegationsTo.map((g) => [g.toUserId, g._count._all]),
  );

  const rows = users.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    createdAt: m.createdAt.toISOString(),
    roleIds: m.roles.map((r) => r.role.id),
    roleNames: m.roles.map((r) => r.role.name),
    openRequests: openCount.get(m.id) ?? 0,
    activeAssignments: assignmentCount.get(m.id) ?? 0,
    delegationsFrom: delegFromCount.get(m.id) ?? 0,
    delegationsTo: delegToCount.get(m.id) ?? 0,
  }));

  return { rows, allRoles, userCount: users.length };
}

export async function getWorkflowBuilderContext(workflowId: string) {
  const prisma = getPrisma();
  const def = await prisma.workflowDefinition.findFirst({
    where: { id: workflowId },
    include: {
      versions: {
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          status: true,
          publishedAt: true,
        },
      },
      forms: { select: { id: true, name: true } },
      publishedVersion: { select: { versionNumber: true, graphJson: true } },
    },
  });
  if (!def) return null;

  const [users, roles, accessServices, emailTemplates, forms] =
    await Promise.all([
      prisma.user.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.role.findMany({
        where: { isActive: true },
        select: { id: true, name: true, displayName: true },
        orderBy: { name: "asc" },
      }),
      // Offered to the AI assistant so it can route steps at the people who
      // own a service rather than at a fixed role.
      prisma.accessService.findMany({
        where: { isActive: true },
        select: { name: true },
        orderBy: { name: "asc" },
      }),
      // Pickers for Send email and Sub-request steps, instead of typed keys/ids.
      prisma.emailTemplate.findMany({
        select: { key: true, subject: true },
        orderBy: { key: "asc" },
      }),
      prisma.form.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

  return { def, users, roles, accessServices, emailTemplates, forms };
}

export async function getFormBuilderContext(formId: string) {
  const prisma = getPrisma();
  const form = await prisma.form.findFirst({
    where: { id: formId },
    include: {
      workflowDefinition: {
        select: { id: true, name: true },
      },
      versions: {
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          status: true,
          publishedAt: true,
        },
      },
      publishedVersion: {
        select: { id: true, versionNumber: true, schemaJson: true },
      },
      _count: { select: { requests: true, versions: true } },
    },
  });
  if (!form) return null;

  // Sibling forms — used as targets for REQUEST_LINK fields.
  const siblingForms = await prisma.form.findMany({
    where: {
      id: { not: form.id },
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  // Offered to the AI assistant so a LOOKUP field can point at the catalog.
  const accessServices = await prisma.accessService.findMany({
    where: { isActive: true },
    select: { name: true },
    orderBy: { name: "asc" },
  });

  // All workflow definitions — for the inline workflow picker.
  const workflows = await prisma.workflowDefinition.findMany({
    select: {
      id: true,
      name: true,
      publishedVersion: { select: { versionNumber: true } },
    },
    orderBy: { name: "asc" },
  });

  return { form, siblingForms, accessServices, workflows };
}

export async function getFormPeopleContext(formId: string) {
  const prisma = getPrisma();
  const form = await prisma.form.findFirst({
    where: { id: formId },
    select: { id: true, name: true, isBuiltIn: true },
  });
  if (!form) return null;

  const [people, members] = await Promise.all([
    prisma.person.findMany({
      where: { isActive: true, isExcluded: false },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        email: true,
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
    prisma.formMember.findMany({
      where: { formId: form.id },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  return { form, people, members };
}

export async function getFormNotificationsContext(formId: string) {
  const prisma = getPrisma();
  const form = await prisma.form.findFirst({
    where: { id: formId },
    select: { id: true, name: true, isBuiltIn: true },
  });
  if (!form) return null;

  const [emailTemplates, roles] = await Promise.all([
    prisma.emailTemplate.findMany({
      select: { id: true, key: true, subject: true },
      orderBy: { key: "asc" },
    }),
    prisma.role.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const bindings = await prisma.formNotificationBinding.findMany({
    where: { formId: form.id },
    include: { role: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });

  return { form, emailTemplates, roles, bindings };
}

/** Built-in workflow email samples, rendered by the infrastructure preview service. */
export function listWorkflowEmailSamples(): WorkflowEmailSample[] {
  return getContainer()
    .get<IWorkflowEmailPreviewService>(DI_TOKENS.IWorkflowEmailPreviewService)
    .samples();
}

export interface WorkflowEmailLogFilters {
  type: string;
  status: string;
  q: string;
  page: number;
  pageSize: number;
  recentDays: number;
}

/** Built-in email switches with recent delivery stats, plus one page of the email log. */
export async function getWorkflowEmailsOverview(
  filters: WorkflowEmailLogFilters,
) {
  const prisma = getPrisma();
  const { type, status, q, page, pageSize, recentDays } = filters;
  const keys = Object.keys(WORKFLOW_EMAILS) as WorkflowEmailKey[];
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - recentDays);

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
        skip: (page - 1) * pageSize,
        take: pageSize,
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
      lastSentAt: stats?._max.createdAt ?? null,
    };
  });

  return {
    emailRows,
    rows,
    total,
    sentCount,
    failedCount,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export interface WorkflowAdminOverviewAccess {
  forms: boolean;
  definitions: boolean;
  delegations: boolean;
  emails: boolean;
}

/** Badge counts for the Workflow Admin hub; each count is skipped when the viewer lacks access. */
export async function getWorkflowAdminOverviewCounts(
  access: WorkflowAdminOverviewAccess,
) {
  const prisma = getPrisma();
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [
    unpublishedForms,
    unpublishedWorkflows,
    activeDelegations,
    failedEmails,
  ] = await Promise.all([
    access.forms
      ? prisma.form.count({ where: { publishedVersionId: null } })
      : Promise.resolve(0),
    access.definitions
      ? prisma.workflowDefinition.count({
          where: { publishedVersionId: null },
        })
      : Promise.resolve(0),
    access.delegations
      ? prisma.delegation.count({
          where: {
            isActive: true,
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gte: now } }],
          },
        })
      : Promise.resolve(0),
    access.emails
      ? prisma.notification.count({
          where: {
            channel: "EMAIL",
            emailStatus: "FAILED",
            createdAt: { gte: oneDayAgo },
          },
        })
      : Promise.resolve(0),
  ]);

  return {
    unpublishedForms,
    unpublishedWorkflows,
    activeDelegations,
    failedEmails,
  };
}
