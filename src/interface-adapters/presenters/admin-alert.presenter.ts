/**
 * Admin alert presenter
 *
 * Converts stored alert rows into serializable DTOs for the client.
 */

import type { AdminAlert } from "@/generated/prisma";

export interface AdminAlertDTO {
  id: string;
  level: "WARN" | "ERROR";
  status: "OPEN" | "ACKNOWLEDGED";
  source: string;
  message: string;
  context: Record<string, unknown>;
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  acknowledgedAt: string | null;
  acknowledgedById: string | null;
}

export interface PaginatedAdminAlertsDTO {
  data: AdminAlertDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function presentAdminAlert(alert: AdminAlert): AdminAlertDTO {
  return {
    id: alert.id,
    level: alert.level,
    status: alert.status,
    source: alert.source,
    message: alert.message,
    context: (alert.context ?? {}) as Record<string, unknown>,
    occurrenceCount: alert.occurrenceCount,
    firstSeenAt: alert.firstSeenAt.toISOString(),
    lastSeenAt: alert.lastSeenAt.toISOString(),
    acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null,
    acknowledgedById: alert.acknowledgedById,
  };
}
