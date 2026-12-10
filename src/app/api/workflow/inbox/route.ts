import { NextResponse } from "next/server";

import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireWorkflowApi(PERMISSIONS.WORKFLOWS_INBOX_VIEW);
  if (!guard.ok) return guard.response;
  const { userId } = guard;

  const steps = await prisma.stepInstance.findMany({
    where: {
      status: "ACTIVE",
      snapshots: { some: { userId } },
      request: {
        status: { notIn: ["ON_HOLD", "CLOSED", "CANCELLED"] },
      },
    },
    include: {
      request: {
        select: {
          id: true,
          referenceNumber: true,
          status: true,
          createdAt: true,
          form: { select: { id: true, name: true } },
          requester: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { activatedAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    inbox: steps.map((s) => ({
      stepInstanceId: s.id,
      stepKey: s.stepKey,
      activatedAt: s.activatedAt?.toISOString() ?? null,
      request: {
        ...s.request,
        createdAt: s.request.createdAt.toISOString(),
      },
    })),
  });
}
