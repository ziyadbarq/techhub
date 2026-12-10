"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  getGroupDefaultState,
  getItemDefaultState,
  getVisibleNavGroups,
  buildRequestMenuChildren,
  NEW_REQUEST_MENU_HREF,
  hasChildren,
  type NavGroup,
  type NavItem,
} from "@/config/navigation";
import { resolveActiveNavHref } from "@/config/route-resolver";
import { useBadgeUpdates } from "./use-badge-updates";
import { useRequestFormNav } from "./use-request-form-nav";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { useLocalStorage } from "./use-local-storage";
import { usePermissions } from "./use-permissions";
import { useFeatureFlagsContext } from "@/contexts/feature-flags-context";

type SidebarGroupState = Record<string, boolean>;
type SidebarItemState = Record<string, boolean>;

function buildGroupStates(
  groups: NavGroup[],
  prev: SidebarGroupState = {},
): SidebarGroupState {
  const next: SidebarGroupState = {};

  groups.forEach((group) => {
    if (!group.collapsible) return;

    if (typeof prev[group.id] === "boolean") {
      next[group.id] = prev[group.id];
    } else {
      next[group.id] = getGroupDefaultState(group.id);
    }
  });

  return next;
}

function collectExpandableItems(groups: NavGroup[]): NavItem[] {
  const items: NavItem[] = [];

  const visit = (navItems: NavItem[]) => {
    navItems.forEach((item) => {
      if (hasChildren(item) && item.children) {
        items.push(item);
        visit(item.children);
      }
    });
  };

  groups.forEach((group) => visit(group.items));
  return items;
}

function buildItemStates(
  groups: NavGroup[],
  prev: SidebarItemState = {},
): SidebarItemState {
  const next: SidebarItemState = {};
  const expandableItems = collectExpandableItems(groups);

  expandableItems.forEach((item) => {
    if (typeof prev[item.href] === "boolean") {
      next[item.href] = prev[item.href];
    } else {
      next[item.href] = getItemDefaultState(item.href);
    }
  });

  return next;
}

/**
 * Helper to find which group contains the resolved active item href
 */
function findGroupWithActiveHref(
  groups: NavGroup[],
  activeHref: string | null,
): string | null {
  if (!activeHref) return null;

  for (const group of groups) {
    const containsHref = (items: NavItem[]): boolean =>
      items.some(
        (item) =>
          item.href === activeHref ||
          (item.children ? containsHref(item.children) : false),
      );

    if (containsHref(group.items)) {
      return group.id;
    }
  }
  return null;
}

