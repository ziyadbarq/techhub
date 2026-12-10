/**
 * Domain rules for filtering Microsoft Graph directory users during employee sync.
 */

export interface FilterableGraphUser {
  userType?: string | null;
  userPrincipalName: string;
  accountEnabled?: boolean | null;
  mail?: string | null;
  givenName?: string | null;
  surname?: string | null;
  assignedLicenses?: unknown[];
  employeeType?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  employeeId?: string | null;
}

export type EmployeeExclusionReason =
  | "guest"
  | "disabled"
  | "invalid_domain"
  | "no_license"
  | "no_mail"
  | "incomplete_name"
  | "excluded_prefix"
  | "excluded_employee_type"
  | "missing_org_signal";

export interface EmployeeFilterRules {
  includeGuests: boolean;
  includeDisabled: boolean;
  requireLicense: boolean;
  requireMail: boolean;
  requireFullName: boolean;
  requireOrgSignal: boolean;
  excludedPrefixes: string[];
  allowedDomains: string[];
  allowedEmployeeTypes: string[];
}

export function parseCsvSetting(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);
}

export function evaluateEmployeeFilter(
  user: FilterableGraphUser,
  rules: EmployeeFilterRules,
): { included: true } | { included: false; reason: EmployeeExclusionReason } {
  if (
    !rules.includeGuests &&
    (user.userType?.toLowerCase() === "guest" ||
      user.userPrincipalName.includes("#EXT#"))
  ) {
    return { included: false, reason: "guest" };
  }

  if (!rules.includeDisabled && !user.accountEnabled) {
    return { included: false, reason: "disabled" };
  }

  const primaryAddress = (user.mail || user.userPrincipalName || "")
    .trim()
    .toLowerCase();

  if (rules.allowedDomains.length > 0) {
    const domain = primaryAddress.split("@")[1] ?? "";
    if (!rules.allowedDomains.includes(domain)) {
      return { included: false, reason: "invalid_domain" };
    }
  }

  if (rules.excludedPrefixes.length > 0) {
    const upnLower = user.userPrincipalName.trim().toLowerCase();
    const matchesPrefix = rules.excludedPrefixes.some(
      (prefix) =>
        primaryAddress.startsWith(prefix) || upnLower.startsWith(prefix),
    );
    if (matchesPrefix) {
      return { included: false, reason: "excluded_prefix" };
    }
  }

  if (rules.requireMail && (!user.mail || !user.mail.trim())) {
    return { included: false, reason: "no_mail" };
  }

  if (
    rules.requireFullName &&
    (!user.givenName?.trim() || !user.surname?.trim())
  ) {
    return { included: false, reason: "incomplete_name" };
  }

  if (
    rules.requireLicense &&
    user.assignedLicenses !== undefined &&
    user.assignedLicenses.length === 0
  ) {
    return { included: false, reason: "no_license" };
  }

  if (rules.allowedEmployeeTypes.length > 0) {
    const empType = user.employeeType?.trim().toLowerCase() ?? "";
    if (!empType || !rules.allowedEmployeeTypes.includes(empType)) {
      return { included: false, reason: "excluded_employee_type" };
    }
  }

  if (
    rules.requireOrgSignal &&
    !user.department?.trim() &&
    !user.jobTitle?.trim() &&
    !user.employeeId?.trim()
  ) {
    return { included: false, reason: "missing_org_signal" };
  }

  return { included: true };
}
