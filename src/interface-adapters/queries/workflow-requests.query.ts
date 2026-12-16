/**
 * Workflow request view queries.
 *
 * Read models for the `/workflows/**` requester and approver pages. Pages call
 * these functions instead of querying Prisma directly.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { Prisma, RequestOutcome, RequestStatus } from "@/generated/prisma";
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
/** Request header with form, versions, requester, and hold reason, for the API detail route. */
export function findRequestForApi(id: string) {
  return getPrisma().request.findUnique({
    where: { id },
    include: {
      form: { select: { id: true, name: true } },
      formVersion: {
        select: { id: true, versionNumber: true, schemaJson: true },
      },
      workflowVersion: {
        select: { id: true, versionNumber: true, graphJson: true },
      },
      requester: { select: { id: true, name: true, email: true } },
      holdReason: { select: { id: true, key: true, label: true } },
    },
  });
}

export function findRequestIdentity(id: string) {
  return getPrisma().request.findUnique({
    where: { id },
    select: { id: true },
  });
}

export function findRequestRequesterSummary(id: string) {
  return getPrisma().request.findUnique({
    where: { id },
    select: { id: true, requesterId: true },
  });
}

/** Request id, reference number, and pinned workflow graph, for the timeline export. */
export function findRequestWithWorkflowGraph(id: string) {
  return getPrisma().request.findUnique({
    where: { id },
    select: {
      id: true,
      referenceNumber: true,
      workflowVersion: { select: { graphJson: true } },
    },
  });
}

