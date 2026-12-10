"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, House, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  resolveBreadcrumbs,
  type BreadcrumbCrumb,
} from "@/config/route-resolver";
import { useBreadcrumbOverrides } from "@/contexts/breadcrumb-context";
import { cn } from "@/lib/utils";

const MAX_VISIBLE_CRUMBS = 4;

interface AppBreadcrumbProps {
  className?: string;
}

export function AppBreadcrumb({ className }: AppBreadcrumbProps) {
  const pathname = usePathname();
  const overrides = useBreadcrumbOverrides();

  const crumbs = React.useMemo(
    () => resolveBreadcrumbs(pathname, overrides),
    [pathname, overrides],
  );

  // When the trail is deep (> 4 items), collapse the middle items into an ellipsis dropdown:
  // [Dashboard] > [...] > [Parent] > [Current]
  const shouldCollapse = crumbs.length > MAX_VISIBLE_CRUMBS;
  const firstCrumb = crumbs[0];
  const hiddenCrumbs = shouldCollapse ? crumbs.slice(1, crumbs.length - 2) : [];
  const trailingCrumbs = shouldCollapse
    ? crumbs.slice(crumbs.length - 2)
    : crumbs.slice(1);

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn("flex min-w-0 flex-1 items-center text-sm", className)}
    >
      <ol className="flex min-w-0 items-center gap-1.5">
        {firstCrumb && (
          <li className="flex shrink-0 items-center">
            {firstCrumb.isCurrent ? (
              <span
                aria-current="page"
                className="text-header-foreground flex items-center gap-1.5 font-medium"
              >
                <House className="h-4 w-4" aria-hidden="true" />
                <span>{firstCrumb.label}</span>
              </span>
            ) : (
              <Link
                href={firstCrumb.path ?? "/dashboard"}
                className="text-header-muted hover:text-header-foreground flex items-center gap-1.5 transition-colors"
                aria-label={firstCrumb.label}
              >
                <House className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{firstCrumb.label}</span>
              </Link>
            )}
          </li>
        )}

        {shouldCollapse && hiddenCrumbs.length > 0 && (
          <li className="flex shrink-0 items-center gap-1.5">
            <ChevronRight
              className="text-header-muted/70 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <DropdownMenu>
              <DropdownMenuTrigger
                className="text-header-muted hover:text-header-foreground hover:bg-header-accent flex h-6 w-6 items-center justify-center rounded transition-colors"
                aria-label="Show intermediate breadcrumbs"
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {hiddenCrumbs.map((crumb, index) => (
                  <DropdownMenuItem
                    key={`${crumb.label}-${index}`}
                    asChild={Boolean(crumb.path)}
                    disabled={!crumb.path}
                  >
                    {crumb.path ? (
                      <Link href={crumb.path}>{crumb.label}</Link>
                    ) : (
                      <span>{crumb.label}</span>
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        )}

        {trailingCrumbs.map((crumb, index) => (
          <BreadcrumbSegment
            key={`${crumb.path ?? crumb.label}-${index}`}
            crumb={crumb}
          />
        ))}
      </ol>
    </nav>
  );
}

function BreadcrumbSegment({ crumb }: { crumb: BreadcrumbCrumb }) {
  return (
    <li className="flex min-w-0 items-center gap-1.5">
      <ChevronRight
        className="text-header-muted/70 h-3.5 w-3.5 shrink-0"
        aria-hidden="true"
      />
      {crumb.isCurrent ? (
        <span
          aria-current="page"
          title={crumb.label}
          className="text-header-foreground truncate font-medium"
        >
          {crumb.label}
        </span>
      ) : crumb.path ? (
        <Link
          href={crumb.path}
          title={crumb.label}
          className="text-header-muted hover:text-header-foreground max-w-[140px] truncate transition-colors sm:max-w-[200px]"
        >
          {crumb.label}
        </Link>
      ) : (
        <span
          title={crumb.label}
          className="text-header-muted max-w-[140px] truncate sm:max-w-[200px]"
        >
          {crumb.label}
        </span>
      )}
    </li>
  );
}
