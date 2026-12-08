import { getContainer } from "@/di/container";
import type { PrismaClient } from "@/generated/prisma/client";
import { decryptTokens, encryptTokens } from "@/lib/auth/encryption";
import { PrismaAuthService } from "@/infrastructure/services/auth/prisma-auth.service";

/**
 * Get extended Prisma client with encryption middleware
 * Lazy initialization to avoid circular dependencies and build-time container resolution
 */
let _prismaWithEncryption: PrismaClient | null = null;
export function getPrismaWithEncryption(
  authDebugLog: (
    level: "debug" | "info" | "warn" | "error",
    message: string,
    meta?: Record<string, unknown>,
  ) => void = () => {},
): PrismaClient {
  if (!_prismaWithEncryption) {
    _prismaWithEncryption = getContainer()
      .get<PrismaAuthService>(PrismaAuthService)
      .prisma.$extends({
        query: {
          // User model: Transform emailVerified boolean to DateTime
          user: {
            async create({ args, query }) {
              authDebugLog("info", "User.create invoked", {
                hasEmailVerified: args.data.emailVerified !== undefined,
                emailVerifiedType: typeof args.data.emailVerified,
              });

              // Transform emailVerified from boolean to DateTime or null
              if (typeof args.data.emailVerified === "boolean") {
                args.data.emailVerified = args.data.emailVerified
                  ? new Date()
                  : null;
              }

              try {
                const result = await query(args);
                authDebugLog("info", "User.create succeeded", {
                  id: result.id,
                });
                return result;
              } catch (error) {
                authDebugLog("error", "User.create failed", {
                  error: error instanceof Error ? error.message : String(error),
                });
                throw error;
              }
            },

            async update({ args, query }) {
              // Transform emailVerified from boolean to DateTime or null
              if (args.data.emailVerified !== undefined) {
                if (typeof args.data.emailVerified === "boolean") {
                  args.data.emailVerified = args.data.emailVerified
                    ? new Date()
                    : null;
                }
              }
              return query(args);
            },

            async upsert({ args, query }) {
              // Transform emailVerified in both create and update
              if (typeof args.create.emailVerified === "boolean") {
                args.create.emailVerified = args.create.emailVerified
                  ? new Date()
                  : null;
              }
              if (
                args.update.emailVerified !== undefined &&
                typeof args.update.emailVerified === "boolean"
              ) {
                args.update.emailVerified = args.update.emailVerified
                  ? new Date()
                  : null;
              }
              return query(args);
            },
          },

          // Account model: Encrypt/decrypt tokens
          account: {
            // Encrypt tokens before creating
            async create({ args, query }) {
              const data = args.data as Record<string, unknown>; // Type assertion for password field compatibility
              authDebugLog("info", "Account.create invoked", {
                provider: data.provider,
                hasPassword: Boolean(data.password),
                type: data.type,
              });

              if (
                args.data.accessToken ||
                args.data.refreshToken ||
                args.data.idToken
              ) {
                authDebugLog("info", "Account.create encrypting OAuth tokens");
                const encrypted = encryptTokens({
                  accessToken: args.data.accessToken,
                  refreshToken: args.data.refreshToken,
                  idToken: args.data.idToken,
                });

                args.data = {
                  ...args.data,
                  ...encrypted,
                };
              }

              authDebugLog("info", "Account.create final payload keys", {
                keys: Object.keys(args.data),
              });

              try {
                const result = await query(args);
                authDebugLog("info", "Account.create succeeded", {
                  id: result.id,
                  provider: result.provider,
                });
                return result;
              } catch (error) {
                authDebugLog("error", "Account.create failed", {
                  error: error instanceof Error ? error.message : String(error),
                  errorName:
                    error instanceof Error
                      ? error.constructor.name
                      : typeof error,
                });
                throw error;
              }
            },

            // Encrypt tokens before updating
            async update({ args, query }) {
              if (
                args.data.accessToken ||
                args.data.refreshToken ||
                args.data.idToken
              ) {
                const encrypted = encryptTokens({
                  accessToken: args.data.accessToken as
                    string | null | undefined,
                  refreshToken: args.data.refreshToken as
                    string | null | undefined,
                  idToken: args.data.idToken as string | null | undefined,
                });

                args.data = {
                  ...args.data,
                  ...encrypted,
                };
              }

              const result = await query(args);

              // Decrypt tokens in result
              if (
                result &&
                (result.accessToken || result.refreshToken || result.idToken)
              ) {
                const decrypted = decryptTokens({
                  accessToken: result.accessToken,
                  refreshToken: result.refreshToken,
                  idToken: result.idToken,
                });

                return {
                  ...result,
                  ...decrypted,
                };
              }

              return result;
            },

            // Decrypt tokens after finding unique
            async findUnique({ args, query }) {
              const result = await query(args);

              if (
                result &&
                (result.accessToken || result.refreshToken || result.idToken)
              ) {
                const decrypted = decryptTokens({
                  accessToken: result.accessToken,
                  refreshToken: result.refreshToken,
                  idToken: result.idToken,
                });

                return {
                  ...result,
                  ...decrypted,
                };
              }

              return result;
            },

            // Decrypt tokens after finding first
            async findFirst({ args, query }) {
              const result = await query(args);

              if (
                result &&
                (result.accessToken || result.refreshToken || result.idToken)
              ) {
                const decrypted = decryptTokens({
                  accessToken: result.accessToken,
                  refreshToken: result.refreshToken,
                  idToken: result.idToken,
                });

                return {
                  ...result,
                  ...decrypted,
                };
              }

              return result;
            },

            // Decrypt tokens after finding many
            async findMany({ args, query }) {
              const results = await query(args);

              return results.map((account) => {
                if (
                  account.accessToken ||
                  account.refreshToken ||
                  account.idToken
                ) {
                  const decrypted = decryptTokens({
                    accessToken: account.accessToken,
                    refreshToken: account.refreshToken,
                    idToken: account.idToken,
                  });

                  return {
                    ...account,
                    ...decrypted,
                  };
                }

                return account;
              });
            },
          },

          // Session model: Add logging for session creation
          session: {
            async create({ args, query }) {
              authDebugLog("info", "Session.create invoked", {
                hasSessionToken: !!args.data.sessionToken,
              });

              try {
                const result = await query(args);
                authDebugLog("info", "Session.create succeeded", {
                  id: result.id,
                  expires: result.expires,
                });
                return result;
              } catch (error) {
                authDebugLog("error", "Session.create failed", {
                  error: error instanceof Error ? error.message : String(error),
                });
                throw error;
              }
            },
          },
        },
      }) as unknown as PrismaClient;
  }
  return _prismaWithEncryption;
}
