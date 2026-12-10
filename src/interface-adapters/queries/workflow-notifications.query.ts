/**
 * Notification view queries.
 *
 * Read models for the `/notifications` page: the person's in-app feed, the
 * email rows that match it, and their per-form channel preferences.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export interface UserNotificationsPageInput {
  userId: string;
  onlyUnread: boolean;
  page: number;
  pageSize: number;
}

export async function getUserNotificationsPage({
  userId,
  onlyUnread,
  page,
  pageSize,
}: UserNotificationsPageInput) {
  const prisma = getPrisma();
  const where = {
    userId,
    channel: "IN_APP" as const,
    ...(onlyUnread ? { readAt: null } : {}),
  };

  const [notifications, total, unreadCount, forms, userPrefs] =
    await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          request: {
            select: {
              id: true,
              referenceNumber: true,
              form: { select: { name: true } },
            },
          },
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: { userId, channel: "IN_APP", readAt: null },
      }),
      prisma.form.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.watcherChannelPreference.findMany({
        where: { userId },
        select: { formId: true, channel: true },
      }),
    ]);

  // Email rows over the same time window, so an in-app row that also went by
  // email can be tagged instead of listed twice.
  const oldest = notifications.at(-1)?.createdAt;
  const newest = notifications[0]?.createdAt;
  const emails =
    oldest && newest
      ? await prisma.notification.findMany({
          where: {
            userId,
            channel: "EMAIL",
            createdAt: { gte: oldest, lte: newest },
          },
          select: {
            requestId: true,
            stepInstanceId: true,
            templateKey: true,
            subject: true,
          },
        })
      : [];

  return { notifications, total, unreadCount, forms, userPrefs, emails };
}
