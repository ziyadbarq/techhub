import { type NextRequest } from "next/server";

import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import {
  formatDuration,
  riyadhDate,
  riyadhTime,
} from "@/lib/workflows/timeline";
import { buildRequestTimeline } from "@/lib/workflows/timeline-context";

export const dynamic = "force-dynamic";

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = typeof value === "string" ? value : JSON.stringify(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_AUDIT_EXPORT);

  const { id } = await context.params;

  const req = await prisma.request.findUnique({
    where: { id },
    select: {
      id: true,
      referenceNumber: true,
      workflowVersion: { select: { graphJson: true } },
    },
  });
  if (!req) {
    return new Response("Not found", { status: 404 });
  }

  const auditEntries = await prisma.auditEntry.findMany({
    where: { requestId: req.id },
    orderBy: { createdAt: "asc" },
    include: { actor: { select: { name: true, email: true } } },
  });

  const { items } = await buildRequestTimeline({
    requestId: req.id,
    graphJson: req.workflowVersion.graphJson,
    entries: auditEntries,
  });
  const entryById = new Map(auditEntries.map((e) => [e.id, e]));

  // Readable columns first; the raw audit record last, for auditors.
  const header = [
    "Date (Riyadh)",
    "Time (Riyadh)",
    "What happened",
    "Step",
    "By",
    "Details",
    "Audit action",
    "Audit data",
  ];
  const rows = items.map((item) => {
    const raw = entryById.get(item.id);
    const details = [
      item.badge,
      ...item.lines,
      item.quote ? `${item.quote.label}: ${item.quote.text}` : null,
      item.waitedMs != null
        ? `After ${formatDuration(item.waitedMs / 60000)} waiting.`
        : null,
    ]
      .filter(Boolean)
      .join(" ");
    return [
      riyadhDate(item.at),
      riyadhTime(item.at, true),
      item.title,
      item.step ?? "",
      [item.by, item.via].filter(Boolean).join(" "),
      details,
      raw?.action ?? "",
      raw?.payloadJson ? JSON.stringify(raw.payloadJson) : "",
    ];
  });
  const csv = [header, ...rows]
    .map((row) => row.map(csvEscape).join(","))
    .join("\n");
  const filename = `${req.referenceNumber ?? req.id}-timeline.csv`;

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
}
