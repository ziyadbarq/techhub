import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Person } from "@/core/domain/entities/person.entity";
import { SyncUsersFromGraphUseCase } from "../sync-users-from-graph.use-case";

const GRAPH_USER = {
  id: "entra-1",
  mail: "ahmed@barq.com",
  userPrincipalName: "ahmed@barq.com",
};

const PERSON_DATA = {
  azureAdId: "entra-1",
  firstName: "Ahmed",
  lastName: "Ali",
  email: "ahmed@barq.com",
  phone: null,
  mobile: null,
  employeeId: null,
  title: "Engineer",
  department: "Technology",
  office: null,
  isActive: true,
  hireDate: null,
  orgUnitId: "org-1",
  locationId: null,
};

function existingPerson(azureAdId: string | null) {
  return Person.create({
    id: "person-1",
    azureAdId,
    firstName: "Ahmed",
    lastName: "Ali",
    email: "ahmed@barq.com",
    orgUnitId: "org-1",
  } as never);
}

function build(
  personByEmail: Person | null,
  options?: {
    autoExcludeWithoutDepartment?: boolean;
    department?: string | null;
  },
) {
  const logger = {
    child: () => logger,
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
    startTimer: vi.fn(() => () => 0),
    endTimer: vi.fn(),
    withTiming: vi.fn(async (_op: string, fn: () => Promise<unknown>) => fn()),
  };
  const personRepository = {
    findByAzureAdId: vi.fn(async () => null),
    findByEmail: vi.fn(async () => personByEmail),
    findAllWithAzureAdId: vi.fn(async () => []),
    create: vi.fn(async (p: Person) => p),
    update: vi.fn(async (p: Person) => p),
  };
  const useCase = new SyncUsersFromGraphUseCase(
    logger as never,
    personRepository as never,
    {
      findAll: vi.fn(async () => [
        { id: "org-1", name: "Technology", code: "TECH", parentId: null },
      ]),
    } as never,
    { findAll: vi.fn(async () => []) } as never,
    {
      findAll: vi.fn(async () => [
        { id: "role-viewer", name: "viewer", displayName: "Viewer" },
      ]),
    } as never,
    {
      fetchAllUsers: vi.fn(async () => [GRAPH_USER]),
      fetchAllManagers: vi.fn(async () => new Map()),
      fetchUser: vi.fn(),
    } as never,
    {
      isInternalUser: () => true,
      transformGraphUserToPerson: () => ({
        ...PERSON_DATA,
        department:
          options?.department === undefined
            ? PERSON_DATA.department
            : options.department,
      }),
    } as never,
    { generateId: () => "new-id" } as never,
    {
      getBoolean: vi.fn(async () => options?.autoExcludeWithoutDepartment),
    } as never,
  );
  return { useCase, personRepository };
}

describe("Graph sync: people who existed before the sync", () => {
  beforeEach(() => vi.clearAllMocks());

  it("links a person with no Entra ID by email instead of creating a duplicate", async () => {
    const person = existingPerson(null);
    const { useCase, personRepository } = build(person);

    const result = await useCase.execute();

    expect(personRepository.create).not.toHaveBeenCalled();
    expect(personRepository.update).toHaveBeenCalled();
    const saved = personRepository.update.mock.calls[0][0] as Person;
    expect(saved.azureAdId).toBe("entra-1");
    expect(result.linked).toBe(1);
    expect(result.errors).toEqual([]);
  });

  it("never re-links a person already tied to another Entra account", async () => {
    const { useCase, personRepository } = build(existingPerson("entra-other"));

    await useCase.execute();

    // Falls through to create, which the unique email then refuses —
    // reported as an error, the other link left untouched.
    expect(personRepository.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ azureAdId: "entra-1" }),
    );
  });

  it("auto-excludes existing people without a department when enabled", async () => {
    const person = existingPerson(null);
    const { useCase, personRepository } = build(person, {
      department: null,
      autoExcludeWithoutDepartment: true,
    });

    await useCase.execute();

    expect(personRepository.update).toHaveBeenCalled();
    expect(person.isExcluded).toBe(true);
  });

  it("includes existing excluded people when department-based exclusion is disabled", async () => {
    const person = existingPerson(null);
    person.exclude();
    const { useCase, personRepository } = build(person, {
      department: null,
      autoExcludeWithoutDepartment: false,
    });

    await useCase.execute();

    expect(personRepository.update).toHaveBeenCalled();
    expect(person.isExcluded).toBe(false);
  });
});

describe("Person.linkToEntra", () => {
  it("sets the Entra ID once and refuses a different one", () => {
    const person = existingPerson(null);
    person.linkToEntra("entra-1");
    expect(person.azureAdId).toBe("entra-1");
    expect(() => person.linkToEntra("entra-1")).not.toThrow();
    expect(() => person.linkToEntra("entra-2")).toThrow(/different Entra ID/);
  });
});
