/**
 * Workflow request view queries.
 *
 * Read models for the `/workflows/**` requester and approver pages. Pages call
 * these functions instead of querying Prisma directly.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import {
  quickFilterWhere,
  requestSearchWhere,
  type QuickFilter,
} from "@/lib/workflows/request-list-filters";
import { requestListScopeWhere } from "@/lib/workflows/request-list-scope";
import { STEP_DECISION_ACTIONS } from "@/lib/workflows/step-people";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export interface InboxPageInput {
  userId: string;
  q: string;
  page: number;
  pageSize: number;
}

/** Active steps waiting on this person, newest activation first. */
export async function getInboxPage({
  userId,
  q,
  page,
  pageSize,
}: InboxPageInput) {
  const prisma = getPrisma();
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
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { totalCount, steps };
}

/** Forms a requester can start: active, published, with a published approval path. */
export function listSubmittableForms(q: string) {
  return getPrisma().form.findMany({
    // A form whose approval path isn't published can't be submitted (the
    // engine refuses it), so employees shouldn't be offered it.
    where: {
      isActive: true,
      publishedVersionId: { not: null },
      workflowDefinition: { publishedVersionId: { not: null } },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      description: true,
      publishedVersionId: true,
    },
    orderBy: { name: "asc" },
  });
}

export interface RequestsListInput {
  userId: string;
  scope: Parameters<typeof requestListScopeWhere>[0];
  filter: QuickFilter;
  formIdFilter: string | null;
  query: string;
  requestedPage: number;
  pageSize: number;
}

