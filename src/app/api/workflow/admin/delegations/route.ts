import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/infrastructure/database/prisma/client";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowApi } from "@/lib/workflows/api-guard";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  startsAt: z.string().min(1),
  endsAt: z.string().min(1).optional(),
});

export async function GET() {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE,
  );
  if (!guard.ok) return guard.response;

  const delegations = await prisma.delegation.findMany({
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ delegations });
}

export async function POST(request: NextRequest) {
  const guard = await requireWorkflowApi(
    PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE,
  );
  if (!guard.ok) return guard.response;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  if (parsed.data.fromUserId === parsed.data.toUserId) {
    return NextResponse.json(
      {
        error: "FROM_TO_SAME",
        message: "A user cannot delegate to themselves.",
      },
      { status: 400 },
    );
  }

  const startsAt = new Date(parsed.data.startsAt);
  const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
  if (Number.isNaN(startsAt.getTime())) {
    return NextResponse.json(
      { error: "INVALID_DATE", message: "Start date is invalid." },
      { status: 400 },
    );
  }
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) {
    return NextResponse.json(
      {
        error: "INVALID_DATE_RANGE",
        message: "End date must be after the start date.",
      },
      { status: 400 },
    );
  }

  const created = await prisma.delegation.create({
    data: {
      fromUserId: parsed.data.fromUserId,
      toUserId: parsed.data.toUserId,
      startsAt,
      endsAt,
      isActive: true,
    },
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
    },
  });
  return NextResponse.json(
    {
      delegation: {
        id: created.id,
        isActive: created.isActive,
        startsAt: created.startsAt.toISOString(),
        endsAt: created.endsAt?.toISOString() ?? null,
        fromUser: created.fromUser,
        toUser: created.toUser,
      },
    },
    { status: 201 },
  );
}
