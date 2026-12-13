"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { AlertTriangle, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { logger } from "@/lib/logger";
import type { InsufficientPermissionsError } from "@/core/domain/errors/rbac-errors";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Global error boundary for dashboard routes
 * Catches unexpected errors and provides a user-friendly interface with retry option
 * Detects InsufficientPermissionsError and redirects to /unauthorized page
 */
export default function DashboardError({ error, reset }: ErrorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);

  const handleCopyError = () => {
    const report = [
      `Error: ${error.name}: ${error.message}`,
      `Path: ${pathname}`,
      ...(error.digest ? [`Digest: ${error.digest}`] : []),
      `Time: ${new Date().toISOString()}`,
    ].join("\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(report).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  useEffect(() => {
    const scopedLogger = logger.scope("DashboardError");
    scopedLogger.error(
      "useEffect",
      "Dashboard error boundary caught an error",
      error,
      {
        digest: error.digest,
      },
    );

    // Handle permission errors by redirecting to unauthorized page
    if (
      error.name === "InsufficientPermissionsError" ||
      error.message?.includes("Insufficient permissions")
    ) {
      const params = new URLSearchParams();

      // Prefer structured field when available
      const requiredPermission =
        (error as InsufficientPermissionsError).requiredPermission ??
        // Fallback to regex when only message is available (includes hyphens)
        error.message.match(/permissions?: ([\w:-]+)/)?.[1];

      if (requiredPermission) {
        params.set("required", requiredPermission);
      }

      params.set("path", pathname);

      router.push(`/unauthorized?${params.toString()}`);
    }
  }, [error, router, pathname]);

  // Don't render error UI for permission errors - redirect happens in useEffect
  if (
    error.name === "InsufficientPermissionsError" ||
    error.message?.includes("Insufficient permissions")
  ) {
    return null;
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-6">
      <Card className="max-w-md">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="bg-destructive/10 rounded-full p-2">
              <AlertTriangle className="text-destructive h-6 w-6" />
            </div>
            <CardTitle>Something went wrong</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">
            An unexpected error occurred while loading this page. This error has
            been logged and we'll look into it.
          </p>

          {/* Show diagnostic details for internal troubleshooting */}
          <div className="bg-muted rounded-lg p-3 space-y-1.5">
            <p className="text-destructive font-mono text-xs break-all">
              {error.name ? `${error.name}: ` : ""}
              {error.message || "Unknown error"}
            </p>
            {error.digest && (
              <p className="text-muted-foreground font-mono text-xs">
                Error ID: {error.digest}
              </p>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={handleCopyError}
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy error details
                </>
              )}
            </Button>
          </div>

          <div className="flex gap-2">
            <Button onClick={reset} variant="default" className="flex-1">
              Try again
            </Button>
            <Button
              onClick={() => (window.location.href = "/dashboard")}
              variant="outline"
              className="flex-1"
            >
              Go to Dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
