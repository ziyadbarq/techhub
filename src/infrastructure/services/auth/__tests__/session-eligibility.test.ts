import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/server";
import { getSessionEligibility } from "../session-eligibility";

describe("session eligibility", () => {
  it.each([
    [{ isActive: false, isExcluded: false }, "inactive"],
    [{ isActive: true, isExcluded: true }, "excluded"],
    [{ isActive: true, isExcluded: false }, null],
  ] as const)("checks the linked person", async (person, expected) => {
    const prisma = {
      person: { findFirst: vi.fn().mockResolvedValue(person) },
      user: { findUnique: vi.fn() },
    } as unknown as PrismaClient;

    expect(await getSessionEligibility(prisma, "user-1")).toBe(expected);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("blocks an unlinked account matching an inactive person by email", async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ isActive: false, isExcluded: false });
    const prisma = {
      person: { findFirst },
      user: {
        findUnique: vi.fn().mockResolvedValue({ email: "Test@barq.com" }),
      },
    } as unknown as PrismaClient;

    expect(await getSessionEligibility(prisma, "user-1")).toBe("inactive");
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { email: { equals: "Test@barq.com", mode: "insensitive" } },
      select: { isActive: true, isExcluded: true },
    });
  });

  it("allows an unlinked bootstrap account with no matching person", async () => {
    const prisma = {
      person: { findFirst: vi.fn().mockResolvedValue(null) },
      user: {
        findUnique: vi.fn().mockResolvedValue({ email: "admin@barq.com" }),
      },
    } as unknown as PrismaClient;

    expect(await getSessionEligibility(prisma, "user-1")).toBeNull();
  });
});
