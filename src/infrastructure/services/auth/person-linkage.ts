import type { IIdGenerator } from "@/core/services/id-generator.service.interface";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaWithEncryption } from "./prisma-auth-encryption";

let _logger: ILoggerService | null = null;
function getLogger(): ILoggerService {
  if (!_logger) {
    _logger = getContainer().get<ILoggerService>(DI_TOKENS.ILoggerService);
  }
  return _logger;
}

let _idGenerator: IIdGenerator | null = null;
function getIdGenerator(): IIdGenerator {
  if (!_idGenerator) {
    _idGenerator = getContainer().get<IIdGenerator>(DI_TOKENS.IIdGenerator);
  }
  return _idGenerator;
}

export type PersonLinkResult =
  | { status: "already-linked"; personId: string }
  | { status: "linked-existing"; personId: string }
  | { status: "created"; personId: string }
  | {
      status: "blocked";
      reason:
        | "missing-org-unit"
        | "missing-viewer-role"
        | "conflict"
        | "person-not-found"
        | "person-inactive"
        | "person-excluded";
      message: string;
    };

/**
 * Validate whether an email has an active, non-excluded Person record for SSO.
 */
export const validatePersonForSSO = async (
  email: string,
): Promise<
  | {
      valid: true;
      personId: string;
      person: { firstName: string; lastName: string };
    }
  | {
      valid: false;
      reason: "person-not-found" | "person-inactive" | "person-excluded";
      message: string;
    }
> => {
  const normalizedEmail = email.toLowerCase();

  const person = await getPrismaWithEncryption().person.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      isActive: true,
      isExcluded: true,
    },
  });

  if (!person) {
    return {
      valid: false,
      reason: "person-not-found",
      message:
        "No employee record found for this email. Please contact IT to be added to the system.",
    };
  }

  if (!person.isActive) {
    return {
      valid: false,
      reason: "person-inactive",
      message:
        "Your employee account has been deactivated. Please contact IT for assistance.",
    };
  }

  if (person.isExcluded) {
    return {
      valid: false,
      reason: "person-excluded",
      message:
        "This account is not permitted to access the system. Please contact IT for assistance.",
    };
  }

  return {
    valid: true,
    personId: person.id,
    person: { firstName: person.firstName, lastName: person.lastName },
  };
};

const parseName = (name?: string | null) => {
  if (!name) return { firstName: "New", lastName: "User" };
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0] || "New", lastName: "User" };
  }
  const [first, ...rest] = parts;
  return { firstName: first || "New", lastName: rest.join(" ") || "User" };
};

const meaningfulDisplayName = (name?: string | null): string | null => {
  const value = name?.trim();
  if (!value || value.includes("@")) return null;
  if (/^(unnamed|new) user$/i.test(value)) return null;
  return value;
};

const hasPlaceholderPersonName = (firstName: string, lastName: string) =>
  /^(new|unnamed)$/i.test(firstName.trim()) && /^user$/i.test(lastName.trim());

/**
 * Better Auth does not refresh an existing User's profile fields on every
 * OAuth login. Read the authoritative Microsoft display name from Graph using
 * the freshly stored, decrypted account access token instead.
 */
