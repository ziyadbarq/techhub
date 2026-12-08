import { describe, expect, it } from "vitest";
import {
  evaluateEmployeeFilter,
  GraphUserSchema,
  type EmployeeFilterRules,
  type GraphUser,
} from "../graph-user.schema";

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

describe("evaluateEmployeeFilter", () => {
  const baseRules: EmployeeFilterRules = {
    includeGuests: false,
    includeDisabled: false,
    requireLicense: true,
    requireMail: true,
    requireFullName: true,
    requireOrgSignal: true,
    excludedPrefixes: ["svc-", "noreply", "info@"],
    allowedDomains: ["barq.com", "barraq.com.sa"],
    allowedEmployeeTypes: [],
  };

  const baseUser: GraphUser = {
    id: "10fa7c39-253a-46e6-97dc-07e3939aa045",
    displayName: "Abdullah Alzuwayed",
    userPrincipalName: "abdullah@barq.com",
    accountEnabled: true,
    businessPhones: [],
    givenName: "Abdullah",
    surname: "Alzuwayed",
    mail: "abdullah@barq.com",
    jobTitle: "Engineering Manager",
    department: "Technology",
    mobilePhone: null,
    officeLocation: "Riyadh",
    employeeId: "EMP-100",
    employeeHireDate: null,
    userType: "Member",
    employeeType: "Employee",
    companyName: "Barq",
    assignedLicenses: [{ skuId: "sku-e5" }],
  };

  it("includes a valid licensed employee", () => {
    expect(evaluateEmployeeFilter(baseUser, baseRules)).toEqual({
      included: true,
    });
  });

  it("excludes unlicensed shared mailboxes or service accounts", () => {
    expect(
      evaluateEmployeeFilter({ ...baseUser, assignedLicenses: [] }, baseRules),
    ).toEqual({ included: false, reason: "no_license" });
  });

  it("excludes accounts matching excluded prefixes", () => {
    expect(
      evaluateEmployeeFilter(
        {
          ...baseUser,
          mail: "svc-ci@barq.com",
          userPrincipalName: "svc-ci@barq.com",
        },
        baseRules,
      ),
    ).toEqual({ included: false, reason: "excluded_prefix" });
  });

  it("excludes accounts without any HR/org signal", () => {
    expect(
      evaluateEmployeeFilter(
        {
          ...baseUser,
          department: null,
          jobTitle: null,
          employeeId: null,
        },
        baseRules,
      ),
    ).toEqual({ included: false, reason: "missing_org_signal" });
  });

  it("excludes guest accounts by userType", () => {
    expect(
      evaluateEmployeeFilter({ ...baseUser, userType: "Guest" }, baseRules),
    ).toEqual({ included: false, reason: "guest" });
  });
});
