import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { requirePermission } from "@/lib/permissions/server";
import {
  classifyEntrySeverity,
  formatFieldValueForExport,
  formatRiyadhDateTime,
  getBusinessSecondsBetween,
  secondsToBusinessDays,
} from "@/lib/workflows/analytics";
import { stepName } from "@/lib/workflows/builder/graph";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_ANALYTICS_VIEW);

  const { id } = await context.params;
  const now = new Date();

  const req = await prisma.request.findUnique({
    where: { id },
    include: {
      form: { select: { id: true, name: true } },
      formVersion: {
        select: {
          fields: {
            where: { type: { not: "SECTION_HEADER" } },
            select: { key: true, label: true, type: true, position: true },
            orderBy: { position: "asc" },
          },
        },
      },
      workflowVersion: { select: { graphJson: true } },
      requester: {
        select: {
          name: true,
          email: true,
          person: {
            select: {
              department: true,
              orgUnit: { select: { name: true } },
            },
          },
        },
      },
      holdReason: { select: { label: true } },
      outcomeCode: { select: { label: true } },
      fieldValues: { select: { fieldKey: true, valueJson: true } },
      stepInstances: {
        include: {
          snapshots: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!req) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const graph = req.workflowVersion.graphJson as {
    steps?: Array<{ key: string; name?: string }>;
  } | null;

  const resolveStep = (stepKey: string) => {
    const found = graph?.steps?.find((s) => s.key === stepKey);
    return stepName({ key: stepKey, name: found?.name });
  };

  // Resolve user-picker field IDs to names
  const userPickerKeys = new Set(
    req.formVersion.fields
      .filter((f) => f.type === "USER_PICKER" || f.type === "MULTI_USER_PICKER")
      .map((f) => f.key),
  );
  const referencedUserIds = new Set<string>();
  for (const fv of req.fieldValues) {
    if (!userPickerKeys.has(fv.fieldKey)) continue;
    if (typeof fv.valueJson === "string" && fv.valueJson.length >= 20) {
      referencedUserIds.add(fv.valueJson);
    } else if (Array.isArray(fv.valueJson)) {
      for (const item of fv.valueJson) {
        if (typeof item === "string" && item.length >= 20) {
          referencedUserIds.add(item);
        }
      }
    }
  }
  const userNameById = new Map<string, string>();
  if (referencedUserIds.size > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: Array.from(referencedUserIds) } },
      select: { id: true, name: true, email: true },
    });
    for (const u of users) {
      userNameById.set(u.id, u.name ?? u.email);
    }
  }

  const fvMap = new Map(
    req.fieldValues.map((fv) => [fv.fieldKey, fv.valueJson]),
  );
  const fields = req.formVersion.fields
    .map((f) => ({
      key: f.key,
      label: f.label,
      value: formatFieldValueForExport(
        fvMap.get(f.key),
        userPickerKeys.has(f.key) ? userNameById : undefined,
      ),
    }))
    .filter((f) => f.value !== "");

  const steps = req.stepInstances.map((si) => {
    const start = si.activatedAt ?? si.createdAt;
    const end = si.completedAt ?? (si.status === "ACTIVE" ? now : null);
    const businessDays = end
      ? secondsToBusinessDays(getBusinessSecondsBetween(start, end))
      : null;

    return {
      id: si.id,
      stepName: resolveStep(si.stepKey),
      status: si.status,
      activatedAt: formatRiyadhDateTime(si.activatedAt),
      completedAt: formatRiyadhDateTime(si.completedAt),
      businessDays,
      severity:
        si.status === "ACTIVE" && businessDays !== null
          ? classifyEntrySeverity(businessDays)
          : null,
      assignees: si.snapshots.map((s) => ({
        userId: s.user.id,
        name: s.user.name ?? s.user.email,
        email: s.user.email,
      })),
    };
  });

  return NextResponse.json({
    id: req.id,
    referenceNumber: req.referenceNumber,
    formName: req.form.name,
    status: req.status,
    outcome: req.outcome,
    outcomeCode: req.outcomeCode?.label ?? null,
    holdReason: req.holdReason?.label ?? null,
    requesterName: req.requester.name ?? req.requester.email,
    requesterEmail: req.requester.email,
    requesterDepartment:
      req.requester.person?.orgUnit?.name ??
      req.requester.person?.department ??
      null,
    submittedAt: formatRiyadhDateTime(req.submittedAt ?? req.createdAt),
    closedAt: req.closedAt ? formatRiyadhDateTime(req.closedAt) : null,
    fields,
    steps,
  });
}
