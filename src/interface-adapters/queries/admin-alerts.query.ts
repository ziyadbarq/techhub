/**
 * Admin alert read operations for the admin alerts inbox.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/server";
import type {
  AdminAlert,
  AdminAlertLevel,
  AdminAlertStatus,
  Prisma,
} from "@/generated/prisma";

function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}

export interface AdminAlertListFilter {
  status?: AdminAlertStatus;
  level?: AdminAlertLevel;
  search?: string;
  skip: number;
  take: number;
}

export async function listAdminAlerts(
  filter: AdminAlertListFilter,
): Promise<{ rows: AdminAlert[]; total: number }> {
  const prisma = getPrisma();
  const where: Prisma.AdminAlertWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.level ? { level: filter.level } : {}),
    ...(filter.search
      ? {
          OR: [
            { message: { contains: filter.search, mode: "insensitive" } },
            { source: { contains: filter.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.adminAlert.findMany({
      where,
      orderBy: { lastSeenAt: "desc" },
      skip: filter.skip,
      take: filter.take,
    }),
    prisma.adminAlert.count({ where }),
  ]);
  return { rows, total };
}
