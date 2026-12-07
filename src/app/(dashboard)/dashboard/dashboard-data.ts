/**
 * What the dashboard shows each person, and the workflow numbers behind it.
 *
 * Every card is decided here, on the server, from the person's feature flags
 * and permissions: a widget they can't use is not rendered at all (no empty
 * "0 assets" card for an employee who has no access to assets).
 */

import "server-only";

import type { RequestStatus } from "@/generated/prisma";
import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { isFeatureEnabled } from "@/lib/features/server";
import { hasPermission } from "@/lib/permissions/server";
import { stepName } from "@/lib/workflows/builder/graph";
import { quickFilterWhere } from "@/lib/workflows/request-list-filters";
import type {
  DashboardAccess,
  WorkflowSummary,
} from "@/components/dashboard/dashboard-types";

export async function loadDashboardAccess(
  userId: string | null,
): Promise<DashboardAccess> {
  const [
    workflowsOn,
    assetsOn,
    maintenanceOn,
    warrantiesOn,
    canInbox,
    canOwn,
    canSubmit,
    canViewAssets,
    canCreateAssets,
    canViewMaintenance,
    canViewWarranties,
  ] = await Promise.all([
    isFeatureEnabled(FEATURE_FLAGS.WORKFLOW_ENGINE),
    isFeatureEnabled(FEATURE_FLAGS.ASSETS),
    isFeatureEnabled(FEATURE_FLAGS.MAINTENANCE),
    isFeatureEnabled(FEATURE_FLAGS.WARRANTIES),
    hasPermission(PERMISSIONS.WORKFLOWS_INBOX_VIEW),
    // An ":own" permission: checked against the person's own requests.
    userId
      ? hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN, {
          resourceOwnerId: userId,
        })
      : Promise.resolve(false),
    hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT),
    hasPermission(PERMISSIONS.ASSETS_VIEW),
    hasPermission(PERMISSIONS.ASSETS_CREATE),
    hasPermission(PERMISSIONS.MAINTENANCE_SCHEDULES_VIEW),
    hasPermission(PERMISSIONS.WARRANTIES_VIEW),
  ]);

  return {
    workflows: workflowsOn && canInbox && canOwn,
    canSubmitRequests: workflowsOn && canSubmit,
    assets: assetsOn && canViewAssets,
    maintenance: maintenanceOn && canViewMaintenance,
    warranties: warrantiesOn && canViewWarranties,
    assetSetupGuide: assetsOn && canCreateAssets,
    recentActivity: assetsOn && canViewAssets,
  };
}

const WAITING_SHOWN = 6;
const MINE_SHOWN = 5;
const FORMS_SHOWN = 8;
const OPEN_STATUSES: RequestStatus[] = [
  "SUBMITTED",
  "IN_REVIEW",
  "IN_PROGRESS",
  "ON_HOLD",
];

/** "Pending": the person's requests that are still moving. */
const PENDING_STATUSES: RequestStatus[] = [...OPEN_STATUSES, "PENDING_REVIEW"];

export async function loadWorkflowSummary(
  userId: string,
  canSubmit: boolean,
): Promise<WorkflowSummary> {
  const waitingWhere = quickFilterWhere("waiting", userId);
  const [waitingCount, waitingRows, myCounts, mineRows, forms] =
    await Promise.all([
      prisma.request.count({ where: waitingWhere }),
      prisma.request.findMany({
        where: waitingWhere,
        select: {
          id: true,
          referenceNumber: true,
          workflowVersionId: true,
          form: { select: { name: true } },
          requester: { select: { name: true, email: true } },
          stepInstances: {
            where: { status: "ACTIVE", snapshots: { some: { userId } } },
            select: { stepKey: true, activatedAt: true },
            take: 1,
          },
        },
        // Oldest first: what has waited longest comes first.
        orderBy: { updatedAt: "asc" },
        take: WAITING_SHOWN,
      }),
      prisma.request.groupBy({
        by: ["status"],
        where: { requesterId: userId },
        _count: true,
      }),
      prisma.request.findMany({
        where: {
          requesterId: userId,
          status: { in: PENDING_STATUSES },
        },
        select: {
          id: true,
          referenceNumber: true,
          status: true,
          updatedAt: true,
          workflowVersionId: true,
          form: { select: { name: true } },
          stepInstances: {
            where: { status: "ACTIVE" },
            select: {
              stepKey: true,
              snapshots: {
                select: { user: { select: { name: true, email: true } } },
              },
            },
            take: 1,
          },
        },
        orderBy: { updatedAt: "desc" },
        take: MINE_SHOWN,
      }),
      canSubmit
        ? prisma.form.findMany({
            where: { isActive: true, publishedVersionId: { not: null } },
            select: { id: true, name: true, description: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            take: FORMS_SHOWN,
          })
        : Promise.resolve([]),
    ]);

  // Step names, from each pinned workflow version once.
  const versionIds = [
    ...new Set([...waitingRows, ...mineRows].map((r) => r.workflowVersionId)),
  ];
  const versions = versionIds.length
    ? await prisma.workflowVersion.findMany({
        where: { id: { in: versionIds } },
        select: { id: true, graphJson: true },
      })
    : [];
  const stepNameOf = (versionId: string, key: string) => {
    const graph = versions.find((v) => v.id === versionId)?.graphJson as {
      steps?: Array<{ key: string; name?: string }>;
    } | null;
    return stepName({
      key,
      name: graph?.steps?.find((s) => s.key === key)?.name,
    });
  };

  const count = (statuses: string[]) =>
    myCounts
      .filter((row) => statuses.includes(row.status))
      .reduce((sum, row) => sum + row._count, 0);

  const toMine = (r: (typeof mineRows)[number]) => {
    const step = r.stepInstances[0];
    return {
      id: r.id,
      reference: r.referenceNumber,
      formName: r.form.name,
      status: r.status,
      stepName: step ? stepNameOf(r.workflowVersionId, step.stepKey) : null,
      waitingFor: step
        ? step.snapshots.map((s) => s.user.name?.trim() || s.user.email)
        : [],
      updatedAt: r.updatedAt.toISOString(),
    };
  };

  return {
    waitingCount,
    waiting: waitingRows.map((r) => {
      const step = r.stepInstances[0];
      return {
        id: r.id,
        reference: r.referenceNumber,
        formName: r.form.name,
        requester: r.requester.name?.trim() || r.requester.email,
        stepName: step ? stepNameOf(r.workflowVersionId, step.stepKey) : "",
        since: step?.activatedAt?.toISOString() ?? null,
      };
    }),
    myOpenCount: count(OPEN_STATUSES),
    myReturnedCount: count(["DRAFT"]),
    myCompletedCount: count(["CLOSED"]),
    mine: mineRows.map(toMine),
    myPendingCount: count(PENDING_STATUSES),
    forms,
  };
}
