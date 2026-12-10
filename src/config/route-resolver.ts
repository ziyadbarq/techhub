import { ROUTES_MANIFEST, type RouteDefinition } from "./routes-manifest";
import type { NavGroup, NavItem } from "./navigation.types";
import { isItemActive } from "./navigation.utils";

export interface MatchedRoute {
  route: RouteDefinition;
  params: Record<string, string>;
}

export interface BreadcrumbCrumb {
  label: string;
  path?: string;
  isCurrent: boolean;
}

interface CompiledDynamicRoute {
  route: RouteDefinition;
  regex: RegExp;
  paramNames: string[];
  staticSegmentCount: number;
  segmentCount: number;
  isCatchAll: boolean;
}

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/)[0] ?? "";
  if (!withoutQuery || withoutQuery === "/") return "/";
  return withoutQuery.replace(/\/+$/, "");
}

function formatSegmentLabel(segment: string): string {
  return decodeURIComponent(segment)
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Pre-index routes once at module load for O(1) static lookups and deterministic
// specificity-ordered dynamic matching.
const STATIC_ROUTE_MAP = new Map<string, RouteDefinition>();
const ROUTE_BY_PATTERN = new Map<string, RouteDefinition>();
const DYNAMIC_ROUTES: CompiledDynamicRoute[] = [];

for (const route of ROUTES_MANIFEST) {
  const normalizedPattern = normalizePathname(route.path);
  ROUTE_BY_PATTERN.set(normalizedPattern, route);

  if (!normalizedPattern.includes("[")) {
    STATIC_ROUTE_MAP.set(normalizedPattern, route);
    continue;
  }

  const segments = normalizedPattern.split("/").filter(Boolean);
  const paramNames: string[] = [];
  let staticSegmentCount = 0;
  let isCatchAll = false;

  const regexSegments = segments.map((segment) => {
    const catchAllMatch = /^\[\.\.\.(.+)\]$/.exec(segment);
    if (catchAllMatch) {
      isCatchAll = true;
      paramNames.push(catchAllMatch[1]);
      return "(.+)";
    }

    const dynamicMatch = /^\[(.+)\]$/.exec(segment);
    if (dynamicMatch) {
      paramNames.push(dynamicMatch[1]);
      return "([^/]+)";
    }

    staticSegmentCount += 1;
    return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });

  DYNAMIC_ROUTES.push({
    route,
    regex: new RegExp(`^/${regexSegments.join("/")}$`),
    paramNames,
    staticSegmentCount,
    segmentCount: segments.length,
    isCatchAll,
  });
}

// More specific routes first: non-catch-all > more static segments > more total segments.
DYNAMIC_ROUTES.sort((a, b) => {
  if (a.isCatchAll !== b.isCatchAll) return a.isCatchAll ? 1 : -1;
  if (a.staticSegmentCount !== b.staticSegmentCount) {
    return b.staticSegmentCount - a.staticSegmentCount;
  }
  return b.segmentCount - a.segmentCount;
});

/**
 * Match a concrete pathname against ROUTES_MANIFEST (static, [param], or [...slug]).
 */
export function matchRoute(pathname: string): MatchedRoute | null {
  const normalized = normalizePathname(pathname);

  const staticMatch = STATIC_ROUTE_MAP.get(normalized);
  if (staticMatch) {
    return { route: staticMatch, params: {} };
  }

  for (const candidate of DYNAMIC_ROUTES) {
    const match = candidate.regex.exec(normalized);
    if (!match) continue;

    const params: Record<string, string> = {};
    candidate.paramNames.forEach((name, idx) => {
      params[name] = match[idx + 1] ?? "";
    });
    return { route: candidate.route, params };
  }

  return null;
}

function substituteRouteParams(
  pattern: string,
  params: Record<string, string>,
): string | null {
  if (!pattern.includes("[")) return normalizePathname(pattern);

  let unresolved = false;
  const resolved = pattern.replace(/\[(?:\.\.\.)?([^\]]+)\]/g, (_, name) => {
    const value = params[name];
    if (!value) {
      unresolved = true;
      return "";
    }
    return value;
  });

  return unresolved ? null : normalizePathname(resolved);
}

/**
 * Build manifest-driven breadcrumbs for a pathname.
 *
 * - Walks `parentRoute` chains from `ROUTES_MANIFEST` so rewrites (like
 *   `/workflows/designer` → parent `/workflows/admin`) show the true hierarchy.
 * - Never generates dead 404 intermediate links for non-routable segments.
 * - Applies optional dynamic label overrides (e.g. entity name on detail pages).
 */
