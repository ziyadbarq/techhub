"use client";

/**
 * Registration Page (Client Component)
 * User registration with email and password
 * Split-screen design matching login page
 *
 * Server wrapper (page.tsx) handles setup-needed redirect before this renders.
 */

import { Button } from "@/components/ui/button";
import { Shield, Users, Lock, ShieldCheck } from "lucide-react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Separator } from "@/components/ui/separator";
import { useEffect, useState } from "react";
import { useClientSetting } from "@/hooks/use-client-settings";
import { BRANDING } from "@/config/branding";
import { authClient } from "@/lib/auth/client";
import { checkSetupStatusAction } from "@/interface-adapters/controllers/setup.controller";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

const REGISTER_FEATURES = [
  {
    icon: Users,
    title: "Role-Based Access",
    description: "Granular permissions with temporal role assignments",
  },
  {
    icon: ShieldCheck,
    title: "Audit Trail",
    description: "100% coverage with immutable change logs",
  },
  {
    icon: Lock,
    title: "Encrypted & Secure",
    description: "AES-256-GCM encryption for all sensitive data",
  },
];

export default function RegisterPageClient() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isMicrosoftLoading, setIsMicrosoftLoading] = useState(false);
  const router = useRouter();

  // Authentication method controls (DB override → build-time env fallback)
  const emailRegSetting = useClientSetting(
    "NEXT_PUBLIC_ENABLE_EMAIL_REGISTRATION",
  );
  const msAuthSetting = useClientSetting("NEXT_PUBLIC_ENABLE_MS_AUTH");
  const isEmailRegistrationEnabled = emailRegSetting !== "false";
  const isMSAuthEnabled = msAuthSetting !== "false";

  useEffect(() => {
    // Redirect to dashboard if already logged in
    authClient
      .getSession()
      .then((session) => {
        if (session?.data?.user) {
          router.replace("/dashboard");
        } else {
          // User not logged in, show the register page
          setIsCheckingAuth(false);
        }
      })
      .catch(() => {
        // Error checking session, show register page
        setIsCheckingAuth(false);
      });
  }, [router]);

  // Show loading spinner while checking auth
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

  const handleMicrosoftLogin = async () => {
    try {
      setIsMicrosoftLoading(true);

      const setupStatus = await checkSetupStatusAction();
      if (!setupStatus.success) {
        toast.error(
          setupStatus.error ||
            "Could not verify setup status. Please try again.",
        );
        return;
      }

      if (setupStatus.data.needsSetup) {
        router.replace("/setup");
        return;
      }

      await authClient.signIn.social({
        provider: "microsoft",
        callbackURL: "/dashboard",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to start Microsoft sign-in. Please try again.",
      );
    } finally {
      setIsMicrosoftLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      title={BRANDING.auth.register.heading}
      subtitle={BRANDING.auth.register.subheading}
      features={REGISTER_FEATURES}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="space-y-1.5 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {BRANDING.auth.register.cta}
          </h2>
          <p className="text-muted-foreground text-sm">
            {BRANDING.auth.register.ctaSubheading}
          </p>
        </div>

        {/* Email/Password Registration Form */}
        {isEmailRegistrationEnabled ? (
          <RegisterForm />
        ) : (
          <div className="bg-muted/50 rounded-lg border p-6 text-center">
            <Shield className="text-brand-text mx-auto mb-3 h-10 w-10" />
            <p className="text-muted-foreground text-sm">
              Email registration is currently disabled
            </p>
          </div>
        )}

        {/* Separator - Only show when both email and OAuth are enabled */}
        {isEmailRegistrationEnabled && isMSAuthEnabled && (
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
        )}

        {/* Microsoft OAuth Button */}
        <Button
          onClick={handleMicrosoftLogin}
          className="w-full"
          size="lg"
          variant="outline"
          disabled={!isMSAuthEnabled || isMicrosoftLoading}
        >
          <svg className="mr-2 h-5 w-5" viewBox="0 0 21 21" fill="currentColor">
            <rect x="1" y="1" width="9" height="9" fill="#F25022" />
            <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
            <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
            <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
          </svg>
          {isMicrosoftLoading ? "Checking setup..." : "Continue with Microsoft"}
        </Button>

        {/* Disabled Microsoft Button Tooltip */}
        {!isMSAuthEnabled && (
          <p className="text-muted-foreground text-center text-xs">
            Microsoft authentication is currently disabled
          </p>
        )}

        {/* Footer */}
        <div className="space-y-3 pt-2">
          <div className="bg-muted/60 border-border/60 rounded-lg border p-3.5">
            <div className="flex items-center gap-2 text-sm">
              <Shield className="text-brand-text h-4 w-4 shrink-0" />
              <p className="text-muted-foreground text-xs">
                {BRANDING.compliance.internalApproval}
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