export const fetchMicrosoftDisplayName = async (
  userId: string,
): Promise<string | null> => {
  try {
    const account = await getPrismaWithEncryption().account.findFirst({
      where: { userId, provider: "microsoft" },
      orderBy: { updatedAt: "desc" },
      select: { accessToken: true },
    });
    if (!account?.accessToken) return null;

    const response = await fetch(
      "https://graph.microsoft.com/v1.0/me?$select=displayName,givenName,surname",
      {
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) {
      getLogger().warn("[Auth Debug] Microsoft Graph profile lookup failed", {
        userId,
        status: response.status,
      });
      return null;
    }

    const profile = (await response.json()) as {
      displayName?: string | null;
      givenName?: string | null;
      surname?: string | null;
    };
    return meaningfulDisplayName(
      profile.displayName ??
        [profile.givenName, profile.surname].filter(Boolean).join(" "),
    );
  } catch (error) {
    getLogger().warn("Microsoft Graph profile lookup failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
};

export const ensurePersonLinkedToUser = async (
  user: {
    id: string;
    email?: string | null;
    name?: string | null;
  },
  options: { allowCreation?: boolean } = { allowCreation: true },
): Promise<PersonLinkResult> => {
  const { allowCreation = true } = options;
  const normalizedEmail = user.email?.toLowerCase() ?? null;

  try {
    return await getPrismaWithEncryption().$transaction(
      async (
        tx: Omit<
          PrismaClient,
          "$extends" | "$transaction" | "$disconnect" | "$connect" | "$on"
        >,
      ): Promise<PersonLinkResult> => {
        const displayName = meaningfulDisplayName(user.name);
        const parsedDisplayName = displayName ? parseName(displayName) : null;

        // OAuth providers can enrich an existing Better Auth user on a later
        // login. Persist that name so accounts initially created without the
        // Microsoft `name` claim recover automatically.
        if (displayName) {
          await tx.user.update({
            where: { id: user.id },
            data: { name: displayName },
          });
        }

        // Already linked
        const existingPerson = await tx.person.findFirst({
          where: { userId: user.id },
        });
        if (existingPerson) {
          if (
            parsedDisplayName &&
            hasPlaceholderPersonName(
              existingPerson.firstName,
              existingPerson.lastName,
            )
          ) {
            await tx.person.update({
              where: { id: existingPerson.id },
              data: parsedDisplayName,
            });
          }
          return { status: "already-linked", personId: existingPerson.id };
        }

        // Try to link by email if a person exists without a userId
        if (normalizedEmail) {
          const personByEmail = await tx.person.findFirst({
            where: {
              email: { equals: normalizedEmail, mode: "insensitive" },
            },
          });

          if (personByEmail) {
            if (personByEmail.userId && personByEmail.userId !== user.id) {
              return {
                status: "blocked",
                reason: "conflict",
                message:
                  "Person record already linked to a different user. Manual cleanup required.",
              };
            }

            const shouldRepairPlaceholder =
              parsedDisplayName &&
              hasPlaceholderPersonName(
                personByEmail.firstName,
                personByEmail.lastName,
              );
            const updated = await tx.person.update({
              where: { id: personByEmail.id },
              data: {
                userId: user.id,
                ...(shouldRepairPlaceholder ? parsedDisplayName : {}),
              },
            });

            return { status: "linked-existing", personId: updated.id };
          }
        }

        // If creation is not allowed (SSO), return blocked
        if (!allowCreation) {
          return {
            status: "blocked",
            reason: "person-not-found",
            message:
              "No employee record found for this email. SSO requires an existing Person record.",
          };
        }

        // Create a new person using defaults (only for email/password auth)
        const orgUnit = await tx.organizationUnit.findFirst({
          orderBy: { createdAt: "asc" },
        });
        if (!orgUnit) {
          return {
            status: "blocked",
            reason: "missing-org-unit",
            message:
              "No organization units found – seed foundation data first.",
          };
        }

        const viewerRole = await tx.role.findUnique({
          where: { name: "viewer" },
        });
        if (!viewerRole) {
          return {
            status: "blocked",
            reason: "missing-viewer-role",
            message: "Viewer role not found – seed RBAC data first.",
          };
        }

        const { firstName, lastName } = parseName(user.name ?? user.email);
        const email =
          normalizedEmail ??
          // Fallback email for environments without identity provider email
          `${user.id}@local.barq`;

        // Use upsert to handle race conditions where person with email already exists
        const createdPerson = await tx.person.upsert({
          where: { email },
          create: {
            id: getIdGenerator().generateId(),
            userId: user.id,
            firstName,
            lastName,
            email,
            orgUnitId: orgUnit.id,
            isActive: true,
          },
          update: {
            // If person already exists, link to user
            userId: user.id,
            firstName,
            lastName,
            isActive: true,
          },
        });

        // Ensure the user has at least the viewer role for permissions
        const existingViewerRole = await tx.userRole.findUnique({
          where: {
            userId_roleId: {
              userId: user.id,
              roleId: viewerRole.id,
            },
          },
        });

        if (!existingViewerRole) {
          await tx.userRole.create({
            data: {
              id: getIdGenerator().generateId(),
              userId: user.id,
              roleId: viewerRole.id,
              createdAt: new Date(),
            },
          });
        }

        return { status: "created", personId: createdPerson.id };
      },
    );
  } catch (error) {
    getLogger().error(
      "Failed to ensure person linkage",
      error instanceof Error ? error : new Error(String(error)),
      {
        userId: user.id,
        userEmail: normalizedEmail ?? user.email ?? "unknown",
      },
    );
    return {
      status: "blocked",
      reason: "conflict",
      message: "Unexpected error linking user to person.",
    };
  }
};
