import { describe, it, expect } from "vitest";
import {
  lineManagerPersonId,
  workflowLineManagerRequirement,
} from "../line-manager";

describe("lineManagerPersonId", () => {
  it("uses the manager from the directory first", () => {
    expect(
      lineManagerPersonId({
        id: "me",
        managerId: "ad-boss",
        orgUnitManagerId: "head",
      }),
    ).toBe("ad-boss");
  });

  it("falls back to the unit's manager", () => {
    expect(
      lineManagerPersonId({
        id: "me",
        managerId: null,
        orgUnitManagerId: "head",
      }),
    ).toBe("head");
  });

  it("never returns the person themselves", () => {
    expect(
      lineManagerPersonId({
        id: "head",
        managerId: null,
        orgUnitManagerId: "head",
      }),
    ).toBeNull();
    expect(
      lineManagerPersonId({
        id: "me",
        managerId: "me",
        orgUnitManagerId: null,
      }),
    ).toBeNull();
  });
});

describe("workflowLineManagerRequirement", () => {
  it("returns never when no step assigns REQUESTER_MANAGER", () => {
    expect(
      workflowLineManagerRequirement({
        steps: [
          {
            type: "APPROVAL",
            config: { type: "APPROVAL", assignees: [{ kind: "USER" }] },
          },
        ],
      }),
    ).toEqual({ kind: "never" });
  });

  it("returns always when a human step unconditionally uses REQUESTER_MANAGER", () => {
    expect(
      workflowLineManagerRequirement({
        steps: [
          {
            type: "APPROVAL",
            config: {
              type: "APPROVAL",
              assignees: [{ kind: "REQUESTER_MANAGER" }],
            },
          },
        ],
      }),
    ).toEqual({ kind: "always" });
  });

  it("returns when_service_requires when gated on an access service field", () => {
    expect(
      workflowLineManagerRequirement({
        steps: [
          {
            type: "APPROVAL",
            config: {
              type: "APPROVAL",
              assignees: [{ kind: "REQUESTER_MANAGER" }],
              onlyWhenServiceRequiresManagerApproval: "service",
            },
          },
        ],
      }),
    ).toEqual({ kind: "when_service_requires", serviceFieldKeys: ["service"] });
  });

  it("returns never when REQUESTER_MANAGER is wrapped in a FALLBACK spec", () => {
    expect(
      workflowLineManagerRequirement({
        steps: [
          {
            type: "APPROVAL",
            config: {
              type: "APPROVAL",
              assignees: [{ kind: "FALLBACK" }],
            },
          },
        ],
      }),
    ).toEqual({ kind: "never" });
  });
});
