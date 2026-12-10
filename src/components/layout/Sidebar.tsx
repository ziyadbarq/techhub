/**
 * Enhanced Professional Sidebar Navigation Component for Barq App
 *
 * Features:
 * - ✅ Responsive design (mobile hamburger, tablet auto-collapse, desktop full)
 * - ✅ Accessibility (ARIA landmarks, focus trap, keyboard navigation)
 * - ✅ Navigation groups with headers
 * - ✅ Collapsible navigation groups with state persistence
 * - ✅ Multi-level nested navigation (expandable children)
 * - ✅ Framer Motion animations (smooth, performant)
 * - ✅ Real-time badge updates (using useBadgeUpdates hook)
 * - ✅ Active route highlighting with barq yellow accent
 * - ✅ Section highlighting for nested routes
 * - ✅ Tooltips in collapsed state
 * - ✅ Badge indicators (visible in all states)
 * - ✅ Dark mode support
 * - ✅ State persistence with safe localStorage
 * - ✅ Keyboard shortcuts (Ctrl/Cmd+B to toggle, ESC to close mobile)
 * - ✅ Performance optimized (debounced resize, memoized navigation)
 * - ✅ Barq theme integration
 *
 * Refactored Architecture:
 * - Main component: Pure composition (~150 lines)
 * - Extracted hooks: use-sidebar-state, use-sidebar-keyboard, use-sidebar-navigation
 * - Extracted components: SidebarHeader, SidebarFooter, MobileControls, NavigationContent, SidebarSpacer
 * - Sub-components: NavigationGroup, CollapsibleGroupHeader, NestedNavItem, BadgePill (kept inline)
 *
 * Usage:
 * ```tsx
 * import { Sidebar } from "@/components/layout/Sidebar";
 *
 * export default function Layout({ children }) {
 *   return (
 *     <div className="flex h-screen">
 *       <Sidebar />
 *       <main className="flex-1 overflow-auto">{children}</main>
 *     </div>
 *   );
 * }
 * ```
 */

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { hasChildren, type NavItem, type NavGroup } from "@/config/navigation";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { usePlatform, getModifierKey } from "@/hooks/use-platform";
import { useSidebarNavigation } from "@/hooks/use-sidebar-navigation";
import { useSidebarState } from "@/hooks/use-sidebar-state";
import { useSidebarKeyboard } from "@/hooks/use-sidebar-keyboard";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SidebarHeader } from "./sidebar/SidebarHeader";
import { SidebarFooter } from "./sidebar/SidebarFooter";
import { MobileControls } from "./sidebar/MobileControls";
import { NavigationContent, useScrollArea } from "./sidebar/NavigationContent";
import { SidebarSpacer } from "./sidebar/SidebarSpacer";
import { RolePreviewSwitcher } from "./sidebar/RolePreviewSwitcher";

interface SidebarProps {
  className?: string;
}

function SidebarComponent({ className }: SidebarProps) {
  const pathname = usePathname();
  const sidebarRef = React.useRef<HTMLElement>(null);
  const [mounted, setMounted] = React.useState(false);

  // Hooks for state management
  const {
    isCollapsed,
    isMobileOpen,
    toggleCollapse,
    toggleMobile,
    setIsMobileOpen,
  } = useSidebarState();

  const {
    navGroups,
    activeNavHref,
    permissionsLoading,
    permissionsError,
    hasNoPermissions,
    collapsedGroups,
    expandedItems,
    toggleGroup,
    toggleItem,
    getBadgeValue,
    isManualToggling,
  } = useSidebarNavigation();

  // Detect client-side hydration for theme-dependent rendering
  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Focus trap for mobile menu accessibility
  useFocusTrap(sidebarRef, isMobileOpen);

  // Platform detection for keyboard shortcuts (SSR-safe)
  const platform = usePlatform();
  const shortcutKey = getModifierKey(platform);

  // Keyboard shortcuts
  useSidebarKeyboard({
    isMobileOpen,
    onToggleCollapse: toggleCollapse,
    onCloseMobile: () => setIsMobileOpen(false),
  });

  return (
    <>
      {/* Mobile Controls: Button + Overlay */}
      <MobileControls
        isMobileOpen={isMobileOpen}
        onToggleMobile={toggleMobile}
      />

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        role="navigation"
        aria-label="Main navigation"
        className={cn(
          "bg-sidebar border-sidebar-border fixed top-0 left-0 z-40 flex h-screen flex-col border-r transition-all duration-300",
          isCollapsed ? "w-16" : "w-64",
          isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          className,
        )}
      >
        {/* Header: Logo + Collapse Button */}
        <SidebarHeader
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
          shortcutKey={shortcutKey}
          mounted={mounted}
        />

        {/* Navigation: Groups + Items */}
        <NavigationContent
          navGroups={navGroups}
          permissionsLoading={permissionsLoading}
          permissionsError={permissionsError}
          hasNoPermissions={hasNoPermissions}
          isCollapsed={isCollapsed}
          collapsedGroups={collapsedGroups}
          expandedItems={expandedItems}
          pathname={pathname ?? "/"}
          activeNavHref={activeNavHref}
          onToggleGroup={toggleGroup}
          onToggleItem={toggleItem}
          getBadgeValue={getBadgeValue}
          onItemClick={() => setIsMobileOpen(false)}
          NavigationGroupComponent={NavigationGroup}
          topContent={<RolePreviewSwitcher isCollapsed={isCollapsed} />}
          isManualToggling={isManualToggling}
        />

        {/* Footer: AI Branding */}
        <SidebarFooter isCollapsed={isCollapsed} />
      </aside>

      {/* Spacer for main content */}
      <SidebarSpacer isCollapsed={isCollapsed} />
    </>
  );
}