export function resolveBreadcrumbs(
  pathname: string | null | undefined,
  overrides?: Readonly<Record<string, string>>,
): BreadcrumbCrumb[] {
  const normalized = normalizePathname(pathname ?? "/dashboard");

  if (normalized === "/" || normalized === "/dashboard") {
    return [{ label: "Dashboard", path: "/dashboard", isCurrent: true }];
  }

  // Documentation uses category query links rather than intermediate pages.
  if (normalized === "/docs" || normalized.startsWith("/docs/")) {
    const docSegments = normalized.split("/").filter(Boolean).slice(1);
    const trail: BreadcrumbCrumb[] = [
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
      { label: "Documentation", path: "/docs", isCurrent: false },
    ];

    const category = docSegments[0];
    const lastSegment = docSegments[docSegments.length - 1];

    if (category) {
      trail.push({
        label: formatSegmentLabel(category),
        path: `/docs?category=${encodeURIComponent(category)}`,
        isCurrent: false,
      });
    }

    if (lastSegment && lastSegment !== category) {
      trail.push({
        label: overrides?.[normalized] ?? formatSegmentLabel(lastSegment),
        path: normalized,
        isCurrent: true,
      });
    } else if (trail.length === 2) {
      trail.push({ label: "Overview", isCurrent: true });
    } else {
      trail[trail.length - 1] = {
        ...trail[trail.length - 1],
        isCurrent: true,
      };
    }

    return trail;
  }

  const matched = matchRoute(normalized);
  if (matched) {
    const chain: RouteDefinition[] = [];
    const visited = new Set<string>();
    let current: RouteDefinition | undefined = matched.route;

    while (current && !visited.has(current.path)) {
      visited.add(current.path);
      chain.unshift(current);
      current = current.parentRoute
        ? ROUTE_BY_PATTERN.get(normalizePathname(current.parentRoute))
        : undefined;
    }

    const trail: BreadcrumbCrumb[] = [
      { label: "Dashboard", path: "/dashboard", isCurrent: false },
    ];

    const topPath = normalizePathname(chain[0].path);
    if (topPath.startsWith("/workflows/") && topPath !== "/workflows") {
      trail.push({
        label: "Workflows",
        path: "/workflows",
        isCurrent: false,
      });
    } else if (topPath.startsWith("/admin/") && topPath !== "/admin") {
      trail.push({
        label: "Admin",
        path: "/admin",
        isCurrent: false,
      });
    }

    chain.forEach((route, idx) => {
      const isLast = idx === chain.length - 1;
      const concretePath = isLast
        ? normalized
        : substituteRouteParams(route.path, matched.params);
      const overrideLabel =
        (concretePath ? overrides?.[concretePath] : undefined) ??
        overrides?.[route.path];

      trail.push({
        label: overrideLabel ?? route.label,
        path: concretePath ?? undefined,
        isCurrent: isLast,
      });
    });

    return trail;
  }

  // Fallback for unmanifested routes: only link segments that exist in the manifest.
  const segments = normalized
    .split("/")
    .filter((segment) => Boolean(segment) && segment !== "dashboard");

  const trail: BreadcrumbCrumb[] = [
    { label: "Dashboard", path: "/dashboard", isCurrent: false },
  ];

  segments.forEach((segment, idx) => {
    const candidatePath = "/" + segments.slice(0, idx + 1).join("/");
    const isLast = idx === segments.length - 1;
    const isRoutable = isLast || matchRoute(candidatePath) !== null;

    trail.push({
      label: overrides?.[candidatePath] ?? formatSegmentLabel(segment),
      path: isRoutable ? candidatePath : undefined,
      isCurrent: isLast,
    });
  });

  return trail;
}

function flattenNavItems(items: NavItem[]): NavItem[] {
  return items.flatMap((item) =>
    item.children ? [item, ...flattenNavItems(item.children)] : [item],
  );
}

/**
 * Resolve the single most-specific active navigation item href for a pathname.
 *
 * 1. Direct match via `isItemActive` (longest href wins so `/workflows/admin/access-services`
 *    is chosen over `/workflows/admin`, and `activeExcludes` are respected).
 * 2. Manifest `parentRoute` fallback (so rewritten routes like `/workflows/designer`
 *    resolve to `/workflows/admin`).
 */
export function resolveActiveNavHref(
  pathname: string | null | undefined,
  navGroups: readonly NavGroup[],
): string | null {
  if (!pathname) return null;
  const normalized = normalizePathname(pathname);
  const allItems = navGroups.flatMap((group) => flattenNavItems(group.items));

  const directMatches = allItems.filter((item) =>
    isItemActive(item, normalized),
  );
  if (directMatches.length > 0) {
    directMatches.sort((a, b) => b.href.length - a.href.length);
    return directMatches[0].href;
  }

  // Walk parentRoute chain from ROUTES_MANIFEST to find the nearest visible nav item.
  const matched = matchRoute(normalized);
  if (!matched) return null;

  const itemHrefSet = new Set(
    allItems.map((item) => normalizePathname(item.href)),
  );
  const visited = new Set<string>();
  let parentPattern = matched.route.parentRoute;

  while (parentPattern && !visited.has(parentPattern)) {
    visited.add(parentPattern);
    const normalizedParent = normalizePathname(parentPattern);
    if (itemHrefSet.has(normalizedParent)) {
      return normalizedParent;
    }
    const parentRoute = ROUTE_BY_PATTERN.get(normalizedParent);
    parentPattern = parentRoute?.parentRoute;
  }

  return null;
}
