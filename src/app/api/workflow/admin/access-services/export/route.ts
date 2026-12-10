import { NextResponse } from "next/server";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  rosterWorkbook,
  xlsxResponseHeaders,
} from "@/lib/access-services/roster-workbook";
import { getAccessServiceRoster } from "@/interface-adapters/queries/access-service-export.query";

export const dynamic = "force-dynamic";

/** Current services in the template's layout, so it can be edited and re-imported. */
export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_ACCESS_SERVICES_VIEW);

  const body = await rosterWorkbook(await getAccessServiceRoster());
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(new Uint8Array(body), {
    headers: xlsxResponseHeaders(`access-services-${date}.xlsx`),
  });
}
