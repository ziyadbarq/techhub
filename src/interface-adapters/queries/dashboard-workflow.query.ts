/**
 * Dashboard workflow view queries.
 *
 * Batches the workflow reads behind the dashboard's "waiting on me", "mine"
 * and "new request" cards. The caller decides what each card shows.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { Prisma, RequestStatus } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export interface DashboardWorkflowQueryInput {
  userId: string;
  canSubmit: boolean;
  waitingWhere: Prisma.RequestWhereInput;
  waitingShown: number;
  mineShown: number;
  formsListed: number;
  pendingStatuses: RequestStatus[];
}

export async function getDashboardWorkflowData({
  userId,
  canSubmit,
  waitingWhere,
  waitingShown,
  mineShown,
  formsListed,
  pendingStatuses,
}: DashboardWorkflowQueryInput) {
  const prisma = getPrisma();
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
        take: waitingShown,
      }),
      prisma.request.groupBy({
        by: ["status"],
        where: { requesterId: userId },
        _count: true,
      }),
      prisma.request.findMany({
        where: {
          requesterId: userId,
          status: { in: pendingStatuses },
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
        take: mineShown,
      }),
      canSubmit
        ? prisma.form.findMany({
            where: { isActive: true, publishedVersionId: { not: null } },
            select: { id: true, name: true, description: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            take: formsListed,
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

  return { waitingCount, waitingRows, myCounts, mineRows, forms, versions };
}
