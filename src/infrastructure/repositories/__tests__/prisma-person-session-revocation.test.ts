import "reflect-metadata";
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/server";
import { Person } from "@/core/domain/entities/person.entity";
import { PrismaPersonRepository } from "../prisma-person.repository";

describe("Person session revocation", () => {
  it.each(["inactive", "excluded"])(
    "revokes sessions in the person update transaction when %s",
    async (status) => {
      const person = Person.create({
        firstName: "Test",
        lastName: "Person",
        email: "test@barq.com",
        orgUnitId: "unit",
        userId: "user-1",
      });
      if (status === "inactive") person.deactivate();
      else person.exclude();

      const update = vi.fn(async ({ data }) => ({
        ...data,
        id: "person-1",
        createdAt: new Date(),
      }));
      const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
      const tx = { person: { update }, session: { deleteMany } };
      const prisma = {
        $transaction: vi.fn(async (fn) => fn(tx)),
      } as unknown as PrismaClient;

      await new PrismaPersonRepository(prisma).update(person);

      expect(deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
      expect(prisma.$transaction).toHaveBeenCalledOnce();
    },
  );
});
