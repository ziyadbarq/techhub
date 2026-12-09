"use client";

/**
 * Forgot Password Page
 * Request a password reset link via email
 */

import { Shield, Lock, KeyRound } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { BRANDING } from "@/config/branding";

const FORGOT_PASSWORD_FEATURES = [
  {
    icon: Lock,
    title: "Secure Token",
    description: "One-time use link with 1-hour expiration",
  },
  {
    icon: KeyRound,
    title: "Password Protection",
    description: "All sessions are invalidated after reset",
  },
];

export default function ForgotPasswordPage() {
  return (
    <AuthSplitLayout
      accentTitle="Secure"
      title="Password Recovery"
      subtitle="We'll send you a secure link to reset your password. The link expires in 1 hour for your security."
      features={FORGOT_PASSWORD_FEATURES}
    >
      <div className="space-y-6">
        <div className="space-y-1.5 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Reset Your Password
          </h2>
          <p className="text-muted-foreground text-sm">
            Enter your email and we&apos;ll send you a reset link
          </p>
        </div>

        <ForgotPasswordForm />

        <div className="space-y-3 pt-2">
          <div className="bg-muted/60 border-border/60 rounded-lg border p-3.5">
            <div className="flex items-center gap-2 text-sm">
              <Shield className="text-brand-text h-4 w-4 shrink-0" />
              <p className="text-muted-foreground text-xs">
                For security, the reset link is valid for 1 hour only.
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
