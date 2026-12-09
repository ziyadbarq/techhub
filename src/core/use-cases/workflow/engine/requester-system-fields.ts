import { lineManagerPersonId } from "@/core/domain/workflow/line-manager";
import type { Tx } from "@/core/repositories/workflow";

export interface RequesterSystemContext {
  values: Record<string, string>;
  requesterUserId: string;
  managerUserId: string | null;
  managerPersonId: string | null;
  /** True when the manager is active, non-excluded, and has a linked User account. */
  hasAssignableManager: boolean;
}

export async function resolveRequesterSystemContext(
  db: Pick<Tx, "person">,
  userId: string,
): Promise<RequesterSystemContext> {
  const person = await db.person.findFirst({
    where: { userId, isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      managerId: true,
      orgUnit: { select: { managerId: true } },
    },
  });
  if (!person) {
    return {
      values: {},
      requesterUserId: userId,
      managerUserId: null,
      managerPersonId: null,
      hasAssignableManager: false,
    };
  }

  const values: Record<string, string> = {
    REQUESTER_NAME: `${person.firstName} ${person.lastName}`.trim(),
    REQUESTER_EMAIL: person.email,
  };
  let managerUserId: string | null = null;
  let managerPersonId: string | null = null;
  let hasAssignableManager = false;

  const managerId = lineManagerPersonId({
    id: person.id,
    managerId: person.managerId,
    orgUnitManagerId: person.orgUnit.managerId,
  });
  if (managerId) {
    const manager = await db.person.findUnique({
      where: { id: managerId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        userId: true,
        isActive: true,
        isExcluded: true,
      },
    });
    if (manager && manager.isActive && !manager.isExcluded) {
      values.REQUESTER_MANAGER_NAME =
        `${manager.firstName} ${manager.lastName}`.trim();
      managerPersonId = manager.id;
      managerUserId = manager.userId;
      hasAssignableManager = Boolean(manager.userId);
    }
  }
  return {
    values,
    requesterUserId: userId,
    managerUserId,
    managerPersonId,
    hasAssignableManager,
  };
}

export async function resolveRequesterSystemFields(
  db: Pick<Tx, "person">,
  userId: string,
): Promise<Record<string, string>> {
  const ctx = await resolveRequesterSystemContext(db, userId);
  return ctx.values;
}
