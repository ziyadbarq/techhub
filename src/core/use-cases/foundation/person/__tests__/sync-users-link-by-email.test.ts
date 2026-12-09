import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Person } from "@/core/domain/entities/person.entity";
import { SyncUsersFromGraphUseCase } from "../sync-users-from-graph.use-case";

const GRAPH_USER = {
  id: "entra-1",
  mail: "ahmed@barq.com",
  userPrincipalName: "ahmed@barq.com",
  accountEnabled: true,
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
    updateManager: vi.fn().mockResolvedValue(undefined),
  };
  const graphService = {
    fetchAllUsers: vi.fn(async () => [GRAPH_USER]),
    fetchAllManagers: vi.fn(
      async () =>
        new Map<string, { managerId: string | null; error?: string }>(),
    ),
    fetchUser: vi.fn(
      async (_id: string): Promise<typeof GRAPH_USER | null> => null,
    ),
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
    graphService as never,
    {
      isInternalUser: () => true,
      transformGraphUserToPerson: (user: typeof GRAPH_USER) => ({
        ...PERSON_DATA,
        isActive: user.accountEnabled,
        department:
          options?.department === undefined
            ? PERSON_DATA.department
            : options.department,
      }),
    } as never,
    { generateId: () => "new-id" } as never,
    {
      getBoolean: vi.fn(async (key: string) =>
        key === "PERSON_AUTO_EXCLUDE_WITHOUT_DEPARTMENT"
          ? options?.autoExcludeWithoutDepartment
          : false,
      ),
    } as never,
  );
  return { useCase, personRepository, graphService };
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

  it("preserves manually excluded people when department-based exclusion is disabled", async () => {
    const person = existingPerson(null);
    person.exclude();
    const { useCase, personRepository } = build(person, {
      department: null,
      autoExcludeWithoutDepartment: false,
    });

    await useCase.execute();

    expect(personRepository.update).toHaveBeenCalled();
    expect(person.isExcluded).toBe(true);
  });

  it("re-includes a person previously auto-excluded by sync", async () => {
    const person = existingPerson(null);
    person.exclude();
    person.update({ metadata: { graphAutoExcluded: true } });
    const { useCase } = build(person, { autoExcludeWithoutDepartment: false });
    await useCase.execute();
    expect(person.isExcluded).toBe(false);
    expect(person.metadata?.graphAutoExcluded).toBeUndefined();
  });

  it("creates a newly imported disabled person as inactive", async () => {
    const { useCase, personRepository, graphService } = build(null);
    graphService.fetchAllUsers.mockResolvedValue([
      { ...GRAPH_USER, accountEnabled: false },
    ]);
    await useCase.execute({ includeDisabled: true });
    expect(personRepository.create.mock.calls[0][0].isActive).toBe(false);
  });

  it("clears a removed manager but preserves it on lookup failure", async () => {
    const person = existingPerson(null);
    person.update({ managerId: "old-manager" });
    const setup = build(person);
    setup.personRepository.findByAzureAdId.mockResolvedValue(person as never);
    setup.graphService.fetchAllManagers.mockResolvedValue(
      new Map([["entra-1", { managerId: null }]]),
    );
    await setup.useCase.execute();
    expect(setup.personRepository.updateManager).toHaveBeenCalledWith(
      person.id,
      null,
    );
    setup.personRepository.updateManager.mockClear();
    setup.graphService.fetchAllManagers.mockResolvedValue(
      new Map([["entra-1", { managerId: null, error: "throttled" }]]),
    );
    const result = await setup.useCase.execute();
    expect(setup.personRepository.updateManager).not.toHaveBeenCalled();
    expect(person.managerId).toBe("old-manager");
    expect(result.errors[0].error).toContain("throttled");
  });

  it("blocks mass deactivation above both safety thresholds", async () => {
    const { useCase, personRepository } = build(null);
    const missing = Array.from({ length: 11 }, (_, i) =>
      existingPerson(`missing-${i}`),
    );
    personRepository.findAllWithAzureAdId.mockResolvedValue(missing as never);
    const result = await useCase.execute({ skipManagerLinking: true });
    expect(result.deactivated).toBe(0);
    expect(missing.every((person) => person.isActive)).toBe(true);
    expect(result.errors[0].error).toContain("Deactivation blocked");
  });

  it("allows 11 confirmed deactivations when they are exactly 10% of active people", async () => {
    const { useCase, personRepository, graphService } = build(null);
    const people = Array.from({ length: 110 }, (_, i) =>
      existingPerson(`missing-${i}`),
    );
    personRepository.findAllWithAzureAdId.mockResolvedValue(people as never);
    graphService.fetchUser.mockImplementation(async (id) =>
      Number(id.slice("missing-".length)) < 11 ? null : { ...GRAPH_USER, id },
    );
    const result = await useCase.execute({ skipManagerLinking: true });
    expect(result.deactivated).toBe(11);
    expect(people.filter((person) => !person.isActive)).toHaveLength(11);
    expect(result.errors).toEqual([]);
  });

  it("does not deactivate a filtered-out person whose directory account is enabled", async () => {
    const { useCase, personRepository, graphService } = build(null);
    const missing = existingPerson("filtered-user");
    personRepository.findAllWithAzureAdId.mockResolvedValue([missing] as never);
    graphService.fetchUser.mockResolvedValue({
      ...GRAPH_USER,
      id: "filtered-user",
    });
    const result = await useCase.execute({ skipManagerLinking: true });
    expect(result.deactivated).toBe(0);
    expect(missing.isActive).toBe(true);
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
