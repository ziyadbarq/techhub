import "server-only";
import type { PrismaClient } from "@/generated/prisma/server";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";

/**
 * Resolves the singleton PrismaClient from the DI container so shared
 * server utilities stay decoupled from `@/infrastructure/database/prisma/client`.
 */
export function getPrisma(): PrismaClient {
  return getContainer().get<PrismaClient>(DI_TOKENS.PrismaClient);
}
