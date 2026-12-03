import { describe, expect, it } from "vitest";
import { GraphUserSchema } from "../graph-user.schema";

describe("Graph user profile validation", () => {
  it("rejects a selected property that is absent rather than treating it as null", () => {
    const user = {
      id: "10fa7c39-253a-46e6-97dc-07e3939aa045",
      displayName: "Test Person",
      userPrincipalName: "test@barq.com",
      accountEnabled: true,
      businessPhones: [],
      givenName: "Test",
      surname: "Person",
      mail: "test@barq.com",
      jobTitle: null,
      department: null,
      mobilePhone: null,
      officeLocation: null,
      employeeId: null,
    };
    expect(GraphUserSchema.safeParse(user).success).toBe(false);
    expect(
      GraphUserSchema.safeParse({ ...user, employeeHireDate: null }).success,
    ).toBe(true);
  });
});
