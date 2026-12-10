/* eslint-disable @typescript-eslint/no-restricted-imports */
// Adapter re-export for Better Auth to keep presentation layer free of infrastructure imports.
export {
  getAuth,
  getSetupBootstrapHeaders,
} from "@/infrastructure/services/auth/better-auth";
export { repairActiveSsoUsers } from "@/infrastructure/services/auth/sso-user-defaults";
export type { Session, User } from "@/infrastructure/services/auth/better-auth";
