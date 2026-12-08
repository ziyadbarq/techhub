#!/usr/bin/env tsx
/**
 * Repair Active SSO Users Script
 *
 * Idempotently backfills active Person-linked User accounts that are missing:
 * - emailVerified timestamp ("Not Verified" in /admin/users)
 * - default "viewer" role (empty roles)
 *
 * Usage:
 *   npx tsx scripts/admin/repair-sso-users.ts
 */

import { createId } from "@paralleldrive/cuid2";
import { prisma } from "@/infrastructure/database/prisma/client";
import { repairActiveSsoUsers } from "@/infrastructure/services/auth/sso-user-defaults";

async function main() {
  const result = await repairActiveSsoUsers(prisma, () => createId());
  process.stdout.write(
    `${JSON.stringify({
      msg: "Active SSO user repair completed",
      verifiedCount: result.verifiedCount,
      viewerGrantedCount: result.viewerGrantedCount,
    })}\n`,
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(
      `${JSON.stringify({
        msg: "Active SSO user repair failed",
        error: error instanceof Error ? error.message : String(error),
      })}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
