"use client";

/**
 * Login Page Client
 * SSO-first login with automatic silent Microsoft sign-in (prompt=none)
 * and collapsible email/password credentials for local/admin accounts.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ChevronDown,
  FileCheck,
  Info,
  KeyRound,
  Lock,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { safeReturnPath } from "@/lib/auth/safe-return-path";
import {
  SILENT_SSO_ATTEMPTED_KEY,
  appendPromptNone,
  buildSilentSsoErrorCallbackUrl,
  isSilentSsoUnexpectedError,
  shouldAttemptSilentSso,
} from "@/lib/auth/login-sso";
import { BRANDING } from "@/config/branding";
import { LoginForm } from "@/components/auth/LoginForm";
import { MicrosoftSignInButton } from "@/components/auth/microsoft-sign-in-button";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const LOGIN_FEATURES = [
  {
    icon: ShieldCheck,
    title: BRANDING.compliance.ready,
    description: `${BRANDING.compliance.features[0]} and ${BRANDING.compliance.features[1].toLowerCase()}`,
  },
  {
    icon: Lock,
    title: "Enterprise Security",
    description: "OAuth 2.0 and AES-256-GCM encryption",
  },
  {
    icon: FileCheck,
    title: "Complete Visibility",
    description: "Track 26+ entity types with 115+ use cases",
  },
];

type AuthPhase = "checking-session" | "silent-sso" | "ready";

export interface LoginPageClientProps {
  ssoConfigured: boolean;
  silentSsoEligible: boolean;
}

function readSilentAttempted(): boolean {
  try {
    return window.sessionStorage.getItem(SILENT_SSO_ATTEMPTED_KEY) === "1";
  } catch {
    return false;
  }
}

function markSilentAttempted(): void {
  try {
    window.sessionStorage.setItem(SILENT_SSO_ATTEMPTED_KEY, "1");
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

export function LoginPageClient({
  ssoConfigured,
  silentSsoEligible,
}: LoginPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawFrom = searchParams.get("from");
  const callbackURL = safeReturnPath(rawFrom);
  const preferPassword =
    !ssoConfigured || searchParams.get("method") === "password";
  const isLoggedOut = searchParams.get("logged_out") === "1";
  const silentFailed = searchParams.get("sso_silent") === "failed";
  const oauthError = searchParams.get("error");
  const showUnexpectedSsoError =
    silentFailed && isSilentSsoUnexpectedError(oauthError);

  const [authPhase, setAuthPhase] = useState<AuthPhase>("checking-session");
  const [showPasswordForm, setShowPasswordForm] = useState(preferPassword);
  const [silentSsoRuntimeError, setSilentSsoRuntimeError] = useState(false);

  // Restore cleanly to the login card if Safari/Firefox restores from bfcache
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setAuthPhase("ready");
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function runAuthBootstrap() {
      try {
        const session = await authClient.getSession();
        if (cancelled) return;

        if (session?.data?.user) {
          router.replace(callbackURL);
          return;
        }
      } catch {
        if (cancelled) return;
      }

      const currentParams = new URLSearchParams(window.location.search);
      const canSilentSso = shouldAttemptSilentSso({
        ssoConfigured,
        silentSsoEligible,
        searchParams: currentParams,
        alreadyAttempted: readSilentAttempted(),
      });

      if (!canSilentSso) {
        if (!cancelled) {
          setAuthPhase("ready");
        }
        return;
      }

      // Mark before redirecting so a failed, cancelled, or erroring round-trip never loops
      markSilentAttempted();
      if (!cancelled) {
        setAuthPhase("silent-sso");
      }

      try {
        const result = await authClient.signIn.social({
          provider: "microsoft",
          callbackURL,
          errorCallbackURL: buildSilentSsoErrorCallbackUrl(rawFrom),
          disableRedirect: true,
        });

        if (cancelled) return;

        const authorizeUrl = result.data?.url;
        if (result.error || !authorizeUrl) {
          setSilentSsoRuntimeError(true);
          setAuthPhase("ready");
          return;
        }

        window.location.replace(appendPromptNone(authorizeUrl));
      } catch {
        if (!cancelled) {
          setSilentSsoRuntimeError(true);
          setAuthPhase("ready");
        }
      }
    }

    void runAuthBootstrap();

    return () => {
      cancelled = true;
    };
  }, [callbackURL, rawFrom, router, silentSsoEligible, ssoConfigured]);

  if (authPhase !== "ready") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <Shield className="text-brand-text mx-auto h-12 w-12 animate-pulse" />
          <p className="text-muted-foreground text-sm">
            {authPhase === "silent-sso"
              ? "Signing you in with Microsoft…"
              : "Checking authentication..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthSplitLayout
      accentTitle="Audit-Ready"
      title="IT Asset Management"
      subtitle={BRANDING.taglines.auth}
      features={LOGIN_FEATURES}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="space-y-1.5 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {BRANDING.auth.login.heading}
          </h2>
          <p className="text-muted-foreground text-sm">
            {ssoConfigured
              ? BRANDING.auth.login.subheading
              : "Sign in with your email and password"}
          </p>
        </div>

        {isLoggedOut ? (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>You have been signed out.</AlertDescription>
          </Alert>
        ) : null}

        {showUnexpectedSsoError || silentSsoRuntimeError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Automatic Microsoft sign-in could not complete. Please sign in
              below.
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Primary CTA: Microsoft SSO */}
        {ssoConfigured ? (
          <MicrosoftSignInButton
            callbackURL={callbackURL}
            emphasis="primary"
            configured={ssoConfigured}
          />
        ) : null}

        {/* Tucked-away Email & Password Section */}
        {ssoConfigured ? (
          <div className="space-y-4">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <Separator />
              </div>
              <div className="relative flex justify-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPasswordForm((prev) => !prev)}
                  aria-expanded={showPasswordForm}
                  aria-controls="password-login-section"
                  className="bg-card text-muted-foreground hover:text-foreground h-auto px-3 py-1 text-xs font-medium"
                >
                  <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                  Sign in with email &amp; password
                  <ChevronDown
                    className={`ml-1.5 h-3.5 w-3.5 transition-transform duration-200 ${
                      showPasswordForm ? "rotate-180" : ""
                    }`}
                  />
                </Button>
              </div>
            </div>

            {showPasswordForm ? (
              <div id="password-login-section" className="pt-1">
                <LoginForm autoFocus isPrimary={false} />
              </div>
            ) : null}
          </div>
        ) : (
          <LoginForm autoFocus isPrimary />
        )}

        {/* Footer */}
        <div className="space-y-3 pt-2">
          <div className="bg-muted/60 border-border/60 rounded-lg border p-3.5">
            <div className="flex items-center gap-2 text-sm">
              <Shield className="text-brand-text h-4 w-4 shrink-0" />
              <p className="text-muted-foreground text-xs">
                {BRANDING.compliance.internal}
              </p>
            </div>
          </div>

          <p className="text-muted-foreground text-center text-xs">
            {BRANDING.contact.support.helpText}
          </p>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
