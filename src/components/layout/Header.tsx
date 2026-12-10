"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { User, LogOut, Search, Command } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { useCommandPalette } from "@/components/search/command-palette-context";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { AppBreadcrumb } from "./AppBreadcrumb";
import { NotificationBell } from "./NotificationBell";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpen } = useCommandPalette();

  const isSidebarHidden = pathname?.startsWith("/docs");

  // Handle sign out - memoized to prevent unnecessary re-renders
  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    router.push("/login?logged_out=1");
  }, [router]);

  return (
    <header className="chrome-header-gradient text-header-foreground border-header-border sticky top-0 z-30 flex h-16 items-center gap-4 border-b pr-4 pl-16 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.28)] md:pr-6 md:pl-6">
      {/* Manifest-driven Breadcrumbs */}
      <AppBreadcrumb />

      {/* Header Actions: Search & Notifications always here; Theme & User Menu only when Sidebar is hidden */}
      <div className="flex shrink-0 items-center gap-2">
        {/* Search Button */}
        <Button
          variant="ghost"
          onClick={() => setOpen(true)}
          className="text-header-muted hover:text-header-foreground hover:bg-header-accent h-12 w-12 gap-2 px-0 transition-colors md:h-9 md:w-auto md:px-3"
          aria-label="Search (⌘K)"
        >
          <Search className="h-5 w-5 md:h-4 md:w-4" aria-hidden="true" />
          <span className="hidden text-sm md:inline">Search</span>
          <kbd
            aria-hidden="true"
            className="bg-header-accent/60 text-header-muted hidden items-center gap-0.5 rounded border border-current/20 px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium md:inline-flex"
          >
            <Command className="h-2.5 w-2.5" />
            <span>K</span>
          </kbd>
        </Button>

        {/* Central notification bell for TechHub's workflow messages. */}
        <NotificationBell />

        {isSidebarHidden && (
          <>
            {/* Theme Toggle */}
            <ThemeToggle className="text-header-muted hover:text-header-foreground hover:bg-header-accent h-12 w-12 md:h-9 md:w-9" />

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild suppressHydrationWarning>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-header-muted hover:text-header-foreground hover:bg-header-accent h-12 w-12 rounded-full md:h-9 md:w-9"
                  aria-label="Open user menu"
                >
                  <User className="h-5 w-5" />
                  <span className="sr-only">User menu</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push("/profile")}>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profile &amp; Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
    </header>
  );
}
