"use client";

/**
 * SSO Blocked Page
 * Displayed when a user attempts to sign in via Microsoft SSO but:
 * - Their email is not found in the Person database
 * - Their Person record is inactive
 * - Their Person record is excluded
 */

import { Button } from "@/components/ui/button";
import { Shield, UserX, UserMinus, Ban, ArrowLeft, Mail } from "lucide-react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { BRANDING } from "@/config/branding";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

type BlockReason = "person-not-found" | "person-inactive" | "person-excluded";

const reasonConfig: Record<
  BlockReason,
  {
    icon: typeof UserX;
    title: string;
    description: string;
    color: string;
  }
> = {
  "person-not-found": {
    icon: UserX,
    title: "Account Not Found",
    description:
      "Your email address is not registered in our employee database. Only employees who have been synced from the company directory can access this system.",
    color: "text-amber-500",
  },
  "person-inactive": {
    icon: UserMinus,
    title: "Account Deactivated",
    description:
      "Your employee account has been deactivated. This may happen when employment status changes or during extended leave.",
    color: "text-orange-500",
  },
  "person-excluded": {
    icon: Ban,
    title: "Access Restricted",
    description:
      "Your account has been marked as excluded from this system. This is typically applied to service accounts or accounts with special restrictions.",
    color: "text-red-500",
  },
};

function BlockedContent() {
  const searchParams = useSearchParams();
  const reason =
    (searchParams.get("reason") as BlockReason) || "person-not-found";
  const customMessage = searchParams.get("message");

  const config = reasonConfig[reason] || reasonConfig["person-not-found"];
  const Icon = config.icon;

  return (
    <div className="w-full space-y-6">
      {/* Error Icon */}
      <div className="flex justify-center">
        <div className={`bg-muted rounded-full p-6 ${config.color}`}>
          <Icon className="h-12 w-12" />
        </div>
      </div>

      {/* Header */}
      <div className="space-y-2 text-center">
        <h2 className="text-3xl font-bold tracking-tight">{config.title}</h2>
        <p className="text-muted-foreground">
          {customMessage || config.description}
        </p>
      </div>

      {/* Actions */}
      <div className="space-y-4">
        <Button asChild className="w-full" size="lg">
          <Link href="/login?no_auto_sso=1">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Login
          </Link>
        </Button>

        <Button asChild variant="outline" className="w-full" size="lg">
          <a href={`mailto:${BRANDING.contact.support.email}`}>
            <Mail className="mr-2 h-4 w-4" />
            Contact IT Support
          </a>
        </Button>
      </div>

      {/* Help Text */}
      <div className="space-y-4 pt-4">
        <div className="bg-muted/50 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <Shield className="text-brand-text h-5 w-5 flex-shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium">Need Access?</p>
              <p className="text-muted-foreground text-xs">
                If you believe you should have access to this system, please
                contact IT support. They can verify your employment status and
                ensure your account is properly configured.
              </p>
            </div>
          </div>
        </div>

        <p className="text-muted-foreground text-center text-xs">
          Error code: <code className="font-mono">{reason}</code>
        </p>
      </div>
    </div>
  );
}

export default function AuthBlockedPage() {
  return (
    <AuthSplitLayout
      accentTitle="Secure Access"
      title="Employee Verification"
      subtitle="Access to this system is restricted to verified Barq employees. Your identity is validated against our employee directory."
      features={[
        {
          icon: Shield,
          title: "Directory-Based Access",
          description:
            "Only employees synced from Microsoft Entra ID can sign in",
        },
      ]}
    >
      <Suspense
        fallback={
          <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
            <Shield className="mr-2 h-4 w-4 animate-pulse" />
            Loading...
          </div>
        }
      >
        <BlockedContent />
      </Suspense>
    </AuthSplitLayout>
  );
}