/** One page of the requests list, with the quick-filter counts and filter options around it. */
export async function getRequestsListPage({
  userId,
  scope,
  filter,
  formIdFilter,
  query,
  requestedPage,
  pageSize,
}: RequestsListInput) {
  const prisma = getPrisma();

  // The "My forms" tab is offered to the form's people only.
  const hasForms = !!(await prisma.formMember.findFirst({
    where: { userId },
    select: { id: true },
  }));

  // Scope, form and search: what the counts are counted within.
  const base = {
    AND: [
      requestListScopeWhere(scope, userId),
      formIdFilter ? { formId: formIdFilter } : {},
      requestSearchWhere(query),
    ],
  };

  const listWhere = { AND: [base, quickFilterWhere(filter, userId)] };
  const listTotal = await prisma.request.count({ where: listWhere });
  const pageCount = Math.max(1, Math.ceil(listTotal / pageSize));
  const page = Math.min(requestedPage, pageCount);

  const [
    requests,
    byStatus,
    waitingCount,
    unassignedCount,
    savedFilters,
    formsForFilter,
  ] = await Promise.all([
    prisma.request.findMany({
      where: listWhere,
      include: {
        form: { select: { name: true } },
        requester: { select: { id: true, name: true, email: true } },
        holdReason: { select: { label: true } },
        stepInstances: {
          where: { status: "ACTIVE" },
          select: {
            stepKey: true,
            snapshots: {
              select: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.request.groupBy({ by: ["status"], where: base, _count: true }),
    prisma.request.count({
      where: { AND: [base, quickFilterWhere("waiting", userId)] },
    }),
    prisma.request.count({
      where: { AND: [base, quickFilterWhere("unassigned", userId)] },
    }),
    prisma.savedFilter.findMany({
      where: { userId },
      orderBy: { name: "asc" },
    }),
    prisma.form.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  // Step names, from each pinned workflow version once.
  const versionIds = [...new Set(requests.map((r) => r.workflowVersionId))];
  const versions = versionIds.length
    ? await prisma.workflowVersion.findMany({
        where: { id: { in: versionIds } },
        select: { id: true, graphJson: true },
      })
    : [];

  return {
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
  };
}

/** A request with the form, versions and labels its detail page shows. */
export function findRequestForDetail(id: string) {
  return getPrisma().request.findFirst({
    where: { id },
    include: {
      form: { select: { id: true, name: true } },
      formVersion: { select: { schemaJson: true, versionNumber: true } },
      workflowVersion: { select: { graphJson: true, versionNumber: true } },
      requester: { select: { id: true, name: true, email: true } },
      holdReason: { select: { key: true, label: true } },
      outcomeCode: { select: { key: true, label: true } },
    },
  });
}

/** Everything the request detail page reads beside the request; call only after the access check. */
export async function getRequestDetailRecords(requestId: string) {
  const prisma = getPrisma();
  const [
    stepInstances,
    fieldValuesRows,
    orgUsers,
    holdReasons,
    requesterSnapshot,
    serviceSnapshots,
    decisions,
    roles,
  ] = await Promise.all([
    prisma.stepInstance.findMany({
      where: { requestId },
      orderBy: { createdAt: "asc" },
      include: {
        snapshots: {
          select: {
            viaDelegationChainJson: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    }),
    prisma.requestFieldValue.findMany({
      where: { requestId },
      select: { fieldKey: true, valueJson: true },
    }),
    prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.holdReason.findMany({
      where: { isActive: true },
      select: { id: true, label: true },
    }),
    prisma.requesterIdentitySnapshot.findUnique({
      where: { requestId },
    }),
    prisma.accessServiceRequestSnapshot.findMany({
      where: { requestId },
      include: {
        assigneeRows: {
          select: { userId: true, userName: true, userEmail: true, role: true },
        },
      },
    }),
    // Who each step is for: who acted, who it waits for, who it goes to next.
    prisma.auditEntry.findMany({
      where: { requestId, action: { in: STEP_DECISION_ACTIONS } },
      orderBy: { createdAt: "asc" },
      select: {
        stepInstanceId: true,
        action: true,
        payloadJson: true,
        actor: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.role.findMany({
      select: { id: true, name: true, displayName: true },
    }),
  ]);

  return {
    stepInstances,
    fieldValuesRows,
    orgUsers,
    holdReasons,
    requesterSnapshot,
    serviceSnapshots,
    decisions,
    roles,
  };
}

/** The request fields the timeline page needs before its access check. */
export function findRequestForTimeline(id: string) {
  return getPrisma().request.findFirst({
    where: { id },
    select: {
      id: true,
      referenceNumber: true,
      requesterId: true,
      form: { select: { name: true } },
      formVersion: { select: { schemaJson: true } },
      workflowVersion: { select: { graphJson: true } },
    },
  });
}

/** Audit, field history and access-service snapshots behind the timeline; call only after the access check. */
export async function getRequestTimelineRecords(requestId: string) {
  const prisma = getPrisma();
  const [auditEntries, fieldHistory, serviceSnapshots] = await Promise.all([
    prisma.auditEntry.findMany({
      where: { requestId },
      orderBy: { createdAt: "asc" },
      include: { actor: { select: { id: true, name: true, email: true } } },
    }),
    prisma.fieldHistoryEntry.findMany({
      where: { requestId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        fieldKey: true,
        valueJson: true,
        auditEntryId: true,
        createdAt: true,
      },
    }),
    prisma.accessServiceRequestSnapshot.findMany({
      where: { requestId },
      select: {
        sourceFieldKey: true,
        accessServiceId: true,
        serviceName: true,
      },
    }),
  ]);

  return { auditEntries, fieldHistory, serviceSnapshots };
}

/** Current names of access services, for lookups the request snapshot doesn't cover. */
export function findAccessServiceNames(ids: string[]) {
  return getPrisma().accessService.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
}

/** Linked requests for REQUEST_LINK fields: reference numbers and title-like values. */
export function findLinkedRequestSummaries(ids: string[]) {
  return getPrisma().request.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      referenceNumber: true,
      fieldValues: {
        where: { fieldKey: { in: ["title", "name", "summary"] } },
        select: { fieldKey: true, valueJson: true },
      },
    },
  });
}
