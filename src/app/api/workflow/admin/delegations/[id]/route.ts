import { NextResponse, type NextRequest } from "next/server";

import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE,
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;

  const existing = await prisma.delegation.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  // Soft-deactivate so audit/snapshot history stays valid.
  await prisma.delegation.update({ where: { id }, data: { isActive: false } });
  return NextResponse.json({ ok: true });
}
