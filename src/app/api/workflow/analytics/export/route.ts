import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import {
  getWorkflowAnalyticsData,
  getWorkflowSubmissionsForExport,
  type AnalyticsRange,
} from "@/interface-adapters/queries/workflow-analytics.query";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { hasPermission, requirePermission } from "@/lib/permissions/server";
import {
  buildCsvString,
  buildExecutiveSheets,
  buildPendingQueueSheet,
  buildSubmissionsExportSheets,
  buildSubmissionsSheet,
  buildXlsxBuffer,
  sanitizeFilenamePart,
  type TableExportSheet,
} from "@/lib/workflows/analytics/export-workbook";
import { resolveQuickFilter } from "@/lib/workflows/request-list-filters";
import { resolveRequestListScope } from "@/lib/workflows/request-list-scope";

export const dynamic = "force-dynamic";

const exportQuerySchema = z.object({
  type: z
    .enum(["submissions", "pending", "approver", "department", "executive"])
    .default("submissions"),
  format: z.enum(["xlsx", "csv"]).default("xlsx"),
  range: z.enum(["30", "60", "90", "all"]).default("30"),
  formId: z.string().optional(),
  status: z.string().optional(),
  outcome: z.string().optional(),
  step: z.string().optional(),
  bucket: z.enum(["all", "1-3", "4-7", "7+"]).default("all"),
  userId: z.string().optional(),
  orgUnitId: z.string().optional(),
  q: z.string().optional(),
  scope: z.string().optional(),
  quickFilter: z.string().optional(),
  fields: z.string().optional(),
});

const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CSV_CONTENT_TYPE = "text/csv; charset=utf-8";