export function listStepInstancesWithAssignees(requestId: string) {
  return getPrisma().stepInstance.findMany({
    where: { requestId },
    orderBy: { createdAt: "asc" },
    include: {
      snapshots: {
        select: {
          userId: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });
}

export function listRequestFieldValues(requestId: string) {
  return getPrisma().requestFieldValue.findMany({
    where: { requestId },
    select: { fieldKey: true, valueJson: true, updatedAt: true },
  });
}

export function listRequestComments(requestId: string) {
  return getPrisma().requestComment.findMany({
    where: { requestId },
    orderBy: { createdAt: "asc" },
    include: {
      author: { select: { id: true, name: true, email: true } },
      attachments: {
        select: {
          id: true,
          filename: true,
          contentType: true,
          byteSize: true,
          createdAt: true,
        },
      },
    },
  });
}

export function findCommentOnRequest(commentId: string, requestId: string) {
  return getPrisma().requestComment.findFirst({
    where: { id: commentId, requestId },
    select: { id: true },
  });
}

export function listRequestAttachments(requestId: string) {
  return getPrisma().requestAttachment.findMany({
    where: { requestId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      requestId: true,
      fieldKey: true,
      commentId: true,
      filename: true,
      contentType: true,
      byteSize: true,
      supersedesId: true,
      createdAt: true,
      uploadedBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export function findAttachmentOnRequest(
  attachmentId: string,
  requestId: string,
) {
  return getPrisma().requestAttachment.findFirst({
    where: { id: attachmentId, requestId },
    select: { id: true },
  });
}

export function listAuditEntriesWithActor(requestId: string) {
  return getPrisma().auditEntry.findMany({
    where: { requestId },
    orderBy: { createdAt: "asc" },
    include: {
      actor: { select: { id: true, name: true, email: true } },
    },
  });
}

export function listFieldHistory(requestId: string) {
  return getPrisma().fieldHistoryEntry.findMany({
    where: { requestId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      fieldKey: true,
      valueJson: true,
      auditEntryId: true,
      createdAt: true,
    },
  });
}

/** Active forms for the API catalog, by name. */
export function listActiveFormsForApi() {
  return getPrisma().form.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      referenceNumberFormat: true,
      publishedVersionId: true,
      updatedAt: true,
    },
    orderBy: { name: "asc" },
  });
}

export function findFormForApi(formId: string) {
  return getPrisma().form.findUnique({
    where: { id: formId },
    select: {
      id: true,
      name: true,
      description: true,
      referenceNumberFormat: true,
      isActive: true,
      publishedVersionId: true,
      workflowDefinitionId: true,
    },
  });
}

export function findPublishedFormVersion(versionId: string) {
  return getPrisma().formVersion.findUnique({
    where: { id: versionId },
    select: {
      id: true,
      versionNumber: true,
      schemaJson: true,
      publishedAt: true,
    },
  });
}

export function findFormIdentityWithName(formId: string) {
  return getPrisma().form.findUnique({
    where: { id: formId },
    select: { id: true, name: true },
  });
}

/** Exact lookup of a request on a form, for resolving a pre-selected link. */
export function findRequestOnFormForPicker(id: string, formId: string) {
  return getPrisma().request.findFirst({
    where: { id, formId },
    select: {
      id: true,
      referenceNumber: true,
      status: true,
      outcome: true,
      createdAt: true,
      requester: { select: { name: true, email: true } },
    },
  });
}

/** Requests on a form matching the picker search, newest first. */
export function listRequestsOnFormForPicker(input: {
  formId: string;
  q: string;
  includeFinal: boolean;
  take: number;
}) {
  const where: Prisma.RequestWhereInput = { formId: input.formId };
  if (input.q) {
    where.OR = [
      { referenceNumber: { contains: input.q, mode: "insensitive" } },
      { requester: { name: { contains: input.q, mode: "insensitive" } } },
      { requester: { email: { contains: input.q, mode: "insensitive" } } },
    ];
  }
  if (!input.includeFinal) {
    where.status = { notIn: ["CLOSED", "CANCELLED"] };
  }

  return getPrisma().request.findMany({
    where,
    select: {
      id: true,
      referenceNumber: true,
      status: true,
      outcome: true,
      createdAt: true,
      requester: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: input.take,
  });
}

/** Audit entries for the CSV export, oldest first; scoped to one request when `requestId` is given. */
export function listAuditEntriesForExport(input: {
  requestId: string | null;
  limit: number;
}) {
  return getPrisma().auditEntry.findMany({
    where: input.requestId ? { requestId: input.requestId } : {},
    orderBy: { createdAt: "asc" },
    include: {
      actor: { select: { name: true, email: true } },
      request: { select: { referenceNumber: true } },
    },
    take: input.limit,
  });
}

export function listSavedFilters(userId: string) {
  return getPrisma().savedFilter.findMany({
    where: { userId },
    orderBy: { name: "asc" },
  });
}

/** Files a person uploaded since `since` that no request has claimed yet. */
export function countPendingUploads(userId: string, since: Date) {
  return getPrisma().requestAttachment.count({
    where: {
      uploadedById: userId,
      requestId: null,
      createdAt: { gte: since },
    },
  });
}

export function findAttachmentForServe(id: string) {
  return getPrisma().requestAttachment.findUnique({
    where: { id },
    select: {
      requestId: true,
      uploadedById: true,
      filename: true,
      contentType: true,
      byteSize: true,
      storageRef: true,
    },
  });
}

/** Request fields the WAIT_FOR_EVENT callback needs to validate the call. */
export function findRequestForEventCallback(id: string) {
  return getPrisma().request.findUnique({
    where: { id },
    select: {
      id: true,
      formVersionId: true,
      workflowVersionId: true,
      status: true,
    },
  });
}

export function findWorkflowGraphJson(workflowVersionId: string) {
  return getPrisma().workflowVersion.findUnique({
    where: { id: workflowVersionId },
    select: { graphJson: true },
  });
}

export function findActiveStepInstance(requestId: string, stepKey: string) {
  return getPrisma().stepInstance.findFirst({
    where: { requestId, stepKey, status: "ACTIVE" },
    select: { id: true },
  });
}

/** Request list for the API, newest submission first. */
export function listRequestsForApi(input: {
  requesterId?: string;
  status?: RequestStatus;
  limit: number;
}) {
  return getPrisma().request.findMany({
    where: {
      ...(input.requesterId ? { requesterId: input.requesterId } : {}),
      ...(input.status ? { status: input.status } : {}),
    },
    include: {
      form: { select: { id: true, name: true } },
      requester: { select: { id: true, name: true, email: true } },
    },
    orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
    take: input.limit,
  });
}

/** Active steps assigned to the user, for the inbox API. */
export function listActiveInboxSteps(userId: string) {
  return getPrisma().stepInstance.findMany({
    where: {
      status: "ACTIVE",
      snapshots: { some: { userId } },
      request: {
        status: { notIn: ["ON_HOLD", "CLOSED", "CANCELLED"] },
      },
    },
    include: {
      request: {
        select: {
          id: true,
          referenceNumber: true,
          status: true,
          createdAt: true,
          form: { select: { id: true, name: true } },
          requester: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { activatedAt: "desc" },
    take: 100,
  });
}

export function countActiveInboxSteps(userId: string) {
  return getPrisma().stepInstance.count({
    where: {
      status: "ACTIVE",
      snapshots: { some: { userId } },
    },
  });
}

/** Published, active forms for the sidebar submission catalog. */
export function listSidebarSubmissionForms() {
  return getPrisma().form.findMany({
    where: {
      isActive: true,
      publishedVersionId: { not: null },
    },
    select: { id: true, name: true, description: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

/**
 * Active outcome codes for the close/cancel picker: global codes, plus the
 * form's own codes when `formId` is given.
 */
export function listSelectableOutcomeCodes(filters: {
  formId: string | null;
  genericOutcome: RequestOutcome | null;
}) {
  const { formId, genericOutcome } = filters;
  return getPrisma().outcomeCode.findMany({
    where: {
      isActive: true,
      ...(formId ? { OR: [{ formId }, { formId: null }] } : { formId: null }),
      ...(genericOutcome ? { genericOutcome } : {}),
    },
    orderBy: [{ formId: "desc" }, { key: "asc" }],
  });
}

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
    attachments,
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
    listRequestAttachments(requestId),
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
    attachments,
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
