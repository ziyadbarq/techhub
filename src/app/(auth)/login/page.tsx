"use client";

/**
 * Login Page
 * Email/password and OAuth login with Microsoft via Better Auth
 * Split-screen design with branding and compliance messaging
 */

import { authClient } from "@/lib/auth/client";
import { Shield, Lock, ShieldCheck, FileCheck } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { Separator } from "@/components/ui/separator";
import { Suspense, useEffect, useState } from "react";
import { BRANDING } from "@/config/branding";
import { useRouter } from "next/navigation";
import { safeReturnPath } from "@/lib/auth/safe-return-path";
import { MicrosoftSignInButton } from "@/components/auth/microsoft-sign-in-button";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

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

export default function LoginPage() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Redirect to dashboard if already logged in
    authClient
      .getSession()
      .then((session) => {
        if (session?.data?.user) {
          router.replace(
            safeReturnPath(
              new URLSearchParams(window.location.search).get("from"),
            ),
          );
        } else {
          setIsCheckingAuth(false);
        }
      })
      .catch(() => {
        setIsCheckingAuth(false);
      });
  }, [router]);

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <Shield className="text-brand-text mx-auto h-12 w-12 animate-pulse" />
          <p className="text-muted-foreground text-sm">
            Checking authentication...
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
            {BRANDING.auth.login.subheading}
          </p>
        </div>

        {/* Login Form */}
        <Suspense
          fallback={
            <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
              <Shield className="mr-2 h-4 w-4 animate-pulse" />
              Loading secure login...
            </div>
          }
        >
          <LoginForm />
        </Suspense>

        {/* Divider */}
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <Separator />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card text-muted-foreground px-2">
              Or continue with
            </span>
          </div>
        </div>

        {/* Shared Microsoft SSO button - same flow as request portal. */}
        <MicrosoftSignInButton
          callbackURL={
            typeof window === "undefined"
              ? "/dashboard"
              : safeReturnPath(
                  new URLSearchParams(window.location.search).get("from"),
                )
          }
        />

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
