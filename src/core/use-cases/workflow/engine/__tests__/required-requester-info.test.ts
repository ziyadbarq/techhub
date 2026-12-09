import { describe, expect, it, vi } from "vitest";

import type { FormFieldDefinition } from "@/core/domain/workflow";
import { WorkflowEngine } from "../workflow-engine.use-case";
import { validateFormForPublish } from "../../validation/publish-form.validator";

const managerField = {
  key: "manager",
  label: "Manager",
  type: "SYSTEM_FIELD",
  required: true,
  position: 0,
  config: { systemField: "REQUESTER_MANAGER_NAME" },
};

function setup(
  field: FormFieldDefinition & { visibility?: string } = managerField,
  managerId: string | null = "manager-id",
  perStepFieldState?: Record<string, Record<string, "HIDDEN">>,
) {
  const person = {
    findFirst: vi.fn().mockResolvedValue({
      id: "requester-person",
      firstName: "Request",
      lastName: "Person",
      email: "requester@example.com",
      managerId,
      orgUnit: { managerId: null },
    }),
    findUnique: vi.fn().mockResolvedValue({
      id: "manager-id",
      firstName: "Line",
      lastName: "Manager",
      userId: "manager-user-id",
      isActive: true,
      isExcluded: false,
    }),
  };
  const tx = {
    person,
    accessService: { findMany: vi.fn().mockResolvedValue([]) },
  };
  const findWorkflow = vi
    .fn()
    .mockRejectedValue(new Error("validation passed"));
  const engine: WorkflowEngine = Object.assign(
    Object.create(WorkflowEngine.prototype),
    {
      prisma: { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) },
      logger: {
        debug: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        withTiming: (_name: string, fn: () => unknown) => fn(),
      },
      forms: {
        findById: vi.fn().mockResolvedValue({
          id: "form",
          isActive: true,
          workflowDefinitionId: "workflow",
        }),
        findPublishedVersion: vi.fn().mockResolvedValue({
          schemaJson: { fields: [field], perStepFieldState },
        }),
      },
      workflows: { findById: findWorkflow },
      expressionEvaluator: { evaluateBoolean: vi.fn().mockReturnValue(false) },
    },
  );
  return { engine, person, findWorkflow };
}

