"use client";

/**
 * Email Verification Page
 * Shown after clicking the verification link in email
 * Better Auth handles the verification automatically when the link is clicked
 */

import { Button } from "@/components/ui/button";
import { Shield, CheckCircle2, XCircle, ArrowRight } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { BRANDING } from "@/config/branding";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

function VerificationContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const verified = searchParams.get("verified") === "true";
  const error = searchParams.get("error");

  // Auto-redirect to dashboard after successful verification
  useEffect(() => {
    if (verified && !error) {
      const timer = setTimeout(() => {
        router.push("/dashboard");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [verified, error, router]);

  if (error) {
    return (
      <div className="space-y-6">
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertDescription>
            {error === "INVALID_TOKEN"
              ? "This verification link is invalid or has expired."
              : "Failed to verify your email. Please try again."}
          </AlertDescription>
        </Alert>

        <div className="flex flex-col gap-3">
          <Link href="/dashboard">
            <Button className="bg-barq-yellow text-barq-black hover:bg-barq-yellow/90 w-full">
              Go to Dashboard
            </Button>
          </Link>
          <p className="text-muted-foreground text-center text-xs">
            You can resend the verification email from your profile settings.
          </p>
        </div>
      </div>
    );
  }

  if (verified) {
    return (
      <div className="space-y-6">
        <Alert className="border-green-500 bg-green-500/10">
          <CheckCircle2 className="h-4 w-4 text-green-500" />
          <AlertDescription className="text-green-700 dark:text-green-400">
            Your email has been verified successfully! Redirecting to
            dashboard...
          </AlertDescription>
        </Alert>

        <Link href="/dashboard">
          <Button className="bg-barq-yellow text-barq-black hover:bg-barq-yellow/90 w-full">
            <span>Go to Dashboard</span>
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </div>
    );
  }

  // Default state - no params (shouldn't normally happen)
  return (
    <div className="space-y-6">
      <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
        <Shield className="mr-2 h-4 w-4 animate-pulse" />
        Processing verification...
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthSplitLayout
      accentTitle="Email"
      title="Verification"
      subtitle="Thank you for verifying your email address. Your account is now fully set up and ready to use."
      features={[
        {
          icon: CheckCircle2,
          title: "Account Verified",
          description: "Your email address has been confirmed",
        },
        {
          icon: Shield,
          title: "Enhanced Security",
          description: "Receive important account notifications",
        },
      ]}
    >
      <div className="space-y-6">
        <div className="space-y-1.5 text-center">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Email Verification
          </h2>
          <p className="text-muted-foreground text-sm">
            Your email verification status
          </p>
        </div>

        <Suspense
          fallback={
            <div className="text-muted-foreground flex items-center justify-center py-8 text-sm">
              <Shield className="mr-2 h-4 w-4 animate-pulse" />
              Processing...
            </div>
          }
        >
          <VerificationContent />
        </Suspense>

        <p className="text-muted-foreground pt-2 text-center text-xs">
          {BRANDING.contact.support.helpText}
        </p>
      </div>
    </AuthSplitLayout>
  );
}
