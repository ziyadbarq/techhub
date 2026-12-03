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
      firstName: "Line",
      lastName: "Manager",
    }),
  };
  const tx = { person };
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
});
