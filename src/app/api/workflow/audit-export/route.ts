import { NextResponse, type NextRequest } from "next/server";

import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { MAX_EXPORT_LIMIT, parseLimitParam } from "@/lib/pagination";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";
import { formatCsvCell, sanitizeFilenameSegment } from "@/lib/workflows/csv";

export const dynamic = "force-dynamic";

/**
 * Audit trail CSV export. Returns the last N audit entries (or scoped to a
 * single requestId via ?requestId=).
 *
 * Output: text/csv with columns:
 *   created_at, request_reference, action, actor, actor_system, payload_json
 */
export async function GET(request: NextRequest) {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_AUDIT_EXPORT);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const requestId = url.searchParams.get("requestId");
  const limit = parseLimitParam(
    url.searchParams.get("limit"),
    MAX_EXPORT_LIMIT,
    50_000,
  );

  const entries = await prisma.auditEntry.findMany({
    where: requestId ? { requestId } : {},
    orderBy: { createdAt: "asc" },
    include: {
      actor: { select: { name: true, email: true } },
      request: { select: { referenceNumber: true } },
    },
    take: limit,
  });

  const header = [
    "created_at",
    "request_reference",
    "action",
    "actor",
    "actor_system",
    "payload_json",
  ].join(",");

  const rows = entries.map((e) =>
    [
      formatCsvCell(e.createdAt.toISOString()),
      formatCsvCell(e.request?.referenceNumber ?? ""),
      formatCsvCell(e.action),
      formatCsvCell(e.actor?.email ?? ""),
      formatCsvCell(e.actorSystem ?? ""),
      formatCsvCell(JSON.stringify(e.payloadJson ?? {})),
    ].join(","),
  );

  const body = [header, ...rows].join("\n");
  const safeId = requestId ? sanitizeFilenameSegment(requestId) : "all";
  const filename = `audit-${safeId}-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "x-content-type-options": "nosniff",
    },
  });
}
