/**
 * Workflow notification write operations.
 *
 * Persistence for the notification and watcher-preference API routes.
 */

import type { Prisma } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

/** Marks the user's unread in-app notifications as read. `ids` narrows the set. */
export async function markInAppNotificationsRead(
  userId: string,
  ids?: string[],
) {
  await getPrisma().notification.updateMany({
    where: {
      userId,
      channel: "IN_APP",
      readAt: null,
      ...(ids ? { id: { in: ids } } : {}),
    },
    data: { readAt: new Date() },
  });
}

export async function deleteWatcherChannelPreference(
  userId: string,
  formId: string,
) {
  await getPrisma().watcherChannelPreference.deleteMany({
    where: { userId, formId },
  });
}

export function upsertWatcherChannelPreference(
  userId: string,
  formId: string,
  channel: Prisma.WatcherChannelPreferenceCreateInput["channel"],
) {
  return getPrisma().watcherChannelPreference.upsert({
    where: { userId_formId: { userId, formId } },
    create: { userId, formId, channel },
    update: { channel },
    select: { formId: true, channel: true },
  });
}
