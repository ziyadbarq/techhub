/**
 * Sidebar Footer Component
 *
 * Displays the User account menu (with an icons-only theme switcher inside the menu)
 * in both expanded and collapsed sidebar states.
 */

"use client";

import * as React from "react";
import { useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { User, LogOut, ChevronsUpDown, Sun, Moon, Monitor } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { useSessionContext } from "@/contexts/session-context";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const THEME_TABS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

interface SidebarFooterProps {
  /** Whether the sidebar is collapsed */
  isCollapsed: boolean;
}

export const SidebarFooter = React.memo(function SidebarFooter({
  isCollapsed,
}: SidebarFooterProps) {
  const router = useRouter();
  const { user } = useSessionContext();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    router.push("/login?logged_out=1");
  }, [router]);

  const displayName = user?.name || user?.email || "My Account";
  const displayEmail = user?.name && user?.email ? user.email : null;

  const userMenuContent = (
    <DropdownMenuContent
      side={isCollapsed ? "right" : "top"}
      align={isCollapsed ? "end" : "start"}
      className="w-56"
    >
      <DropdownMenuLabel className="font-normal">
        <div className="flex flex-col space-y-0.5">
          <p className="truncate text-sm font-medium">{displayName}</p>
          {displayEmail && (
            <p className="text-muted-foreground truncate text-xs">
              {displayEmail}
            </p>
          )}
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => router.push("/profile")}>
        <User className="mr-2 h-4 w-4" />
        <span>Profile &amp; Settings</span>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <div className="px-2 py-1.5">
        <div
          role="tablist"
          aria-label="Theme"
          className="bg-muted grid grid-cols-3 gap-1 rounded-md p-1"
        >
          {THEME_TABS.map(({ value, label, icon: Icon }) => {
            const isSelected = mounted && theme === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={label}
                title={label}
                onClick={() => setTheme(value)}
                className={cn(
                  "flex items-center justify-center rounded-sm py-1.5 transition-all",
                  isSelected
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={handleSignOut}
        className="hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive"
      >
        <LogOut className="mr-2 h-4 w-4" />
        <span>Log out</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <div
      className="border-sidebar-border border-t p-3"
      role="contentinfo"
      aria-label="User account"
    >
      {!isCollapsed ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild suppressHydrationWarning>
            <button
              type="button"
              className="hover:bg-sidebar-accent flex w-full items-center gap-2.5 rounded-lg border border-white/10 bg-white/5 p-2 text-left transition-colors"
              aria-label="Open user menu"
            >
              <UserAvatar user={user ?? undefined} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sidebar-foreground truncate text-sm font-medium">
                  {displayName}
                </p>
                {displayEmail && (
                  <p className="text-sidebar-muted truncate text-xs">
                    {displayEmail}
                  </p>
                )}
              </div>
              <ChevronsUpDown className="text-sidebar-muted h-4 w-4 shrink-0" />
            </button>
          </DropdownMenuTrigger>
          {userMenuContent}
        </DropdownMenu>
      ) : (
        <div className="flex justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild suppressHydrationWarning>
              <Button
                variant="ghost"
                size="icon"
                className="hover:bg-sidebar-accent h-9 w-9 rounded-full p-0"
                aria-label="Open user menu"
              >
                <UserAvatar user={user ?? undefined} size="sm" />
              </Button>
            </DropdownMenuTrigger>
            {userMenuContent}
          </DropdownMenu>
        </div>
      )}
    </div>
  );
});

SidebarFooter.displayName = "SidebarFooter";
