import { lineManagerPersonId } from "@/core/domain/workflow/line-manager";
import type { Tx } from "@/core/repositories/workflow";

export async function resolveRequesterSystemFields(
  db: Pick<Tx, "person">,
  userId: string,
): Promise<Record<string, string>> {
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
  if (!person) return {};

  const values: Record<string, string> = {
    REQUESTER_NAME: `${person.firstName} ${person.lastName}`.trim(),
    REQUESTER_EMAIL: person.email,
  };
  const managerId = lineManagerPersonId({
    id: person.id,
    managerId: person.managerId,
    orgUnitManagerId: person.orgUnit.managerId,
  });
  if (managerId) {
    const manager = await db.person.findUnique({
      where: { id: managerId },
      select: { firstName: true, lastName: true },
    });
    if (manager) {
      values.REQUESTER_MANAGER_NAME =
        `${manager.firstName} ${manager.lastName}`.trim();
    }
  }
  return values;
}
