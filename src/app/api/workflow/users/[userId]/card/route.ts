import { NextResponse, type NextRequest } from "next/server";

import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { prisma } from "@/infrastructure/database/prisma/client";
import { getCurrentUserId } from "@/lib/auth/session";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { isFeatureEnabled, requireFeature } from "@/lib/features/server";
import { hasPermission } from "@/lib/permissions/server";

export const dynamic = "force-dynamic";

export interface UserQuickCardData {
  name: string;
  email: string | null;
  title: string | null;
  department: string | null;
  isActive: boolean;
  hasPerson: boolean;
  profileUrl: string | null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);

  const currentUserId = await getCurrentUserId();
  if (!currentUserId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { userId } = await context.params;
  if (!userId?.trim()) {
    return NextResponse.json({ error: "INVALID_ID" }, { status: 400 });
  }

  const by = new URL(request.url).searchParams.get("by");

  const [foundationEnabled, canManageUsers, canViewPersons] = await Promise.all(
    [
      isFeatureEnabled("FOUNDATION"),
      hasPermission(PERMISSIONS.USERS_MANAGE),
      hasPermission(PERMISSIONS.PERSONS_VIEW),
    ],
  );
  const canSeeFullProfile =
    foundationEnabled && canManageUsers && canViewPersons;

  if (by === "person") {
    const person = await prisma.person.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        title: true,
        department: true,
        isActive: true,
        orgUnit: { select: { name: true } },
      },
    });
    if (!person) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const name =
      `${person.firstName} ${person.lastName}`.trim() || person.email;
    const payload: UserQuickCardData = {
      name,
      email: person.email,
      title: person.title,
      department: person.department || person.orgUnit?.name || null,
      isActive: person.isActive,
      hasPerson: true,
      profileUrl: canSeeFullProfile ? `/persons/${person.id}` : null,
    };
    return NextResponse.json(payload);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      person: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          title: true,
          department: true,
          isActive: true,
          orgUnit: { select: { name: true } },
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const person = user.person;
  const fullName = person
    ? `${person.firstName} ${person.lastName}`.trim()
    : "";
  const payload: UserQuickCardData = {
    name: fullName || user.name?.trim() || user.email,
    email: person?.email || user.email,
    title: person?.title ?? null,
    department: person?.department || person?.orgUnit?.name || null,
    isActive: person ? person.isActive : true,
    hasPerson: Boolean(person),
    profileUrl: canSeeFullProfile && person ? `/persons/${person.id}` : null,
  };

  return NextResponse.json(payload);
}
