"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { BRANDING, getCopyrightWithTagline } from "@/config/branding";

export interface AuthFeatureItem {
  icon: LucideIcon;
  title: string;
  description: string;
}

export interface AuthSplitLayoutProps {
  /** Highlighted first line rendered in Barq Yellow on the Obsidian panel */
  accentTitle?: string;
  /** Primary headline rendered in crisp white on the Obsidian panel */
  title: string;
  /** Supporting copy below the headline */
  subtitle: string;
  /** Feature highlight rows shown on the Obsidian panel */
  features: AuthFeatureItem[];
  /** Optional footer copyright line (defaults to standard Barq tagline) */
  footerText?: string;
  /** Wrap right-side content in an elevated floating card (default: true) */
  wrapInCard?: boolean;
  /** Show centered mobile logo above the right-side content (default: true) */
  showMobileLogo?: boolean;
  children: ReactNode;
}

/**
 * Shared Split-Screen Layout for all Authentication Pages
 * Left: Dimensional Barq Obsidian branding panel (always dark, high contrast)
 * Right: Subtle gradient workspace canvas with elevated floating form card
 */
export function AuthSplitLayout({
  accentTitle,
  title,
  subtitle,
  features,
  footerText,
  wrapInCard = true,
  showMobileLogo = true,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="relative flex min-h-screen">
      {/* Theme Toggle - Top Right */}
      <div className="absolute top-4 right-4 z-50">
        <ThemeToggle
          variant="outline"
          className="rounded-lg"
          iconClassName="h-4 w-4"
        />
      </div>

      {/* Left Side - Dimensional Barq Obsidian Branding Panel */}
      <aside className="surface-obsidian border-header-border relative hidden flex-1 flex-col justify-between overflow-hidden border-r p-12 lg:flex">
        {/* Subtle grid pattern */}
        <div className="bg-grid-pattern pointer-events-none absolute inset-0 opacity-[0.06]" />

        {/* Logo */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-block transition-opacity hover:opacity-85"
          >
            <Logo className="h-10 w-auto brightness-0 invert" priority />
          </Link>
        </div>

        {/* Content */}
        <div className="relative z-10 max-w-lg space-y-8">
          <div>
            <h1 className="text-header-foreground mb-4 text-4xl leading-tight font-bold tracking-tight">
              {accentTitle ? (
                <>
                  <span className="text-brand-accent">{accentTitle}</span>
                  <br />
                </>
              ) : null}
              {title}
            </h1>
            <p className="text-header-muted text-lg leading-relaxed">
              {subtitle}
            </p>
          </div>

          {/* Glassmorphic Feature Rows */}
          <div className="space-y-3">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-xs"
                >
                  <div className="bg-brand-accent/15 text-brand-accent border-brand-accent/25 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-header-foreground text-sm font-semibold">
                      {feature.title}
                    </p>
                    <p className="text-header-muted mt-0.5 text-sm">
                      {feature.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10">
          <p className="text-header-muted text-sm">
            {footerText ?? getCopyrightWithTagline(BRANDING.footer.builtFor)}
          </p>
        </div>
      </aside>

      {/* Right Side - Elevated Form Workspace */}
      <main className="from-background via-background to-secondary/50 dark:to-card/40 flex flex-1 items-center justify-center bg-gradient-to-br p-6 sm:p-8">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Logo */}
          {showMobileLogo ? (
            <div className="flex justify-center lg:hidden">
              <Link
                href="/"
                className="inline-block transition-opacity hover:opacity-80"
              >
                <Logo className="h-10 w-auto" priority />
              </Link>
            </div>
          ) : null}

          {wrapInCard ? (
            <div className="surface-floating border-border rounded-2xl border p-6 sm:p-8">
              {children}
            </div>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  );
}
