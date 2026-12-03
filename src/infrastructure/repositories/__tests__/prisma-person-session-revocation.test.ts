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

  it("updates a linked login email and revokes sessions on an Entra email change", async () => {
    const person = Person.create({
      firstName: "Test",
      lastName: "Person",
      email: "new@barq.com",
      orgUnitId: "unit",
      userId: "user-1",
    });
    const userUpdate = vi.fn().mockResolvedValue({});
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "old@barq.com", userId: "user-1" }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: userUpdate,
      },
      person: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "old@barq.com", userId: "user-1" }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn(async ({ data }) => ({
          ...data,
          id: "person-1",
          createdAt: new Date(),
        })),
      },
      session: { deleteMany },
    };
    const prisma = {
      $transaction: vi.fn(async (fn) => fn(tx)),
    } as unknown as PrismaClient;

    await new PrismaPersonRepository(prisma).update(person, {
      syncLinkedUserEmail: true,
    });

    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { email: "new@barq.com", emailVerified: null },
    });
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
  });

  it("preserves conflicting emails while still revoking an inactive person's sessions", async () => {
    const person = Person.create({
      firstName: "Test",
      lastName: "Person",
      email: "taken@barq.com",
      orgUnitId: "unit",
      userId: "user-1",
    });
    person.deactivate();
    const update = vi.fn(async ({ data }) => ({
      ...data,
      id: "person-1",
      createdAt: new Date(),
    }));
    const userUpdate = vi.fn();
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "old@barq.com", userId: "user-1" }),
        findFirst: vi.fn().mockResolvedValue({ id: "user-2" }),
        update: userUpdate,
      },
      person: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "old@barq.com", userId: "user-1" }),
        findFirst: vi.fn().mockResolvedValue(null),
        update,
      },
      session: { deleteMany },
    };
    const prisma = {
      $transaction: vi.fn(async (fn) => fn(tx)),
    } as unknown as PrismaClient;

    await expect(
      new PrismaPersonRepository(prisma).update(person, {
        syncLinkedUserEmail: true,
      }),
    ).rejects.toThrow("Entra email conflicts");
    expect(userUpdate).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0].data.email).toBe("old@barq.com");
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
  });

  it("reports a collision with another person even when no login has that email", async () => {
    const person = Person.create({
      firstName: "Test",
      lastName: "Person",
      email: "taken@barq.com",
      orgUnitId: "unit",
      userId: "user-1",
    });
    const update = vi.fn(async ({ data }) => ({
      ...data,
      id: "person-1",
      createdAt: new Date(),
    }));
    const userUpdate = vi.fn();
    const tx = {
      user: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ email: "old@barq.com" }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: userUpdate,
      },
      person: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "old@barq.com", userId: "user-1" }),
        findFirst: vi.fn().mockResolvedValue({ id: "person-2" }),
        update,
      },
      session: { deleteMany: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn(async (fn) => fn(tx)),
    } as unknown as PrismaClient;

    await expect(
      new PrismaPersonRepository(prisma).update(person, {
        syncLinkedUserEmail: true,
      }),
    ).rejects.toThrow("Entra email conflicts");
    expect(userUpdate).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0].data.email).toBe("old@barq.com");
  });

  it("does not overwrite a login link changed since the Person was loaded", async () => {
    const person = Person.create({
      firstName: "Test",
      lastName: "Person",
      email: "test@barq.com",
      orgUnitId: "unit",
    });
    const update = vi.fn();
    const tx = {
      person: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ email: "test@barq.com", userId: "new-user" }),
        update,
      },
    };
    const prisma = {
      $transaction: vi.fn(async (fn) => fn(tx)),
    } as unknown as PrismaClient;

    await expect(
      new PrismaPersonRepository(prisma).update(person, {
        syncLinkedUserEmail: true,
      }),
    ).rejects.toThrow("linked login changed");
    expect(update).not.toHaveBeenCalled();
  });
});
