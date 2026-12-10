/**
 * Workflow request write operations that do not go through the engine:
 * discussion comments and file attachments on a request.
 */

import type { Prisma } from "@/generated/prisma";
import type { PrismaClient } from "@/generated/prisma/server";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export function createRequestComment(
  data: Prisma.RequestCommentUncheckedCreateInput,
) {
  return getPrisma().requestComment.create({ data });
}

export function upsertSavedFilter(input: {
  userId: string;
  name: string;
  filter: Prisma.InputJsonValue;
}) {
  return getPrisma().savedFilter.upsert({
    where: { userId_name: { userId: input.userId, name: input.name } },
    update: { filterJson: input.filter },
    create: {
      userId: input.userId,
      name: input.name,
      filterJson: input.filter,
    },
  });
}

/** Deletes only the caller's own filter; returns false when it is not theirs. */
export async function deleteSavedFilterForUser(
  id: string,
  userId: string,
): Promise<boolean> {
  const prisma = getPrisma();
  const existing = await prisma.savedFilter.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) return false;
  await prisma.savedFilter.delete({ where: { id } });
  return true;
}

export function createRequestAttachment(
  data: Prisma.RequestAttachmentUncheckedCreateInput,
) {
  return getPrisma().requestAttachment.create({ data });
}