export function useSidebarNavigation() {
  const pathname = usePathname();
  const {
    permissions,
    isLoading: permissionsLoading,
    isError: permissionsError,
    hasNoPermissions,
  } = usePermissions();

  const { enabledFeatures, isLoading: featuresLoading } =
    useFeatureFlagsContext();

  const canLoadForms =
    !permissionsLoading &&
    !featuresLoading &&
    !permissionsError &&
    permissions.includes(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT) &&
    enabledFeatures.has("WORKFLOW_ENGINE");
  const { forms: requestForms, status: requestFormsStatus } = useRequestFormNav(
    canLoadForms,
    pathname,
  );

  // Track if user is manually toggling (to disable auto-scroll)
  const [isManualToggling, setIsManualToggling] = React.useState(false);

  // Determine navigation visibility
  const navGroups = React.useMemo(() => {
    // If still loading permissions/features or error fetching, show nothing (keep loading state in UI)
    if (permissionsLoading || featuresLoading || permissionsError) {
      return [];
    }

    // If user has no permissions, show nothing (empty navigation)
    if (hasNoPermissions) {
      return [];
    }

    // Filter by permissions and feature flags before injecting any database forms.
    const visible = getVisibleNavGroups(permissions, { enabledFeatures });
    const children = buildRequestMenuChildren(requestForms, requestFormsStatus);
    return visible.map((group) =>
      group.id === "workflows"
        ? {
            ...group,
            items: group.items.map((item) =>
              item.href === NEW_REQUEST_MENU_HREF && item.children
                ? { ...item, children }
                : item,
            ),
          }
        : group,
    );
  }, [
    permissions,
    enabledFeatures,
    requestForms,
    requestFormsStatus,
    permissionsLoading,
    featuresLoading,
    permissionsError,
    hasNoPermissions,
  ]);

  // Group collapse state - persisted to localStorage
  // Initialize with empty object to allow useLocalStorage to hydrate from storage first
  const [collapsedGroups, setCollapsedGroups] =
    useLocalStorage<SidebarGroupState>("sidebar-groups-collapsed", {});

  // Item expansion state - session-based (not persisted)
  const [expandedItems, setExpandedItems] = React.useState<SidebarItemState>(
    {},
  );

  const badges = useBadgeUpdates();

  // Track initialization to prevent race condition with localStorage hydration
  // Without this ref, the effect would overwrite localStorage values with defaults
  // during initial load when navGroups changes from [] → actual groups
  const initializedRef = React.useRef(false);

  // Initialize and sync group/item state when navigation changes
  // Pattern: Initialization Ref (see docs/guides/LOCALSTORAGE_HYDRATION.md)
  React.useEffect(() => {
    // Guard 1: Only proceed if navGroups are loaded (permissions/features resolved)
    if (navGroups.length === 0) return;

    // Guard 2: Only initialize once OR when group count changes (permission change)
    const currentGroupCount = Object.keys(collapsedGroups).length;
    const newGroupCount = navGroups.filter((g) => g.collapsible).length;

    if (!initializedRef.current || currentGroupCount !== newGroupCount) {
      // Merge navGroups with existing localStorage state (preserves user preferences)
      setCollapsedGroups((prev) => buildGroupStates(navGroups, prev));
      setExpandedItems((prev) => buildItemStates(navGroups, prev));
      initializedRef.current = true;
    }
  }, [navGroups, collapsedGroups, setCollapsedGroups]);

  // Resolve the single most-specific active nav item (handles child routes and URL rewrites)
  const activeNavHref = React.useMemo(
    () => resolveActiveNavHref(pathname, navGroups),
    [pathname, navGroups],
  );

  // Keep parent items expanded when navigating to an active child.
  React.useEffect(() => {
    if (!activeNavHref || navGroups.length === 0) return;
    for (const group of navGroups) {
      for (const item of group.items) {
        if (!item.children?.some((child) => child.href === activeNavHref))
          continue;
        setExpandedItems((previous) =>
          previous[item.href] ? previous : { ...previous, [item.href]: true },
        );
      }
    }
  }, [activeNavHref, navGroups]);

  // Auto-expand group containing active page
  React.useEffect(() => {
    if (!activeNavHref || navGroups.length === 0) return;

    const activeGroupId = findGroupWithActiveHref(navGroups, activeNavHref);
    if (activeGroupId && collapsedGroups[activeGroupId]) {
      setCollapsedGroups((prev) => ({
        ...prev,
        [activeGroupId]: false,
      }));
    }
  }, [activeNavHref, navGroups, collapsedGroups, setCollapsedGroups]);

  const toggleGroup = React.useCallback(
    (groupId: string) => {
      setIsManualToggling(true);
      setCollapsedGroups((prev) => ({
        ...prev,
        [groupId]: !prev[groupId],
      }));
      // Reset manual toggling flag after animation completes (500ms to be safe)
      setTimeout(() => setIsManualToggling(false), 500);
    },
    [setCollapsedGroups],
  );

  const toggleItem = React.useCallback(
    (itemHref: string) => {
      setIsManualToggling(true);
      setExpandedItems((prev) => ({
        ...buildItemStates(navGroups, prev),
        [itemHref]: !prev[itemHref],
      }));
      // Reset manual toggling flag after animation completes (500ms to be safe)
      setTimeout(() => setIsManualToggling(false), 500);
    },
    [navGroups],
  );

  const getBadgeValue = React.useCallback(
    (item: NavItem): string | undefined => {
      if (!item.badge) return undefined;
      if (item.badge === "dynamic") {
        return badges[item.href];
      }
      return item.badge;
    },
    [badges],
  );

  return {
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
  };
}
