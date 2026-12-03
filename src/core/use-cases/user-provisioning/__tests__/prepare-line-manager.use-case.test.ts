import { describe, it, expect, vi } from "vitest";
import { PrepareLineManagerUseCase } from "../prepare-line-manager.use-case";
import type { IPersonRepository } from "@/core/repositories/person.repository.interface";
import type { IOrganizationUnitRepository } from "@/core/repositories/organization-unit.repository.interface";
import type { IMicrosoftGraphService } from "@/core/services/microsoft-graph.service.interface";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { EnsureUserAccountsForPeopleUseCase } from "../ensure-user-accounts-for-people.use-case";

type FakePerson = {
  id: string;
  isActive: boolean;
  azureAdId: string | null;
  managerId: string | null;
  orgUnitId: string;
  update: (p: { managerId: string | null }) => void;
};

function person(overrides: Partial<FakePerson>): FakePerson {
  const p: FakePerson = {
    id: "me",
    isActive: true,
    azureAdId: "aad-me",
    managerId: null,
    orgUnitId: "unit",
    update: (changes) => Object.assign(p, changes),
    ...overrides,
  };
  return p;
}

function setup(opts: {
  me: FakePerson;
  graphManager?: { id: string } | null;
  graphError?: boolean;
  unitManagerId?: string | null;
  graph?: boolean;
}) {
  const byAzure: Record<
    string,
    { id: string; isActive: boolean; isExcluded: boolean }
  > = {
    "aad-boss": { id: "boss", isActive: true, isExcluded: false },
  };
  const people = {
    findByUserId: vi.fn().mockResolvedValue(opts.me),
    findByAzureAdId: vi.fn(async (id: string) => byAzure[id] ?? null),
    findById: vi.fn(async (id: string) =>
      id === "boss" ? byAzure["aad-boss"] : null,
    ),
    updateManager: vi.fn().mockResolvedValue(undefined),
  } as unknown as IPersonRepository;
  const orgUnits = {
    findById: vi
      .fn()
      .mockResolvedValue({ managerId: opts.unitManagerId ?? null }),
  } as unknown as IOrganizationUnitRepository;
  const ensure = {
    execute: vi.fn().mockResolvedValue({}),
  } as unknown as EnsureUserAccountsForPeopleUseCase;
  const graph = {
    fetchUserManager: opts.graphError
      ? vi.fn().mockRejectedValue(new Error("403"))
      : vi.fn().mockResolvedValue(opts.graphManager ?? null),
  } as unknown as IMicrosoftGraphService;
  const logger = { warn: vi.fn() } as unknown as ILoggerService;
  const useCase = new PrepareLineManagerUseCase(
    people,
    orgUnits,
    ensure,
    logger,
    opts.graph === false ? null : graph,
  );
  return { useCase, people, ensure, graph };
}

describe("PrepareLineManagerUseCase", () => {
  it("links the manager from Active Directory when none is stored", async () => {
    const me = person({});
    const { useCase, people, ensure } = setup({
      me,
      graphManager: { id: "aad-boss" },
      unitManagerId: "head",
    });
    const result = await useCase.execute({ userId: "u", ensureAccount: true });
    expect(result).toEqual({
      managerPersonId: "boss",
      linkedFromDirectory: true,
    });
    expect(people.updateManager).toHaveBeenCalledWith("me", "boss");
    expect(ensure.execute).toHaveBeenCalledWith({
      personIds: ["boss"],
      requestedBy: undefined,
    });
  });

  it("clears a removed directory manager and falls back to the unit manager", async () => {
    const me = person({ managerId: "boss" });
    const { useCase, graph } = setup({ me, unitManagerId: "head" });
    const result = await useCase.execute({ userId: "u", ensureAccount: false });
    expect(result.managerPersonId).toBe("head");
    expect(me.managerId).toBeNull();
    expect(graph.fetchUserManager).toHaveBeenCalled();
  });

  it("keeps the stored manager if the directory lookup fails", async () => {
    const { useCase } = setup({
      me: person({ managerId: "boss" }),
      graphError: true,
    });
    expect(
      (await useCase.execute({ userId: "u", ensureAccount: false }))
        .managerPersonId,
    ).toBe("boss");
  });

  it("falls back to the unit manager when the directory fails", async () => {
    const { useCase, ensure } = setup({
      me: person({}),
      graphError: true,
      unitManagerId: "head",
    });
    const result = await useCase.execute({ userId: "u", ensureAccount: false });
    expect(result).toEqual({
      managerPersonId: "head",
      linkedFromDirectory: false,
    });
    expect(ensure.execute).not.toHaveBeenCalled();
  });

  it("works without Microsoft Graph configured", async () => {
    const { useCase } = setup({ me: person({}), graph: false });
    expect(
      (await useCase.execute({ userId: "u", ensureAccount: true }))
        .managerPersonId,
    ).toBeNull();
  });
});
