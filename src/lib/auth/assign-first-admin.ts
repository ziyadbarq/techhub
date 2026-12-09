/**
 * First User System Administrator Assignment Utility
 *
 * Ensures the first user in the database gets system administrator role.
 * This runs automatically via Better Auth hooks, but can also
 * be called manually if needed.
 */

import type { ILoggerService } from "@/core/services/logger.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

// Prisma v7: Use PostgreSQL adapter
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const SYSTEM_ADMIN_ROLE_NAME = "system-administrator";

function getLogger(): ILoggerService {
  return getContainer().get<ILoggerService>(DI_TOKENS.ILoggerService);
}

/**
 * Assign system administrator role to the first user if they don't have it
 * Safe to call multiple times - idempotent operation
 *
 * @returns true if system admin role was assigned, false if not needed or failed
 */
export async function assignAdminToFirstUser(): Promise<boolean> {
  const logger = getLogger();
  try {
    // Get the first user (by creation date)
    const firstUser = await prisma.user.findFirst({
      orderBy: { createdAt: "asc" },
      include: {
        roles: true,
      },
    });

    if (!firstUser) {
      logger.info("No users in database yet");
      return false;
    }

    // Check if user already has system admin role
    const adminRole = await prisma.role.findUnique({
      where: { name: SYSTEM_ADMIN_ROLE_NAME },
    });

    if (!adminRole) {
      logger.error(
        "System Administrator role not found. Run seed-rbac.ts first.",
      );
      return false;
    }

    // Check if user already has system admin role assigned
    const hasAdminRole = firstUser.roles.some(
      (userRole) => userRole.roleId === adminRole.id,
    );

    if (hasAdminRole) {
      logger.info("First user already has System Administrator role", {
        userId: firstUser.id,
      });
      return false;
    }

    // Assign system admin role to first user
    await prisma.userRole.create({
      data: {
        userId: firstUser.id,
        roleId: adminRole.id,
        createdBy: "system",
      },
    });

    logger.info("System Administrator role assigned to first user", {
      userId: firstUser.id,
    });
    return true;
  } catch (error) {
    logger.error(
      "Failed to assign System Administrator role to first user",
      error instanceof Error ? error : new Error(String(error)),
    );
    return false;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * CLI script to manually assign admin to first user
 * Run with: npx tsx src/lib/auth/assign-first-admin.ts
 */
if (require.main === module) {
  const logger = getLogger();
  assignAdminToFirstUser()
    .then((assigned) => {
      logger.info(
        assigned ? "Operation completed successfully" : "No action needed",
      );
      process.exit(0);
    })
    .catch((error) => {
      logger.error(
        "Operation failed",
        error instanceof Error ? error : new Error(String(error)),
      );
      process.exit(1);
    });
}
