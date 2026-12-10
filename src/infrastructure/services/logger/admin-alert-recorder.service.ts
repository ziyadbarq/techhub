/**
 * Admin Alert Recorder Service
 *
 * Stores logger warnings and errors in `admin_alerts`. Alerts are keyed by a
 * fingerprint of level, source and message, so a recurring problem (for
 * example the hourly user sync) updates one row instead of adding one per run.
 * A recurrence reopens an acknowledged alert and refreshes its context.
 */

import { createHash } from "node:crypto";
import { inject, injectable } from "inversify";
import type { Prisma, PrismaClient } from "@/generated/prisma/server";
import { DI_TOKENS } from "@/di/types";
import type {
  AdminAlertRecord,
  IAdminAlertRecorder,
} from "@/core/services/admin-alert-recorder.service.interface";
import { sanitizeAlertContext } from "./admin-alert-context";

@injectable()
export class AdminAlertRecorderService implements IAdminAlertRecorder {
  constructor(
    @inject(DI_TOKENS.PrismaClient) private readonly db: PrismaClient,
  ) {}

  async record(alert: AdminAlertRecord): Promise<void> {
    const fingerprint = createHash("sha256")
      .update(`${alert.level}|${alert.source}|${alert.message}`)
      .digest("hex");
    // sanitizeAlertContext returns plain JSON by construction.
    const context = sanitizeAlertContext(
      alert.context,
    ) as Prisma.InputJsonObject;
    const now = new Date();

    await this.db.adminAlert.upsert({
      where: { fingerprint },
      create: {
        fingerprint,
        level: alert.level,
        source: alert.source,
        message: alert.message,
        context,
        firstSeenAt: now,
        lastSeenAt: now,
      },
      update: {
        occurrenceCount: { increment: 1 },
        lastSeenAt: now,
        context,
        status: "OPEN",
        acknowledgedAt: null,
        acknowledgedById: null,
      },
    });
  }
}
