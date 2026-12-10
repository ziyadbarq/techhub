import { NextResponse, type NextRequest } from "next/server";

import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import {
  findFormIdentityWithName,
  findRequestOnFormForPicker,
  listRequestsOnFormForPicker,
} from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

const PAGE_LIMIT = 30;

/**
 * Picker endpoint for REQUEST_LINK fields. Returns up to 30 requests on
 * the named form, filtered by reference number or requester name/email,
 * or fetches a single request by `id` so older selected requests resolve reliably.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ formId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW);

  const { formId } = await context.params;
  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
  const includeFinal = url.searchParams.get("includeFinal") === "1";

  // Verify the form exists (defense-in-depth).
  const form = await findFormIdentityWithName(formId);
  if (!form) {
    return NextResponse.json({ error: "FORM_NOT_FOUND" }, { status: 404 });
  }

  // Exact lookup by ID for resolving a pre-selected linked request
  if (id) {
    const row = await findRequestOnFormForPicker(id, formId);
    return NextResponse.json({
      requests: row
        ? [
            {
              id: row.id,
              referenceNumber: row.referenceNumber,
              status: row.status,
              outcome: row.outcome,
              requester: row.requester
                ? (row.requester.name ?? row.requester.email)
                : null,
              createdAt: row.createdAt.toISOString(),
            },
          ]
        : [],
      hasMore: false,
    });
  }

  const rows = await listRequestsOnFormForPicker({
    formId,
    q,
    includeFinal,
    take: PAGE_LIMIT + 1,
  });

  const hasMore = rows.length > PAGE_LIMIT;
  const pageRows = hasMore ? rows.slice(0, PAGE_LIMIT) : rows;

  return NextResponse.json({
    requests: pageRows.map((r) => ({
      id: r.id,
      referenceNumber: r.referenceNumber,
      status: r.status,
      outcome: r.outcome,
      requester: r.requester ? (r.requester.name ?? r.requester.email) : null,
      createdAt: r.createdAt.toISOString(),
    })),
    hasMore,
  });
}
