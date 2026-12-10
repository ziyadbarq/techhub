import { NextResponse, type NextRequest } from "next/server";

import type { RequestOutcome } from "@/generated/prisma";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { listSelectableOutcomeCodes } from "@/interface-adapters/queries/workflow-requests.query";

export const dynamic = "force-dynamic";

/**
 * Public GET — used by the close/cancel dialog to populate the outcome-code
 * picker. Filtered to active codes; optionally narrowed to a given form.
 */
export async function GET(request: NextRequest) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW);

  const url = new URL(request.url);
  const formId = url.searchParams.get("formId");
  // Optional: filter by mapped generic outcome.
  const generic = url.searchParams.get("generic");

  const codes = await listSelectableOutcomeCodes({
    formId,
    genericOutcome: generic ? (generic as RequestOutcome) : null,
  });
  return NextResponse.json({ codes });
}
