"use client";

import { useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { User, LogOut, Search, House, ChevronRight } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useCommandPalette } from "@/components/search/command-palette-context";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { NotificationBell } from "./NotificationBell";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpen } = useCommandPalette();

  // Memoize breadcrumb calculation - only recalculate when pathname changes
  const isDocsRoute = pathname?.startsWith("/docs");
  const isSidebarHidden = isDocsRoute;

  const breadcrumbs = useMemo(() => {
    // Filter out "dashboard" since we always add it as the first breadcrumb
    const pathSegments =
      pathname?.split("/").filter((s) => Boolean(s) && s !== "dashboard") ?? [];

    // Map of parent routes to their detail page labels
    const detailPageLabels: Record<string, string> = {
      persons: "Person Details",
      assets: "Asset Details",
      services: "Service Details",
      vendors: "Vendor Details",
      locations: "Location Details",
      roles: "Role Details",
      contracts: "Contract Details",
      "organization-units": "Organization Unit Details",
      "license-products": "License Product Details",
      "intune/devices": "Device Details",
    };

    // Build breadcrumbs from path segments
    // Note: (dashboard) is a route group, so paths are directly at root (e.g., /persons, not /dashboard/persons)
    const segments = pathSegments.map((segment, index, array) => {
      const path = "/" + array.slice(0, index + 1).join("/");

      // Check if this segment looks like an ID (not a recognizable word)
      // IDs typically contain random characters or are very long
      const isLikelyId =
        segment.length > 20 || /^[a-z0-9]{20,}$/i.test(segment);

      let label: string;
      if (isLikelyId && index > 0) {
        // Get parent path to determine the detail page label
        const parentPath = array.slice(0, index).join("/");
        label = detailPageLabels[parentPath] || "Details";
      } else {
        label = segment
          .split("-")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" ");
      }

      return { label, path };
    });

    // Always start with Dashboard
    return [{ label: "Dashboard", path: "/dashboard" }, ...segments];
  }, [pathname]);

  const docsBreadcrumbs = useMemo(() => {
    if (!isDocsRoute) return null;
    const docSegments = pathname?.replace(/^\/+/, "").split("/").slice(1); // drop "docs"

    const formatLabel = (segment: string) =>
      segment
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");

    const category = docSegments?.[0];
    const lastSegment = docSegments?.[docSegments.length - 1];

    const trail = [];
    trail.push({ label: "Documentation", path: "/docs" });

    if (category) {
      trail.push({
        label: formatLabel(category),
        path: `/docs?category=${category}`,
      });
    }

    if (lastSegment && lastSegment !== category) {
      trail.push({ label: formatLabel(lastSegment) });
    }

    if (trail.length === 1) {
      trail.push({ label: "Overview" });
    }

    return trail;
  }, [isDocsRoute, pathname]);

  // Handle sign out - memoized to prevent unnecessary re-renders
  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    router.push("/login?logged_out=1");
  }, [router]);

  return (
    <header className="chrome-header-gradient text-header-foreground border-header-border sticky top-0 z-30 flex h-16 items-center gap-4 border-b pr-4 pl-16 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.28)] md:pr-6 md:pl-6">
      {/* Breadcrumbs */}
      <nav
        className="flex flex-1 items-center gap-2 text-sm"
        aria-label="Breadcrumb"
      >
        {isDocsRoute && docsBreadcrumbs ? (
          <ol className="text-header-muted flex items-center space-x-2">
            <li>
              <Link
                href="/dashboard"
                className="hover:text-header-foreground transition-colors"
              >
                <House className="h-4 w-4" />
                <span className="sr-only">Home</span>
              </Link>
            </li>
            {docsBreadcrumbs.map((crumb, index) => {
              const isLast = index === docsBreadcrumbs.length - 1;
              return (
                <li
                  key={`${crumb.label}-${index}`}
                  className="flex items-center space-x-2"
                >
                  <ChevronRight className="h-4 w-4" />
                  {crumb.path && !isLast ? (
                    <Link
                      href={crumb.path}
                      className="hover:text-header-foreground transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(
                        "transition-colors",
                        isLast ? "text-header-foreground font-medium" : "",
                      )}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        ) : breadcrumbs.length > 0 ? (
          breadcrumbs.map((crumb, index) => (
            <div key={crumb.path} className="flex items-center gap-2">
              {index > 0 && <span className="text-header-muted">/</span>}
              <Link
                href={crumb.path}
                className={cn(
                  "hover:text-header-foreground transition-colors",
                  index === breadcrumbs.length - 1
                    ? "text-header-foreground font-medium"
                    : "text-header-muted",
                )}
              >
                {crumb.label}
              </Link>
            </div>
          ))
        ) : (
          <span className="text-header-foreground font-medium">Dashboard</span>
        )}
      </nav>

      {/* Header Actions: Search & Notifications always here; Theme & User Menu only when Sidebar is hidden */}
      <div className="flex items-center gap-2">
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
            className="bg-header-accent/60 text-header-muted hidden rounded border border-current/20 px-1.5 py-0.5 font-mono text-[10px] font-medium md:inline-block"
          >
            ⌘K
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
