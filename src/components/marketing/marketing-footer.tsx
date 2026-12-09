"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ExternalLink } from "lucide-react";
import { BRANDING, getCopyrightText } from "@/config/branding";

/**
 * Marketing Footer Component
 * Dimensional Obsidian footer matching the top navigation chrome
 */
export function MarketingFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="surface-obsidian border-header-border w-full border-t">
      <div className="container mx-auto px-4 py-12 md:px-6">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Branding */}
          <div className="space-y-4">
            <Logo className="h-8 w-auto brightness-0 invert" />
            <p className="text-header-muted text-sm">
              {BRANDING.footer.description}
            </p>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
              <p className="text-header-foreground text-xs font-semibold">
                Internal Use Only
              </p>
              <p className="text-header-muted mt-1 text-xs">
                {BRANDING.compliance.tagline}
              </p>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-header-foreground mb-4 text-sm font-semibold tracking-wide uppercase">
              Quick Links
            </h3>
            <ul className="space-y-3 text-sm">
              <li>
                <Link
                  href="/login"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Login
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Dashboard
                </Link>
              </li>
              <li>
                <Link
                  href="/register"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Get Started
                </Link>
              </li>
              <li>
                <Link
                  href="/login?method=password"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Admin Sign In
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-header-foreground mb-4 text-sm font-semibold tracking-wide uppercase">
              Resources
            </h3>
            <ul className="space-y-3 text-sm">
              <li>
                <Link
                  href="/docs"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Documentation
                </Link>
              </li>
              <li>
                <a
                  href="#faq"
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  FAQ
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${BRANDING.contact.support.email}`}
                  className="text-header-muted hover:text-brand-accent transition-colors"
                >
                  Support
                </a>
              </li>
            </ul>
          </div>

          {/* About Barq */}
          <div>
            <h3 className="text-header-foreground mb-4 text-sm font-semibold tracking-wide uppercase">
              About {BRANDING.company.name}
            </h3>
            <ul className="space-y-3 text-sm">
              <li>
                <a
                  href={BRANDING.company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-header-muted hover:text-brand-accent inline-flex items-center gap-1 transition-colors"
                >
                  {BRANDING.company.name}.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <span className="text-header-muted text-xs">
                  {BRANDING.compliance.regulator}
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-header-border mt-12 border-t pt-8">
          <div className="flex flex-col items-center justify-between gap-4 text-sm sm:flex-row">
            <div className="text-center sm:text-left">
              <p className="text-header-muted">
                {getCopyrightText(currentYear)}
              </p>
              <p className="text-header-muted/80 mt-1 text-xs">
                {BRANDING.footer.deployment}
              </p>
            </div>
            <div className="text-center sm:text-right">
              <p className="bg-brand-accent text-brand-accent-foreground inline-block rounded-md px-3 py-1.5 text-xs font-semibold shadow-sm">
                {BRANDING.footer.builtBy}
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
