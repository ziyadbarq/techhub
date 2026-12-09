"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

/**
 * Marketing Navigation Component
 * Simple top navigation bar for marketing pages with logo, Enter button, and theme switcher
 */
export function MarketingNav() {
  return (
    <header className="chrome-header-gradient text-header-foreground border-header-border sticky top-0 z-50 w-full border-b shadow-[0_4px_16px_-4px_rgba(0,0,0,0.28)]">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-6">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center transition-opacity hover:opacity-80"
        >
          <Logo className="h-8 w-auto brightness-0 invert" priority />
        </Link>

        {/* Right Side: Theme Toggle + Enter Button */}
        <div className="flex items-center gap-2">
          {/* Theme Toggle */}
          <ThemeToggle className="text-header-muted hover:text-header-foreground hover:bg-header-accent" />

          {/* Enter/Dashboard Button */}
          <Button
            asChild
            className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 font-semibold"
          >
            <Link href="/login">Enter</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