describe("required requester information", () => {
  it("allows a required system field in publish validation", () => {
    expect(
      validateFormForPublish({ fields: [managerField] }, new Set()).isValid,
    ).toBe(true);
  });

  it("accepts a manager resolved from the requester record", async () => {
    const { engine, person, findWorkflow } = setup();
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("validation passed");
    expect(person.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user", isActive: true } }),
    );
    expect(findWorkflow).toHaveBeenCalledOnce();
  });

  it("rejects a missing manager even if the client supplies one", async () => {
    const { engine, findWorkflow } = setup(managerField, null);
    await expect(
      engine.submit(
        { formId: "form", fieldValues: { manager: "Forged manager" } },
        { userId: "user" },
      ),
    ).rejects.toThrow("Required requester information is unavailable: Manager");
    expect(findWorkflow).not.toHaveBeenCalled();
  });

  it("does not require a conditionally hidden system field", async () => {
    const { engine, person } = setup({
      ...managerField,
      visibilityRules: { field: "showManager" },
    });
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("validation passed");
    expect(person.findFirst).not.toHaveBeenCalled();
  });

  it.each(["HIDDEN", "ADMINISTRATIVE"])(
    "does not require a field with %s visibility",
    async (visibility) => {
      const { engine, person } = setup({ ...managerField, visibility });
      await expect(
        engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
      ).rejects.toThrow("validation passed");
      expect(person.findFirst).not.toHaveBeenCalled();
    },
  );

  it("does not require a field hidden at submission", async () => {
    const { engine, person } = setup(managerField, null, {
      SUBMIT: { manager: "HIDDEN" },
    });
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("validation passed");
    expect(person.findFirst).not.toHaveBeenCalled();
  });

  it("rejects submission when the requester has no active person record", async () => {
    const { engine, person, findWorkflow } = setup();
    person.findFirst.mockResolvedValueOnce(null);
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("Required requester information is unavailable: Manager");
    expect(findWorkflow).not.toHaveBeenCalled();
  });

  it("uses the organisation manager when the requester has no line manager", async () => {
    const { engine, person } = setup(managerField, null);
    person.findFirst.mockResolvedValueOnce({
      id: "requester-person",
      firstName: "Request",
      lastName: "Person",
      email: "requester@example.com",
      managerId: null,
      orgUnit: { managerId: "org-manager" },
    });
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("validation passed");
    expect(person.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "org-manager" } }),
    );
  });

  it("rejects an inactive line manager", async () => {
    const { engine, person, findWorkflow } = setup();
    person.findUnique.mockResolvedValueOnce({
      id: "manager-id",
      firstName: "Former",
      lastName: "Manager",
      userId: "manager-user-id",
      isActive: false,
      isExcluded: false,
    });
    await expect(
      engine.submit({ formId: "form", fieldValues: {} }, { userId: "user" }),
    ).rejects.toThrow("Required requester information is unavailable: Manager");
    expect(findWorkflow).not.toHaveBeenCalled();
  });

  it("blocks submission when workflow requires a line manager for the chosen service", async () => {
    const { engine } = setup(
      {
        key: "service",
        label: "Service",
        type: "LOOKUP",
        required: true,
        position: 0,
        config: { dataSource: "ACCESS_SERVICES" },
      },
      null,
    );
    Object.assign(engine, {
      workflows: {
        findById: vi.fn().mockResolvedValue({ id: "workflow" }),
        findPublishedVersion: vi.fn().mockResolvedValue({
          id: "wf-v1",
          graphJson: {
            start: "mgr",
            steps: [
              {
                key: "mgr",
                type: "APPROVAL",
                position: 0,
                config: {
                  type: "APPROVAL",
                  assignees: [{ kind: "REQUESTER_MANAGER" }],
                  onlyWhenServiceRequiresManagerApproval: "service",
                },
              },
            ],
          },
        }),
      },
      accessServices: {
        findById: vi.fn().mockResolvedValue({
          id: "svc-1",
          slug: "airflow",
          requireManagerApproval: true,
        }),
      },
      referenceNumbers: {
        generate: vi.fn().mockRejectedValue(new Error("reached reference")),
      },
    });

    await expect(
      engine.submit(
        { formId: "form", fieldValues: { service: "svc-1" } },
        { userId: "user" },
      ),
    ).rejects.toThrow("do not have an active line manager assigned");
  });

  it("allows submission without a line manager when chosen service does not require manager approval", async () => {
    const { engine } = setup(
      {
        key: "service",
        label: "Service",
        type: "LOOKUP",
        required: true,
        position: 0,
        config: { dataSource: "ACCESS_SERVICES" },
      },
      null,
    );
    Object.assign(engine, {
      workflows: {
        findById: vi.fn().mockResolvedValue({ id: "workflow" }),
        findPublishedVersion: vi.fn().mockResolvedValue({
          id: "wf-v1",
          graphJson: {
            start: "mgr",
            steps: [
              {
                key: "mgr",
                type: "APPROVAL",
                position: 0,
                config: {
                  type: "APPROVAL",
                  assignees: [{ kind: "REQUESTER_MANAGER" }],
                  onlyWhenServiceRequiresManagerApproval: "service",
                },
              },
            ],
          },
        }),
      },
      accessServices: {
        findById: vi.fn().mockResolvedValue({
          id: "svc-2",
          slug: "public-tool",
          requireManagerApproval: false,
        }),
      },
      referenceNumbers: {
        generate: vi.fn().mockRejectedValue(new Error("reached reference")),
      },
    });

    await expect(
      engine.submit(
        { formId: "form", fieldValues: { service: "svc-2" } },
        { userId: "user" },
      ),
    ).rejects.toThrow("reached reference");
  });
});
