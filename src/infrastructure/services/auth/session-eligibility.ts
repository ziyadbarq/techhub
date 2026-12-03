import type { PrismaClient } from "@/generated/prisma/server";

type AuthDatabase = Pick<PrismaClient, "person" | "user">;

export async function getSessionEligibility(
  prisma: AuthDatabase,
  userId: string,
): Promise<"inactive" | "excluded" | null> {
  const linked = await prisma.person.findFirst({
    where: { userId },
    select: { isActive: true, isExcluded: true },
  });
  let person = linked;
  if (!person) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (user) {
      person = await prisma.person.findFirst({
        where: { email: { equals: user.email, mode: "insensitive" } },
        select: { isActive: true, isExcluded: true },
      });
    }
  }
  if (!person) return null;
  if (!person.isActive) return "inactive";
  if (person.isExcluded) return "excluded";
  return null;
}
