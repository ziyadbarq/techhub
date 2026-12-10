/**
 * Quick-card reads for a person or user, shown in workflow hover cards.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export function findPersonQuickCard(personId: string) {
  return getPrisma().person.findUnique({
    where: { id: personId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      title: true,
      department: true,
      isActive: true,
      orgUnit: { select: { name: true } },
    },
  });
}

/** A user with their linked person (if any), for the quick card. */
export function findUserQuickCard(userId: string) {
  return getPrisma().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      person: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          title: true,
          department: true,
          isActive: true,
          orgUnit: { select: { name: true } },
        },
      },
    },
  });
}
