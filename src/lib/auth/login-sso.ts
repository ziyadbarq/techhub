import { safeReturnPath } from "./safe-return-path";

export const SILENT_SSO_ATTEMPTED_KEY = "techhub:silent_sso_attempted";

/**
 * Expected OIDC errors when Microsoft Entra ID cannot satisfy `prompt=none`
 * silently (no active browser session, MFA required, consent needed, etc.).
 * These should fall back quietly to the login card without showing an error alert.
 */
const EXPECTED_SILENT_SSO_ERRORS = new Set([
  "login_required",
  "interaction_required",
  "consent_required",
  "account_selection_required",
]);

export interface SilentSsoCheckInput {
  ssoConfigured: boolean;
  silentSsoEligible: boolean;
  searchParams: URLSearchParams;
  alreadyAttempted: boolean;
}

export function shouldAttemptSilentSso({
  ssoConfigured,
  silentSsoEligible,
  searchParams,
  alreadyAttempted,
}: SilentSsoCheckInput): boolean {
  if (!ssoConfigured || !silentSsoEligible || alreadyAttempted) {
    return false;
  }

  if (
    searchParams.get("method") === "password" ||
    searchParams.get("logged_out") === "1" ||
    searchParams.get("no_auto_sso") === "1" ||
    searchParams.get("sso_silent") === "failed" ||
    Boolean(searchParams.get("error"))
  ) {
    return false;
  }

  return true;
}

export function buildSilentSsoErrorCallbackUrl(
  fromParam: string | null,
): string {
  const params = new URLSearchParams({ sso_silent: "failed" });
  if (fromParam) {
    params.set("from", safeReturnPath(fromParam));
  }
  return `/login?${params.toString()}`;
}

export function appendPromptNone(authorizeUrl: string): string {
  const url = new URL(authorizeUrl);
  url.searchParams.set("prompt", "none");
  return url.toString();
}

export function isSilentSsoUnexpectedError(errorCode: string | null): boolean {
  if (!errorCode) return false;
  return !EXPECTED_SILENT_SSO_ERRORS.has(errorCode.toLowerCase());
}
