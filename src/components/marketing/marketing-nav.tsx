"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

/**
 * Marketing Navigation Component
 * Simple top navigation bar for marketing pages with logo, Enter button, and theme switcher
 */
export function MarketingNav() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Ensure theme toggle renders consistently after hydration
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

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
          <Button
            variant="ghost"
            size="icon"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="text-header-muted hover:text-header-foreground hover:bg-header-accent h-9 w-9 transition-colors"
            aria-label={
              mounted
                ? `Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`
                : "Toggle theme"
            }
            aria-pressed={mounted ? resolvedTheme === "dark" : undefined}
          >
            <Sun className="h-5 w-5 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
            <Moon className="absolute h-5 w-5 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
            <span className="sr-only">Toggle theme</span>
          </Button>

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
