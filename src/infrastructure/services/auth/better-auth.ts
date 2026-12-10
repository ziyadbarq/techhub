import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IEmailService } from "@/core/services/email.service.interface";
import {
  ensureSsoUserDefaults,
  isMicrosoftCallback,
} from "./sso-user-defaults";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { IIdGenerator } from "@/core/services/id-generator.service.interface";
import type { IPermissionCacheService } from "@/core/services/permission-cache.service.interface";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { PrismaClient } from "@/generated/prisma/client";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { lastLoginMethod, twoFactor } from "better-auth/plugins";
import { nextCookies } from "./plugins/next-cookies";
import { getSessionEligibility } from "./session-eligibility";
import { getPrismaWithEncryption } from "./prisma-auth-encryption";
import {
  ensurePersonLinkedToUser,
  fetchMicrosoftDisplayName,
  validatePersonForSSO,
} from "./person-linkage";

/**
 * Prisma Client Extension for Token Encryption
 *
 * Automatically encrypts OAuth tokens before storing in database
 * and decrypts them when retrieving from database.
 *
 * Uses AES-256-GCM encryption with:
 * - Random IV per encryption
 * - Random salt per encryption
 * - PBKDF2 key derivation (100,000 iterations)
 * - Authentication tag verification
 *
 * Prisma v7: Extends singleton client from client.ts
 * IMPORTANT: Always use the singleton to avoid multiple connection pools
 */
const authDebugEnabled = process.env.AUTH_DEBUG_LOGS === "true";
const BOOTSTRAP_BYPASS_HEADER = "x-techhub-setup-bootstrap";
const SETUP_BOOTSTRAP_TOKEN = randomBytes(32).toString("hex");
const SYSTEM_ADMIN_ROLE_NAME = "system-administrator";

/**
 * Returns internal headers authorizing the first-admin setup bootstrap signup.
 * Uses a per-process random token so external HTTP callers cannot spoof it.
 */
export function getSetupBootstrapHeaders(): Headers {
  return new Headers({
    [BOOTSTRAP_BYPASS_HEADER]: SETUP_BOOTSTRAP_TOKEN,
  });
}