export async function GET(request: NextRequest) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const url = new URL(request.url);
  const parsed = exportQuerySchema.safeParse({
    type: url.searchParams.get("type") ?? undefined,
    format: url.searchParams.get("format") ?? undefined,
    range: url.searchParams.get("range") ?? undefined,
    formId: url.searchParams.get("formId") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    outcome: url.searchParams.get("outcome") ?? undefined,
    step: url.searchParams.get("step") ?? undefined,
    bucket: url.searchParams.get("bucket") ?? undefined,
    userId: url.searchParams.get("userId") ?? undefined,
    orgUnitId: url.searchParams.get("orgUnitId") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    scope: url.searchParams.get("scope") ?? undefined,
    quickFilter: url.searchParams.get("quickFilter") ?? undefined,
    fields: url.searchParams.get("fields") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid export parameters", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const params = parsed.data;
  const dateStamp = new Date().toISOString().slice(0, 10);

  // Permission enforcement:
  // - Analytics exports (pending, approver, department, executive) require WORKFLOWS_ANALYTICS_VIEW.
  // - Submissions export allows WORKFLOWS_ANALYTICS_VIEW or WORKFLOWS_REQUESTS_VIEW (org-wide),
  //   or scoped export from /workflows/requests via WORKFLOWS_REQUESTS_VIEW_OWN.
  const canViewAnalytics = await hasPermission(
    PERMISSIONS.WORKFLOWS_ANALYTICS_VIEW,
  );
  const canViewAllRequests = await hasPermission(
    PERMISSIONS.WORKFLOWS_REQUESTS_VIEW,
  );

  if (params.type !== "submissions") {
    await requirePermission(PERMISSIONS.WORKFLOWS_ANALYTICS_VIEW);
  } else if (!canViewAnalytics && !canViewAllRequests) {
    const currentUserId = await getCurrentUserId();
    if (!currentUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN, {
      resourceOwnerId: currentUserId,
    });
  }

  // 1. Multi-sheet Executive Workbook (always XLSX)
  if (params.type === "executive") {
    const view = await getWorkflowAnalyticsData({
      range: params.range as AnalyticsRange,
      formId: params.formId,
    });
    const sheets = buildExecutiveSheets(view);
    const buffer = await buildXlsxBuffer(sheets);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="workflow-executive-report-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // 2. Full Submissions Export (with dynamic form fields when formId is set)
  if (params.type === "submissions") {
    const currentUserId = (await getCurrentUserId()) ?? undefined;
    const isScoped =
      Boolean(params.scope) || (!canViewAnalytics && !canViewAllRequests);
    const resolvedScope = isScoped
      ? resolveRequestListScope(params.scope, canViewAllRequests)
      : undefined;
    const resolvedQuickFilter = params.quickFilter
      ? resolveQuickFilter(params.quickFilter)
      : undefined;

    const result = await getWorkflowSubmissionsForExport({
      range: params.range as AnalyticsRange,
      formId: params.formId,
      status: params.status,
      outcome: params.outcome,
      bucket: params.bucket,
      q: params.q,
      scope: resolvedScope,
      quickFilter: resolvedQuickFilter,
      currentUserId,
    });

    const filteredResult =
      params.fields && params.fields.trim()
        ? (() => {
            const allowed = new Set(
              params.fields
                .split(",")
                .map((k) => k.trim())
                .filter(Boolean),
            );
            return {
              ...result,
              dynamicColumns: result.dynamicColumns.filter((c) =>
                allowed.has(c.key),
              ),
            };
          })()
        : result;

    const slug = result.selectedFormName
      ? `workflow-submissions-${sanitizeFilenamePart(result.selectedFormName)}-${dateStamp}`
      : `workflow-submissions-${dateStamp}`;

    if (params.format === "xlsx") {
      const sheets = buildSubmissionsExportSheets(filteredResult);
      const buffer = await buildXlsxBuffer(sheets);
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": XLSX_CONTENT_TYPE,
          "Content-Disposition": `attachment; filename="${slug}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const sheet = buildSubmissionsSheet(filteredResult);
    return respondWithSheet(sheet, params.format, slug);
  }

  // 3. Pending Queue, Approver, and Department Exports
  const view = await getWorkflowAnalyticsData({
    range: params.range as AnalyticsRange,
    formId: params.formId,
  });

  if (params.type === "pending") {
    let items = view.activeSteps;
    if (params.step && params.step !== "all") {
      items = items.filter((s) => s.stepName === params.step);
    }
    if (params.bucket !== "all") {
      items = items.filter((s) => s.slaBucket === params.bucket);
    }
    const sheet = buildPendingQueueSheet(items, "Pending Queue");
    const slug =
      params.step && params.step !== "all"
        ? `workflow-pending-${sanitizeFilenamePart(params.step)}-${dateStamp}`
        : `workflow-pending-${dateStamp}`;
    return respondWithSheet(sheet, params.format, slug);
  }

  if (params.type === "approver") {
    if (!params.userId) {
      return NextResponse.json(
        { error: "Missing userId parameter for approver export" },
        { status: 400 },
      );
    }
    const approver = view.approvers.find((a) => a.userId === params.userId);
    let items = approver?.entries ?? [];
    if (params.bucket !== "all") {
      items = items.filter((s) => s.slaBucket === params.bucket);
    }
    const sheet = buildPendingQueueSheet(
      items,
      approver ? `Pending - ${approver.name}` : "Pending By Approver",
    );
    const slug = approver
      ? `workflow-pending-${sanitizeFilenamePart(approver.name)}-${dateStamp}`
      : `workflow-pending-approver-${dateStamp}`;
    return respondWithSheet(sheet, params.format, slug);
  }

  // type === "department"
  if (!params.orgUnitId) {
    return NextResponse.json(
      { error: "Missing orgUnitId parameter for department export" },
      { status: 400 },
    );
  }
  const dept = view.departments.find((d) => d.orgUnitId === params.orgUnitId);
  const sheet = buildPendingQueueSheet(
    dept?.entries ?? [],
    dept ? `Dept - ${dept.name}` : "Pending By Department",
  );
  const slug = dept
    ? `workflow-pending-dept-${sanitizeFilenamePart(dept.name)}-${dateStamp}`
    : `workflow-pending-department-${dateStamp}`;
  return respondWithSheet(sheet, params.format, slug);
}

async function respondWithSheet(
  sheet: TableExportSheet,
  format: "xlsx" | "csv",
  filenameBase: string,
): Promise<NextResponse> {
  if (format === "csv") {
    const csv = buildCsvString(sheet);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": CSV_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${filenameBase}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const buffer = await buildXlsxBuffer([sheet]);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": XLSX_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${filenameBase}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
