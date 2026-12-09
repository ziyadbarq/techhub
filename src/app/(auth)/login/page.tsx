/**
 * Login Page (Server Component)
 * Evaluates Microsoft SSO configuration on the server and passes eligibility
 * to the SSO-first client experience.
 */

import { Suspense } from "react";
import { Shield } from "lucide-react";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IConfigService } from "@/core/services/config.service.interface";
import { LoginPageClient } from "./LoginPageClient";

export const dynamic = "force-dynamic";

const GENERIC_MICROSOFT_TENANTS = new Set([
  "common",
  "consumers",
  "organizations",
]);

async function getMicrosoftSsoConfig(): Promise<{
  ssoConfigured: boolean;
  silentSsoEligible: boolean;
}> {
  let msAuthFlag = process.env.NEXT_PUBLIC_ENABLE_MS_AUTH;
  try {
    const configService = getContainer().get<IConfigService>(
      DI_TOKENS.IConfigService,
    );
    msAuthFlag = await configService.get("NEXT_PUBLIC_ENABLE_MS_AUTH");
  } catch {
    // Fall back to process.env if config service is unavailable
  }

  const isMsAuthEnabled = msAuthFlag !== "false";
  const hasCredentials = Boolean(
    process.env.MICROSOFT_CLIENT_ID?.trim() &&
    process.env.MICROSOFT_CLIENT_SECRET?.trim(),
  );
  const ssoConfigured = isMsAuthEnabled && hasCredentials;

  const tenantId = process.env.MICROSOFT_TENANT_ID?.trim();
  const hasDedicatedTenant =
    Boolean(tenantId) &&
    !GENERIC_MICROSOFT_TENANTS.has(tenantId!.toLowerCase());

  return {
    ssoConfigured,
    silentSsoEligible: ssoConfigured && hasDedicatedTenant,
  };
}

export default async function LoginPage() {
  const { ssoConfigured, silentSsoEligible } = await getMicrosoftSsoConfig();

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="space-y-4 text-center">
            <Shield className="text-brand-text mx-auto h-12 w-12 animate-pulse" />
            <p className="text-muted-foreground text-sm">
              Checking authentication...
            </p>
          </div>
        </div>
      }
    >
      <LoginPageClient
        ssoConfigured={ssoConfigured}
        silentSsoEligible={silentSsoEligible}
      />
    </Suspense>
  );
}