function isValidSetupBootstrapHeader(
  headerValue: string | null | undefined,
): boolean {
  if (!headerValue) return false;
  const expected = Buffer.from(SETUP_BOOTSTRAP_TOKEN, "utf8");
  const actual = Buffer.from(headerValue, "utf8");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

type AuthLogLevel = "debug" | "info" | "warn" | "error";

/**
 * Get logger from DI container
 * Lazy initialization to avoid circular dependencies
 */
let _logger: ILoggerService | null = null;
function getLogger(): ILoggerService {
  if (!_logger) {
    _logger = getContainer().get<ILoggerService>(DI_TOKENS.ILoggerService);
  }
  return _logger;
}

/**
 * Get ID generator from DI container
 * Lazy initialization to avoid circular dependencies
 */
let _idGenerator: IIdGenerator | null = null;
function getIdGenerator(): IIdGenerator {
  if (!_idGenerator) {
    _idGenerator = getContainer().get<IIdGenerator>(DI_TOKENS.IIdGenerator);
  }
  return _idGenerator;
}

const authDebugLog = (
  level: AuthLogLevel,
  message: string,
  meta?: Record<string, unknown>,
) => {
  if (!authDebugEnabled) return;
  const payload = meta
    ? Object.fromEntries(
        Object.entries(meta).map(([key, value]) => {
          if (key.toLowerCase().includes("email")) return [key, "[REDACTED]"];
          if (key.toLowerCase().includes("password"))
            return [key, "[REDACTED]"];
          return [key, value];
        }),
      )
    : undefined;

  // Use structured logging via ILoggerService
  const logger = getLogger();
  switch (level) {
    case "info":
      logger.info(`[Auth Debug] ${message}`, payload);
      break;
    case "warn":
      logger.warn(`[Auth Debug] ${message}`, payload);
      break;
    case "error":
      logger.error(`[Auth Debug] ${message}`, new Error(message), payload);
      break;
    default:
      logger.debug(`[Auth Debug] ${message}`, payload);
  }
};

const getEmailService = (): IEmailService => {
  const container = getContainer();
  return container.get<IEmailService>(DI_TOKENS.IEmailService);
};

/**
 * Better Auth instance - lazy initialization
 * Avoids DI container resolution during module evaluation.
 */
const createAuth = () =>
  betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    basePath: "/api/auth",

    database: prismaAdapter(
      getPrismaWithEncryption(authDebugLog) as unknown as PrismaClient,
      {
        provider: "postgresql",
      },
    ),

    account: {
      fields: {
        accountId: "providerAccountId",
        providerId: "provider",
        accessTokenExpiresAt: "expiresAt",
      },
      accountLinking: {
        enabled: true,
        trustedProviders: ["microsoft"],
        requireLocalEmailVerified: true,
      },
    },

    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const reason = await getSessionEligibility(
              getPrismaWithEncryption(),
              session.userId,
            );
            if (reason) {
              getLogger().warn(
                "Session creation blocked for ineligible person",
                {
                  userId: session.userId,
                  reason,
                },
              );
              throw new APIError("FORBIDDEN", {
                message: "This account is not permitted to access the system.",
              });
            }
          },
          after: async (session) => {
            try {
              const reason = await getSessionEligibility(
                getPrismaWithEncryption(),
                session.userId,
              );
              if (!reason) return;
              getLogger().warn("New session revoked for ineligible person", {
                userId: session.userId,
                reason,
              });
              throw new APIError("FORBIDDEN", {
                message: "This account is not permitted to access the system.",
              });
            } catch (error) {
              await getPrismaWithEncryption().session.deleteMany({
                where: { sessionToken: session.token, userId: session.userId },
              });
              throw error;
            }
          },
        },
      },
    },

    // Email/Password authentication (always enabled to allow login)
    // Registration is controlled via UI (NEXT_PUBLIC_ENABLE_EMAIL_REGISTRATION)
    // This ensures existing users can still log in even when registration is disabled
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification: false, // Keep false - verification is optional (badge indicator only)
      resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
      sendResetPassword: async ({ user, url }) => {
        const emailService = getEmailService();
        await emailService.sendTemplatedEmail(user.email, "password-reset", {
          name: user.name || "User",
          resetLink: url,
          expiresIn: "1 hour",
        });
      },
    },

    // Email verification configuration (optional - doesn't block access)
    // Auto-sends on signup, users can resend from profile
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24, // 24 hours
      sendVerificationEmail: async ({ user, url }) => {
        const emailService = getEmailService();
        await emailService.sendTemplatedEmail(
          user.email,
          "email-verification",
          {
            name: user.name || "User",
            verificationLink: url,
            expiresIn: "24 hours",
          },
        );
      },
    },

    socialProviders: {
      microsoft: {
        clientId: process.env.MICROSOFT_CLIENT_ID as string,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET as string,
        tenantId: process.env.MICROSOFT_TENANT_ID || "common",

        // Microsoft Graph API scopes
        scope: [
          "openid",
          "email",
          "profile",
          "offline_access", // Critical for refresh tokens
        ],

        // Store additional data from Microsoft
        mapProfileToUser: (profile) => ({
          email:
            profile.email ||
            profile.preferred_username ||
            profile.upn ||
            profile.userPrincipalName,
          name:
            profile.name ||
            profile.displayName ||
            [profile.given_name, profile.family_name]
              .filter(Boolean)
              .join(" ") ||
            undefined,
          image: profile.picture || "",
          // Better Auth will convert boolean true to a timestamp when persisting
          emailVerified: true,
        }),
      },
    },

    session: {
      fields: {
        token: "sessionToken",
        expiresAt: "expires",
      },
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // 1 day
      cookieCache: {
        enabled: false,
        maxAge: 10 * 60, // 10 minutes (increased for internal enterprise app)
      },
    },

    // Rate limiting configuration - relaxed for internal enterprise app
    // Default: 100 req/10s is too restrictive for SSR + client session checks
    rateLimit: {
      enabled: true,
      window: 60, // 60 seconds window
      max: 500, // 500 requests per minute globally
      storage: "memory", // Memory storage for single-server PM2 deployment
      customRules: {
        // Session endpoint - high limit for SSR/client needs
        "/get-session": {
          window: 60,
          max: 2000, // Very generous for internal app
        },
        // Auth endpoints - keep restrictive for security
        "/sign-in/*": {
          window: 60,
          max: 20, // 20 sign-in attempts per minute
        },
        "/sign-up/*": {
          window: 60,
          max: 10, // 10 sign-up attempts per minute
        },
        "/reset-password/*": {
          window: 300, // 5 minutes
          max: 5, // 5 reset attempts per 5 minutes
        },
        "/callback/*": {
          window: 60,
          max: 50, // OAuth callbacks
        },
      },
    },

    advanced: {
      database: {
        generateId: () => {
          // Use cuid2 for better collision resistance and sortability
          return getIdGenerator().generateId();
        },
      },
    },

    // Single-origin deployments can omit TRUSTED_ORIGINS; Better Auth then
    // trusts the canonical BETTER_AUTH_URL. Set TRUSTED_ORIGINS only for
    // additional exact browser origins such as aliases or transition URLs.
    trustedOrigins: process.env.TRUSTED_ORIGINS
      ? process.env.TRUSTED_ORIGINS.split(",").map((o) => o.trim())
      : [process.env.BETTER_AUTH_URL || "http://localhost:3000"],

    plugins: [
      nextCookies(),
      lastLoginMethod({
        // Use default logic to track login methods
        customResolveMethod: () => null,
      }),
      twoFactor({
        issuer: "TechHub.barq",
        skipVerificationOnEnable: false,
      }),
    ],

    // Person entity linkage hook
    // Automatically creates/links Person entity for authenticated users
    // SSO (Microsoft OAuth) requires Person to exist, be active, and not excluded
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const path = ctx.path || "";
        const isBootstrapSignUp = path.includes("/sign-up/email");
        const isSocialSignIn = path.includes("/sign-in/social");

        if (!isBootstrapSignUp && !isSocialSignIn) {
          return;
        }

        if (
          isBootstrapSignUp &&
          isValidSetupBootstrapHeader(ctx.headers?.get(BOOTSTRAP_BYPASS_HEADER))
        ) {
          return;
        }

        if (
          isBootstrapSignUp &&
          process.env.NEXT_PUBLIC_ENABLE_EMAIL_REGISTRATION !== "true"
        ) {
          throw new APIError("FORBIDDEN", {
            message: "Email registration is disabled.",
          });
        }

        const hasAssignedAdmin =
          await getPrismaWithEncryption().userRole.findFirst({
            where: { role: { name: SYSTEM_ADMIN_ROLE_NAME } },
            select: { id: true },
          });

        if (hasAssignedAdmin) {
          return;
        }

        throw new APIError("FORBIDDEN", {
          message: isSocialSignIn
            ? "Complete initial setup at /setup before using Microsoft sign-in."
            : "Complete initial setup at /setup before creating the first account.",
        });
      }),
      after: createAuthMiddleware(async (ctx) => {
        const path = ctx.path || "";
        const isOAuthCallback = isMicrosoftCallback(path, ctx.params);
        const isEmailAuth =
          path.includes("/sign-in/email") || path.includes("/sign-up/email");

        authDebugLog("debug", "Better Auth hook fired", {
          path,
          isOAuthCallback,
          isEmailAuth,
          hasNewSession: !!ctx.context.newSession,
          hasUser: !!ctx.context.newSession?.user,
        });

        // Only process authentication events
        if (
          !path.includes("/sign-in") &&
          !path.includes("/sign-up") &&
          !path.includes("/callback")
        ) {
          authDebugLog("debug", "Skipping hook - path not an auth event", {
            path,
          });
          return;
        }

        // Get user from context
        const user = ctx.context.newSession?.user;
        if (!user?.id) {
          authDebugLog(
            "warn",
            "Skipping hook - no user in newSession context",
            {
              path,
            },
          );
          return;
        }

        // For OAuth (Microsoft SSO), validate Person exists and is eligible
        if (isOAuthCallback) {
          authDebugLog("info", "Validating Person for SSO login", {
            userId: user.id,
            userEmail: user.email,
          });

          const validation = await validatePersonForSSO(user.email ?? "");

          if (!validation.valid) {
            // Person not found, inactive, or excluded - block access
            getLogger().warn("SSO login blocked - Person validation failed", {
              userEmail: user.email,
              reason: validation.reason,
              message: validation.message,
            });
            authDebugLog(
              "warn",
              "SSO login blocked - Person validation failed",
              {
                userId: user.id,
                userEmail: user.email,
                reason: validation.reason,
              },
            );

            const sessionToken = ctx.context.newSession?.session?.token;
            if (!sessionToken) {
              throw new APIError("INTERNAL_SERVER_ERROR", {
                message: "Unable to revoke the unauthorized session.",
              });
            }
            await getPrismaWithEncryption().session.deleteMany({
              where: { sessionToken, userId: user.id },
            });

            // Redirect to error page with encoded message
            const errorUrl = new URL(
              "/auth/blocked",
              process.env.BETTER_AUTH_URL || "http://localhost:3000",
            );
            errorUrl.searchParams.set("reason", validation.reason);
            errorUrl.searchParams.set("message", validation.message);

            return ctx.redirect(errorUrl.toString());
          }

          // Person is valid - proceed to link
          authDebugLog("info", "SSO Person validation passed", {
            userId: user.id,
            personId: validation.personId,
            personName: `${validation.person.firstName} ${validation.person.lastName}`,
          });
        }

        const microsoftDisplayName = isOAuthCallback
          ? await fetchMicrosoftDisplayName(user.id)
          : null;
        const userForLinkage = microsoftDisplayName
          ? { ...user, name: microsoftDisplayName }
          : user;

        authDebugLog("info", "Processing person linkage for user", {
          userId: user.id,
          userEmail: user.email,
          enrichedFromMicrosoftGraph: Boolean(microsoftDisplayName),
        });

        // For OAuth: only link existing Person (no creation)
        // For Email/Password: allow creation (for initial admin setup)
        const linkResult = await ensurePersonLinkedToUser(userForLinkage, {
          allowCreation: !isOAuthCallback,
        });

        if (linkResult.status === "blocked") {
          getLogger().error(
            "Failed to auto-link user to person",
            new Error(linkResult.message ?? "Unknown error"),
            {
              userId: user.id,
              userEmail: user.email,
              reason: linkResult.reason,
            },
          );
          if (isOAuthCallback) {
            const sessionToken = ctx.context.newSession?.session?.token;
            if (!sessionToken) {
              throw new APIError("INTERNAL_SERVER_ERROR", {
                message: "Unable to revoke the unauthorized session.",
              });
            }
            await getPrismaWithEncryption().session.deleteMany({
              where: { sessionToken, userId: user.id },
            });
            throw new APIError("FORBIDDEN", {
              message: "Unable to link this Microsoft account to an employee.",
            });
          }
          return;
        }

        if (linkResult.status === "created") {
          getLogger().info("Person created and linked for user", {
            userId: user.id,
            userEmail: user.email,
            personId: linkResult.personId,
          });
          authDebugLog("info", "Person created and linked for user", {
            userId: user.id,
            personId: linkResult.personId,
          });
        } else if (linkResult.status === "linked-existing") {
          getLogger().info("Person linked for user", {
            userId: user.id,
            userEmail: user.email,
            personId: linkResult.personId,
          });
          authDebugLog("info", "Person linked for user", {
            userId: user.id,
            personId: linkResult.personId,
          });
        } else if (linkResult.status === "already-linked") {
          authDebugLog("info", "Person already linked for user", {
            userId: user.id,
            personId: linkResult.personId,
          });
        }

        // Every Microsoft sign-in: the email is verified (Microsoft just
        // authenticated it) and the user has at least the Viewer role. An
        // account created before the first sign-in (by an admin, the
        // access-service picker or the forms script) needs both.
        if (isOAuthCallback) {
          try {
            const defaults = await ensureSsoUserDefaults(
              getPrismaWithEncryption(),
              user.id,
              () => getIdGenerator().generateId(),
            );
            if (defaults.verifiedEmail || defaults.grantedViewer) {
              if (defaults.grantedViewer) {
                try {
                  const permissionCache =
                    getContainer().get<IPermissionCacheService>(
                      DI_TOKENS.IPermissionCacheService,
                    );
                  await permissionCache.invalidate("user", user.id);
                } catch (cacheError) {
                  getLogger().warn(
                    "Failed to invalidate permission cache after granting Viewer role",
                    {
                      userId: user.id,
                      error:
                        cacheError instanceof Error
                          ? cacheError.message
                          : String(cacheError),
                    },
                  );
                }
              }
              getLogger().info("SSO user defaults applied", {
                userId: user.id,
                ...defaults,
              });
            }
          } catch (error) {
            getLogger().error(
              "Failed to apply SSO user defaults",
              error instanceof Error ? error : new Error(String(error)),
              { userId: user.id },
            );
          }
        }

        // Mark only the newly established Microsoft OAuth session. The account
        // being linked to Microsoft or the user's lastLoginMethod is NOT proof
        // that this particular session authenticated through Microsoft.
        if (isOAuthCallback) {
          const sessionToken = ctx.context.newSession?.session?.token;
          if (!sessionToken) {
            getLogger().warn(
              "Microsoft OAuth callback did not expose a new session token",
              {
                userId: user.id,
              },
            );
            return;
          }

          try {
            const marked = await getPrismaWithEncryption().session.updateMany({
              where: { sessionToken, userId: user.id },
              data: { authProvider: "microsoft" },
            });
            if (marked.count !== 1) {
              getLogger().warn(
                "Microsoft OAuth session marker could not be stored",
                {
                  userId: user.id,
                },
              );
            }
          } catch (error) {
            getLogger().error(
              "Failed to mark Microsoft OAuth session for request portal",
              error instanceof Error ? error : new Error(String(error)),
              { userId: user.id },
            );
            // Fail closed: portal access requires this DB marker.
          }
        }
      }),
    },
  });

type AuthInstance = ReturnType<typeof createAuth>;
let _auth: AuthInstance | null = null;
export function getAuth(): AuthInstance {
  if (!_auth) {
    _auth = createAuth();
  }

  return _auth;
}

export type Session = AuthInstance["$Infer"]["Session"];
export type User = AuthInstance["$Infer"]["Session"]["user"];
