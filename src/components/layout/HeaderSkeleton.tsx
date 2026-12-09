/**
 * Header Skeleton
 * Loading placeholder for the header during initial render
 */

import { Skeleton } from "@/components/ui/skeleton";

export function HeaderSkeleton() {
  return (
    <header className="chrome-header-gradient border-header-border sticky top-0 z-40 flex h-16 items-center gap-4 border-b px-4 lg:px-6">
      {/* Mobile menu button placeholder */}
      <Skeleton className="h-9 w-9 bg-white/10 lg:hidden" />

      {/* Breadcrumb skeleton */}
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-16 bg-white/10" />
        <Skeleton className="h-4 w-4 bg-white/10" />
        <Skeleton className="h-4 w-24 bg-white/10" />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right side actions skeleton */}
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-9 rounded-full bg-white/10" />
        <Skeleton className="h-9 w-9 rounded-full bg-white/10" />
        <Skeleton className="h-9 w-9 rounded-full bg-white/10" />
      </div>
    </header>
  );
}
