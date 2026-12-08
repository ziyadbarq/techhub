/**
 * Microsoft Graph User Schema
 *
 * Zod validation schemas for Microsoft Graph API user responses.
 * These schemas validate data received from the Graph API and provide
 * type-safe transformation to Person entity format.
 *
 * Features:
 * - Email domain filtering (only @barq.com and @barraq.com.sa)
 * - Department/office normalization for messy Graph data
 * - Automatic role assignment based on department and title
 */

import { z } from "zod";
import {
  isValidEmailDomain,
  normalizeDepartment,
  normalizeOffice,
  determineRoleFromDeptTitle,
} from "./graph-normalization";

/**
 * Schema for a single user from Microsoft Graph API
 *
 * Based on the /users endpoint response with selected fields:
 * $select=id,givenName,surname,displayName,mail,userPrincipalName,
 *         businessPhones,mobilePhone,employeeId,jobTitle,department,
 *         officeLocation,accountEnabled,employeeHireDate
 */
export const GraphUserSchema = z.object({
  // Always present (100% populated)
  id: z.string().uuid(), // Azure AD Object ID (GUID)
  displayName: z.string(),
  userPrincipalName: z.string(), // Login UPN (always present)
  accountEnabled: z.boolean(),
  businessPhones: z.array(z.string()),

  // Usually present for internal users (~60-100%)
  givenName: z.string().nullable(),
  surname: z.string().nullable(),
  mail: z.string().email().nullable(),
  jobTitle: z.string().nullable(),
  department: z.string().nullable(),
  mobilePhone: z.string().nullable(),
  officeLocation: z.string().nullable(),

  // Requires AD admin to populate (0% by default)
  employeeId: z.string().nullable(),
  employeeHireDate: z.string().datetime().nullable(),

  // Enhanced employee identification fields (optional for backward compatibility)
  userType: z.string().nullable().optional(),
  employeeType: z.string().nullable().optional(),
  companyName: z.string().nullable().optional(),
  assignedLicenses: z
    .array(
      z.object({
        skuId: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

/**
 * Schema for paginated Graph API users response
 */
export const GraphUsersResponseSchema = z.object({
  "@odata.context": z.string(),
  "@odata.nextLink": z.string().optional(),
  value: z.array(GraphUserSchema),
});

/**
 * Schema for manager response from Graph API
 */
export const GraphManagerResponseSchema = z.object({
  id: z.string().uuid(), // Azure AD Object ID (GUID)
  displayName: z.string().optional(),
});

/**
 * Type for a validated Graph user
 */
export type GraphUser = z.infer<typeof GraphUserSchema>;

/**
 * Type for paginated Graph API response
 */
export type GraphUsersResponse = z.infer<typeof GraphUsersResponseSchema>;

/**
 * Type for manager response
 */
export type GraphManagerResponse = z.infer<typeof GraphManagerResponseSchema>;

/**
 * Options for fetching users from Graph API
 */
export interface FetchUsersOptions {
  /**
   * Include disabled (accountEnabled: false) users
   * @default false
   */
  includeDisabled?: boolean;

  /**
   * Include guest/external users (#EXT# in UPN)
   * @default false
   */
  includeGuests?: boolean;

  /**
   * Optional Entra ID security group Object ID to scope sync to group members
   */
  groupId?: string;
}

/**
 * Input data for creating/updating a Person from Graph user
 */
export interface PersonSyncInput {
  azureAdId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  mobile: string | null;
  employeeId: string | null;
  title: string | null;
  department: string | null;
  office: string | null;
  isActive: boolean;
  hireDate: Date | null;
  orgUnitId: string;
  locationId: string | null;
  primaryRoleId: string;
}

/**
 * Options for transforming Graph user to Person
 */
export interface TransformGraphUserOptions {
  /** Default org unit ID (fallback if department not mapped) */
  defaultOrgUnitId: string;
  /** Map of role names to role IDs */
  roleMap: Map<string, string>;
  /** Map of org unit codes to org unit IDs (e.g., "ENG" -> "clxyz123") */
  orgUnitCodeToIdMap: Map<string, string>;
  /** Map of location codes to location IDs (e.g., "RUH-HQ" -> "clxyz456") */
  locationCodeToIdMap: Map<string, string>;
}

/**
 * Result of a sync operation
 */
export interface SyncResult {
  created: number;
  updated: number;
  deactivated: number;
  /** Users auto-excluded due to missing department (service accounts) */
  excluded: number;
  /**
   * Existing persons (imported or entered by hand, no Entra ID yet) linked
   * to their Entra account by email. Also counted in `updated`.
   */
  linked?: number;
  errors: Array<{
    azureAdId: string;
    email?: string;
    error: string;
  }>;
  /** Breakdown of excluded accounts by reason (e.g., no_license, excluded_prefix) */
  exclusionBreakdown?: Record<string, number>;
  /** Sample excluded accounts (up to 5 per reason) for admin preview/auditing */
  excludedSamples?: Array<{
    reason: string;
    azureAdId: string;
    displayName: string;
    email?: string;
  }>;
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
  user: GraphUser,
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

/**
 * Checks if a user is an internal Barq user.
 *
 * A user is considered internal if:
 * 1. Not a guest/external user (no #EXT# in UPN)
 * 2. Has a valid Barq email domain (@barq.com or @barraq.com.sa)
 *
 * @param user - Graph user to check
 * @returns true if user is internal Barq employee, false otherwise
 */
export function isInternalUser(user: GraphUser): boolean {
  // Check for guest/external flag
  if (user.userPrincipalName.includes("#EXT#")) {
    return false;
  }

  // Check email domain (use mail if available, otherwise extract from UPN)
  const email = user.mail || user.userPrincipalName;
  return isValidEmailDomain(email);
}

/**
 * Transforms a Microsoft Graph user to Person sync input
 *
 * Features:
 * - Normalizes department and office values (handles typos, variations)
 * - Maps normalized department code to actual org unit ID
 * - Maps normalized office code to actual location ID
 * - Automatically assigns role based on department and job title
 * - Stores raw department for reference
 *
 * @param graphUser - Validated Graph user data
 * @param options - Transform options with maps for lookups
 * @returns Data ready for Person upsert
 */
export function transformGraphUserToPerson(
  graphUser: GraphUser,
  options: TransformGraphUserOptions,
): PersonSyncInput {
  // Extract name parts with fallbacks
  const nameParts = graphUser.displayName.split(" ");
  const firstName = graphUser.givenName || nameParts[0] || "Unknown";
  const lastName = graphUser.surname || nameParts.slice(1).join(" ") || "User";

  // Determine email (mail preferred, UPN fallback for guests)
  let email = graphUser.mail || graphUser.userPrincipalName;

  // Clean up guest UPN format: user_domain.com#EXT#@tenant.onmicrosoft.com
  if (email.includes("#EXT#")) {
    email = email.split("#EXT#")[0].replace("_", "@");
  }

  // Normalize department and office for internal matching
  const normalizedDeptCode = normalizeDepartment(graphUser.department);
  const normalizedOfficeCode = normalizeOffice(graphUser.officeLocation);

  // Look up org unit ID from normalized department code
  // Falls back to default org unit if no match
  const orgUnitId = normalizedDeptCode
    ? (options.orgUnitCodeToIdMap.get(normalizedDeptCode) ??
      options.defaultOrgUnitId)
    : options.defaultOrgUnitId;

  // Look up location ID from normalized office code
  const locationId = normalizedOfficeCode
    ? (options.locationCodeToIdMap.get(normalizedOfficeCode) ?? null)
    : null;

  // Determine role based on department and title
  const roleName = determineRoleFromDeptTitle(
    normalizedDeptCode,
    graphUser.jobTitle,
  );

  // Get role ID from map, fallback to viewer
  const primaryRoleId =
    options.roleMap.get(roleName) ||
    options.roleMap.get("viewer") ||
    // Last resort: just use the first role ID in the map
    Array.from(options.roleMap.values())[0];

  return {
    azureAdId: graphUser.id, // Immutable source of truth
    firstName,
    lastName,
    email: email.toLowerCase(),
    phone: graphUser.businessPhones[0] || null,
    mobile: graphUser.mobilePhone,
    employeeId: graphUser.employeeId,
    title: graphUser.jobTitle,
    // Store raw department for display
    department: graphUser.department,
    // Store raw office location for display
    office: graphUser.officeLocation,
    isActive: graphUser.accountEnabled,
    hireDate: graphUser.employeeHireDate
      ? new Date(graphUser.employeeHireDate)
      : null,
    orgUnitId,
    locationId,
    primaryRoleId,
  };
}
