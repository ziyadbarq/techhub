import { describe, expect, it } from "vitest";
import {
  appendPromptNone,
  buildSilentSsoErrorCallbackUrl,
  isSilentSsoUnexpectedError,
  shouldAttemptSilentSso,
} from "../login-sso";

describe("login-sso helpers", () => {
  describe("shouldAttemptSilentSso", () => {
    const baseInput = {
      ssoConfigured: true,
      silentSsoEligible: true,
      searchParams: new URLSearchParams(),
      alreadyAttempted: false,
    };

    it("returns true when SSO is configured, eligible, and no bypass flags are present", () => {
      expect(shouldAttemptSilentSso(baseInput)).toBe(true);
    });

    it("returns false when SSO is not configured", () => {
      expect(
        shouldAttemptSilentSso({ ...baseInput, ssoConfigured: false }),
      ).toBe(false);
    });

    it("returns false when silent SSO is not eligible (e.g. missing tenant ID)", () => {
      expect(
        shouldAttemptSilentSso({ ...baseInput, silentSsoEligible: false }),
      ).toBe(false);
    });

    it("returns false when already attempted in this tab", () => {
      expect(
        shouldAttemptSilentSso({ ...baseInput, alreadyAttempted: true }),
      ).toBe(false);
    });

    it("returns false when method=password is set", () => {
      expect(
        shouldAttemptSilentSso({
          ...baseInput,
          searchParams: new URLSearchParams("method=password"),
        }),
      ).toBe(false);
    });

    it("returns false when logged_out=1 is set", () => {
      expect(
        shouldAttemptSilentSso({
          ...baseInput,
          searchParams: new URLSearchParams("logged_out=1"),
        }),
      ).toBe(false);
    });

    it("returns false when no_auto_sso=1 is set", () => {
      expect(
        shouldAttemptSilentSso({
          ...baseInput,
          searchParams: new URLSearchParams("no_auto_sso=1"),
        }),
      ).toBe(false);
    });

    it("returns false when sso_silent=failed is set", () => {
      expect(
        shouldAttemptSilentSso({
          ...baseInput,
          searchParams: new URLSearchParams("sso_silent=failed"),
        }),
      ).toBe(false);
    });

    it("returns false when an OAuth error parameter is present", () => {
      expect(
        shouldAttemptSilentSso({
          ...baseInput,
          searchParams: new URLSearchParams("error=access_denied"),
        }),
      ).toBe(false);
    });
  });

  describe("buildSilentSsoErrorCallbackUrl", () => {
    it("returns /login?sso_silent=failed when no return path is provided", () => {
      expect(buildSilentSsoErrorCallbackUrl(null)).toBe(
        "/login?sso_silent=failed",
      );
    });

    it("preserves safe return path in error callback URL", () => {
      expect(buildSilentSsoErrorCallbackUrl("/assets")).toBe(
        "/login?sso_silent=failed&from=%2Fassets",
      );
    });

    it("sanitizes unsafe open-redirect return paths", () => {
      expect(buildSilentSsoErrorCallbackUrl("https://evil.example")).toBe(
        "/login?sso_silent=failed&from=%2Fdashboard",
      );
    });
  });

  describe("appendPromptNone", () => {
    it("adds prompt=none while preserving existing OAuth parameters", () => {
      const result = appendPromptNone(
        "https://login.microsoftonline.com/tenant-123/oauth2/v2.0/authorize?client_id=abc&state=xyz",
      );
      const parsed = new URL(result);
      expect(parsed.searchParams.get("prompt")).toBe("none");
      expect(parsed.searchParams.get("client_id")).toBe("abc");
      expect(parsed.searchParams.get("state")).toBe("xyz");
    });
  });

  describe("isSilentSsoUnexpectedError", () => {
    it("treats expected OIDC silent-auth errors as non-errors", () => {
      expect(isSilentSsoUnexpectedError("login_required")).toBe(false);
      expect(isSilentSsoUnexpectedError("interaction_required")).toBe(false);
      expect(isSilentSsoUnexpectedError("consent_required")).toBe(false);
      expect(isSilentSsoUnexpectedError("account_selection_required")).toBe(
        false,
      );
    });

    it("treats unexpected OAuth errors as errors", () => {
      expect(isSilentSsoUnexpectedError("server_error")).toBe(true);
      expect(isSilentSsoUnexpectedError("invalid_client")).toBe(true);
    });

    it("returns false when errorCode is null", () => {
      expect(isSilentSsoUnexpectedError(null)).toBe(false);
    });
  });
});
