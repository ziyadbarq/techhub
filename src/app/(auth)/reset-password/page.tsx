"use client";

/**
 * Reset Password Page
 * Set a new password using the token from the email link
 */

import { Shield, Lock, KeyRound } from "lucide-react";
import {
  ResetPasswordForm,
  InvalidTokenMessage,
} from "@/components/auth/ResetPasswordForm";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BRANDING } from "@/config/branding";

const RESET_PASSWORD_FEATURES = [
  {
    icon: Lock,
    title: "Secure Password",
    description: "Minimum 8 characters required",
  },
  {
    icon: KeyRound,
    title: "Session Security",
    description: "All active sessions will be signed out",
  },
];

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const error = searchParams.get("error");

  if (error || !token) {
    return <InvalidTokenMessage />;
  }

  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage() {
  return (
    <AuthSplitLayout
      accentTitle="Create"
      title="New Password"
      subtitle="Choose a strong password to protect your account. Make sure it's at least 8 characters long."
      features={RESET_PASSWORD_FEATURES}
    >
      <div className="space-y-6">
        <div className="space-y-1.5 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Create New Password
          </h2>
          <p className="text-muted-foreground text-sm">
            Choose a strong password for your account
          </p>
        </div>

        <Suspense
          fallback={
            <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
              <Shield className="mr-2 h-4 w-4 animate-pulse" />
              Loading...
            </div>
          }
        >
          <ResetPasswordContent />
        </Suspense>

        <div className="space-y-3 pt-2">
          <div className="bg-muted/60 border-border/60 rounded-lg border p-3.5">
            <div className="flex items-center gap-2 text-sm">
              <Shield className="text-brand-text h-4 w-4 shrink-0" />
              <p className="text-muted-foreground text-xs">
                Your password is securely encrypted before storage.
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