// Export memoized version for performance optimization
export const Sidebar = React.memo(SidebarComponent);
Sidebar.displayName = "Sidebar";

/**
 * ============================================================================
 * Sub-Components (Kept inline for now - can be extracted if needed)
 * ============================================================================
 */

/**
 * Collapsible Navigation Group Component
 */
interface NavigationGroupProps {
  group: NavGroup;
  isCollapsed: boolean;
  isGroupCollapsed: boolean;
  expandedItems: Record<string, boolean>;
  pathname: string;
  activeNavHref: string | null;
  onToggleGroup: (groupId: string) => void;
  onToggleItem: (itemHref: string) => void;
  getBadgeValue: (item: NavItem) => string | undefined;
  onItemClick: () => void;
}

const NavigationGroup = React.memo(function NavigationGroup({
  group,
  isCollapsed,
  isGroupCollapsed,
  expandedItems,
  pathname,
  activeNavHref,
  onToggleGroup,
  onToggleItem,
  getBadgeValue,
  onItemClick,
}: NavigationGroupProps) {
  const isExpanded = !isGroupCollapsed;

  return (
    <div className="space-y-1">
      {/* Group Header */}
      {!isCollapsed && (
        <CollapsibleGroupHeader
          group={group}
          isExpanded={isExpanded}
          onToggle={() => onToggleGroup(group.id)}
        />
      )}

      {/* Group Items */}
      <AnimatePresence initial={false}>
        {(isExpanded || !group.collapsible) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="space-y-1 overflow-hidden"
          >
            {group.items.map((item) => (
              <NestedNavItem
                key={item.href}
                item={item}
                isCollapsed={isCollapsed}
                isExpanded={expandedItems[item.href] ?? false}
                pathname={pathname}
                activeNavHref={activeNavHref}
                depth={0}
                onToggleItem={onToggleItem}
                getBadgeValue={getBadgeValue}
                onItemClick={onItemClick}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

/**
 * Collapsible Group Header Component
 */
interface CollapsibleGroupHeaderProps {
  group: NavGroup;
  isExpanded: boolean;
  onToggle: () => void;
}

const CollapsibleGroupHeader = React.memo(function CollapsibleGroupHeader({
  group,
  isExpanded,
  onToggle,
}: CollapsibleGroupHeaderProps) {
  if (!group.collapsible) {
    return (
      <h3 className="text-sidebar-muted px-3 text-xs font-semibold tracking-wider whitespace-nowrap uppercase">
        {group.title}
      </h3>
    );
  }

  return (
    <button
      onClick={onToggle}
      className="text-sidebar-muted hover:text-sidebar-foreground flex w-full min-w-0 items-center gap-2 px-3 py-1 text-xs font-semibold tracking-wider uppercase transition-colors"
      aria-expanded={isExpanded}
      aria-label={`${isExpanded ? "Collapse" : "Expand"} ${group.title} group`}
    >
      <motion.div
        animate={{ rotate: isExpanded ? 0 : -90 }}
        transition={{ duration: 0.2 }}
      >
        <ChevronDown className="h-3 w-3" />
      </motion.div>
      <span className="truncate whitespace-nowrap">{group.title}</span>
    </button>
  );
});

/**
 * Nested Navigation Item Component (Recursive)
 */
interface NestedNavItemProps {
  item: NavItem;
  isCollapsed: boolean;
  isExpanded: boolean;
  pathname: string;
  activeNavHref: string | null;
  depth: number;
  onToggleItem: (itemHref: string) => void;
  getBadgeValue: (item: NavItem) => string | undefined;
  onItemClick: () => void;
}

const NestedNavItem = React.memo(function NestedNavItem({
  item,
  isCollapsed,
  isExpanded,
  pathname,
  activeNavHref,
  depth,
  onToggleItem,
  getBadgeValue,
  onItemClick,
}: NestedNavItemProps) {
  const itemHasChildren = hasChildren(item);
  const childIsActive =
    itemHasChildren &&
    item.children?.some((child) => activeNavHref === child.href);
  const isDirectlyActive = activeNavHref === item.href;
  const isActive = isDirectlyActive || !!childIsActive;
  const isSection = !!childIsActive && !isDirectlyActive;
  const badgeValue = getBadgeValue(item);
  const Icon = item.icon;
  const linkRef = React.useRef<HTMLAnchorElement>(null);
  const scrollArea = useScrollArea();
  const hasScrolledForPathnameRef = React.useRef<string | null>(null);
  const [flyoutOpen, setFlyoutOpen] = React.useState(false);

  const paddingLeft = depth > 0 ? `${depth * 1}rem` : undefined;

  // Scroll to the resolved active item (works for exact routes, child pages, and rewrites)
  const isExactOrBestMatch = isDirectlyActive;

  // Auto-scroll active link into view on pathname change (only if not manually toggling)
  React.useEffect(() => {
    // Skip if already scrolled for this pathname
    if (hasScrolledForPathnameRef.current === pathname) {
      return;
    }

    // Only scroll for exact matches or best matches (not parent sections)
    if (!isExactOrBestMatch || !scrollArea) {
      return;
    }

    // Mark as scrolled for this pathname
    hasScrolledForPathnameRef.current = pathname;

    // Wait for group auto-expand animations and DOM updates to complete
    const timer = setTimeout(() => {
      // Double-check all conditions at execution time
      if (
        linkRef.current &&
        scrollArea &&
        !scrollArea.isManualToggling &&
        hasScrolledForPathnameRef.current === pathname &&
        isExactOrBestMatch
      ) {
        scrollArea.scrollToActiveItem(linkRef.current);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [isExactOrBestMatch, isCollapsed, scrollArea, pathname]);

  const handleClick = (e: React.MouseEvent) => {
    if (itemHasChildren && !isCollapsed) {
      e.preventDefault();
      onToggleItem(item.href);
    } else {
      onItemClick();
    }
  };

  const navLinkClassName = cn(
    // The left border is always present (transparent until active) so the
    // icon and label never shift sideways when an item becomes active.
    "relative flex min-w-0 items-center gap-3 rounded-lg border-l-3 border-transparent px-3 py-2.5 text-sm font-medium transition-colors duration-200",
    // Default state
    "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    // Active state - accent background with yellow border
    isActive &&
      !isSection &&
      "bg-sidebar-accent text-sidebar-accent-foreground border-brand-accent font-semibold",
    // Section state - subtle highlight (parent of active child item)
    isSection && "bg-sidebar-accent/50",
    // Collapsed state centering
    isCollapsed && "w-full justify-center px-2",
  );

  const navLink = (
    <Link
      ref={linkRef}
      href={item.href}
      onClick={handleClick}
      aria-current={isActive ? "page" : undefined}
      aria-expanded={itemHasChildren ? isExpanded : undefined}
      className={navLinkClassName}
      style={{
        paddingLeft: !isCollapsed && paddingLeft ? paddingLeft : undefined,
      }}
    >
      {/* Icon */}
      <Icon
        className="h-5 w-5 flex-shrink-0 transition-colors"
        aria-hidden="true"
      />

      {/* Title (expanded only) */}
      {!isCollapsed && (
        <span title={item.title} className="flex-1 truncate whitespace-nowrap">
          {item.title}
        </span>
      )}

      {/* Expand/Collapse Icon for items with children */}
      {!isCollapsed && itemHasChildren && (
        <motion.div
          animate={{ rotate: isExpanded ? 90 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </motion.div>
      )}

      {/* Badge (expanded) */}
      {!isCollapsed && badgeValue && !itemHasChildren && (
        <BadgePill value={badgeValue} isActive={isActive} />
      )}

      {/* Badge Dot Indicator (collapsed) */}
      {isCollapsed && badgeValue && (
        <span
          className="bg-destructive absolute top-1 right-1 h-2 w-2 rounded-full"
          aria-label="Has notifications"
        />
      )}
    </Link>
  );

  const navItemWithTooltip =
    isCollapsed && itemHasChildren ? (
      <Popover open={flyoutOpen} onOpenChange={setFlyoutOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={item.title}
                aria-expanded={flyoutOpen}
                className={navLinkClassName}
              >
                <Icon
                  className="h-5 w-5 flex-shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="right" className="flex flex-col gap-1">
            <p className="font-medium">{item.title}</p>
            {item.description && (
              <p className="text-muted-foreground text-xs">
                {item.description}
              </p>
            )}
          </TooltipContent>
        </Tooltip>
        <PopoverContent side="right" align="start" className="w-60 p-2">
          <div className="text-muted-foreground px-2 py-1 text-xs font-semibold tracking-wider uppercase">
            {item.title}
          </div>
          <div className="mt-1 space-y-0.5">
            {item.children?.map((child) => {
              const ChildIcon = child.icon;
              const isChildCurrent = activeNavHref === child.href;
              return (
                <Link
                  key={child.href}
                  href={child.href}
                  onClick={() => {
                    setFlyoutOpen(false);
                    onItemClick();
                  }}
                  aria-current={isChildCurrent ? "page" : undefined}
                  className={cn(
                    "hover:bg-accent hover:text-accent-foreground flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                    isChildCurrent &&
                      "bg-accent text-accent-foreground font-medium",
                  )}
                >
                  <ChildIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{child.title}</span>
                </Link>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    ) : isCollapsed ? (
      <Tooltip>
        <TooltipTrigger asChild>{navLink}</TooltipTrigger>
        <TooltipContent side="right" className="flex flex-col gap-1">
          <p className="font-medium">{item.title}</p>
          {item.description && (
            <p className="text-muted-foreground text-xs">{item.description}</p>
          )}
          {badgeValue && (
            <p className="text-destructive text-xs font-semibold">
              {badgeValue}
            </p>
          )}
        </TooltipContent>
      </Tooltip>
    ) : (
      navLink
    );

  return (
    <div>
      {/* No mount animation: items sliding in on every load read as a shake. */}
      {navItemWithTooltip}

      {/* Nested Children */}
      {itemHasChildren && !isCollapsed && (
        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              <div className="space-y-1 pt-1 pl-3">
                {item.children?.map((child) => (
                  <NestedNavItem
                    key={child.href}
                    item={child}
                    isCollapsed={isCollapsed}
                    isExpanded={false}
                    pathname={pathname}
                    activeNavHref={activeNavHref}
                    depth={depth + 1}
                    onToggleItem={onToggleItem}
                    getBadgeValue={getBadgeValue}
                    onItemClick={onItemClick}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
});

/**
 * Badge Pill Component with Pulse Animation
 */
interface BadgePillProps {
  value: string;
  isActive: boolean;
}

const BadgePill = React.memo(function BadgePill({
  value,
  isActive,
}: BadgePillProps) {
  const [prevValue, setPrevValue] = React.useState(value);
  const [shouldPulse, setShouldPulse] = React.useState(false);

  // Detect value changes and trigger pulse animation
  React.useEffect(() => {
    if (value !== prevValue) {
      setShouldPulse(true);
      setPrevValue(value);
      const timer = setTimeout(() => setShouldPulse(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [value, prevValue]);

  return (
    <motion.span
      initial={false}
      animate={{
        scale: shouldPulse ? [1, 1.2, 1] : 1,
      }}
      transition={{ duration: 0.3 }}
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-semibold",
        isActive
          ? "bg-barq-yellow text-barq-black"
          : "bg-sidebar-accent text-sidebar-accent-foreground",
      )}
      aria-label={`${value} notification`}
    >
      {value}
    </motion.span>
  );
});
