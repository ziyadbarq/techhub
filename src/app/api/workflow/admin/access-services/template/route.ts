import { NextResponse } from "next/server";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  rosterWorkbook,
  xlsxResponseHeaders,
} from "@/lib/access-services/roster-workbook";
import { getAccessServiceTemplate } from "@/interface-adapters/queries/access-service-export.query";

export const dynamic = "force-dynamic";

/**
 * Excel template in the business sheet's layout: one row per service,
 * people by full name (as in Persons), several separated by commas.
 */
export async function GET() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_ACCESS_SERVICES_VIEW);

  return new NextResponse(
    new Uint8Array(await rosterWorkbook(getAccessServiceTemplate())),
    {
      headers: xlsxResponseHeaders("access-services-template.xlsx"),
    },
  );
}
