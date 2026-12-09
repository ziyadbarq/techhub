"use client";

/**
 * Docs Header
 * Mobile header with navigation trigger and search
 */

import { cn } from "@/lib/utils";
import { DocsMobileNav } from "./docs-mobile-nav";
import { DocsSearchTrigger } from "./search";
import type { DocsNavigation } from "@/lib/docs/types";

interface DocsHeaderProps {
  navigation: DocsNavigation;
  className?: string;
}

export function DocsHeader({ navigation, className }: DocsHeaderProps) {
  return (
    <div
      className={cn(
        "bg-background/80 supports-[backdrop-filter]:bg-background/60 border-border/60 sticky top-16 z-20 -mx-4 mb-6 flex items-center gap-4 border-b px-4 py-3 backdrop-blur lg:hidden",
        className,
      )}
    >
      {/* Mobile Navigation Trigger */}
      <DocsMobileNav navigation={navigation} />

      {/* Search */}
      <div className="flex-1">
        <DocsSearchTrigger />
      </div>
    </div>
  );
}
