"use client";

import { useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export interface ThemeToggleProps {
  variant?: "ghost" | "outline";
  className?: string;
  iconClassName?: string;
  align?: "start" | "center" | "end";
}

export function ThemeToggle({
  variant = "ghost",
  className,
  iconClassName = "h-5 w-5",
  align = "end",
}: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const currentLabel = !mounted
    ? "Change theme"
    : theme === "system"
      ? `Theme: System (${resolvedTheme === "dark" ? "Dark" : "Light"})`
      : `Theme: ${theme === "dark" ? "Dark" : "Light"}`;

  return (
    <TooltipProvider delayDuration={300}>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild suppressHydrationWarning>
              <Button
                variant={variant}
                size="icon"
                className={cn("relative h-9 w-9 transition-colors", className)}
                aria-label={currentLabel}
              >
                <Sun
                  className={cn(
                    "scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90",
                    iconClassName,
                  )}
                />
                <Moon
                  className={cn(
                    "absolute scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0",
                    iconClassName,
                  )}
                />
                <span className="sr-only">Change theme</span>
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="px-2.5 py-1.5 text-xs">
            {currentLabel}
          </TooltipContent>
        </Tooltip>

        <DropdownMenuContent align={align} className="w-36">
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
            const isSelected = mounted && theme === value;
            return (
              <DropdownMenuItem
                key={value}
                onClick={() => setTheme(value)}
                className="flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </span>
                {isSelected && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </TooltipProvider>
  );
}
