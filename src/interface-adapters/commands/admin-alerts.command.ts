/**
 * Admin alert write operations for the admin alerts inbox.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import type { AdminAlert } from "@/generated/prisma";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

/**
 * Marks an alert as acknowledged. Idempotent: acknowledging an already
 * acknowledged alert returns it unchanged. Returns null when it does not exist.
 */
export async function acknowledgeAdminAlert(input: {
  id: string;
  userId: string;
}): Promise<AdminAlert | null> {
  const prisma = getPrisma();
  const existing = await prisma.adminAlert.findUnique({
    where: { id: input.id },
  });
  if (!existing) return null;
  if (existing.status === "ACKNOWLEDGED") return existing;

  return prisma.adminAlert.update({
    where: { id: input.id },
    data: {
      status: "ACKNOWLEDGED",
      acknowledgedAt: new Date(),
      acknowledgedById: input.userId,
    },
  });
}
