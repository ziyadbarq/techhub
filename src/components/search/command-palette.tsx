"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  FileText,
  User,
  Building2,
  Server,
  FileCheck,
  Package,
  Loader2,
  Briefcase,
  GitPullRequest,
  BookOpen,
  Laptop,
  MapPin,
  Network,
  Clock,
  AlertCircle,
  CornerDownLeft,
  X,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { globalSearchAction } from "@/interface-adapters/controllers/search.controller";
import type { SearchResultDTO } from "@/interface-adapters/dtos/search.dto";
import type { SearchEntityType } from "@/core/domain/entities/search/search-result.entity";
import { getVisibleNavGroups, type NavItem } from "@/config/navigation";
import { usePermissions } from "@/hooks/use-permissions";
import { useFeatureFlagsContext } from "@/contexts/feature-flags-context";
import { cn } from "@/lib/utils";

const RECENT_SEARCHES_KEY = "techhub_global_recent_searches";
const MAX_RECENT_SEARCHES = 5;

const ENTITY_ICONS: Record<
  SearchEntityType,
  React.ComponentType<{ className?: string }>
> = {
  asset: FileText,
  person: User,
  vendor: Building2,
  "configuration-item": Server,
  contract: FileCheck,
  "license-product": Package,
  service: Briefcase,
  "workflow-request": GitPullRequest,
  "kb-article": BookOpen,
  "intune-device": Laptop,
  location: MapPin,
  "organization-unit": Network,
};

const ENTITY_LABELS: Record<SearchEntityType, string> = {
  asset: "Assets",
  person: "People",
  vendor: "Vendors",
  "configuration-item": "Configuration Items",
  contract: "Contracts",
  "license-product": "License Products",
  service: "Services",
  "workflow-request": "Workflow Requests",
  "kb-article": "Knowledge Base",
  "intune-device": "Intune Devices",
  location: "Locations",
  "organization-unit": "Org Units",
};

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return <>{text}</>;

  const lower = text.toLowerCase();
  let bestIndex = -1;
  let bestLen = 0;

  for (const token of tokens) {
    const idx = lower.indexOf(token);
    if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
      bestIndex = idx;
      bestLen = token.length;
    }
  }

  if (bestIndex === -1) return <>{text}</>;

  return (
    <>
      {text.slice(0, bestIndex)}
      <mark className="bg-primary/15 text-foreground rounded-xs px-0.5 font-semibold">
        {text.slice(bestIndex, bestIndex + bestLen)}
      </mark>
      {text.slice(bestIndex + bestLen)}
    </>
  );
}

function loadRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const cleaned = term.trim();
  if (cleaned.length < 2) return loadRecentSearches();
  const next = [
    cleaned,
    ...loadRecentSearches().filter(
      (item) => item.toLowerCase() !== cleaned.toLowerCase(),
    ),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode errors
  }
  return next;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const {
    permissions,
    isLoading: permissionsLoading,
    isError: permissionsError,
    hasNoPermissions,
  } = usePermissions();
  const { enabledFeatures, isLoading: featuresLoading } =
    useFeatureFlagsContext();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResultDTO[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [selectedEntityFilter, setSelectedEntityFilter] =
    React.useState<SearchEntityType | null>(null);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);

  const trimmedQuery = query.trim();
  const lowerQuery = trimmedQuery.toLowerCase();
  const requestIdRef = React.useRef(0);

  // Load recent searches when palette opens
  React.useEffect(() => {
    if (open) {
      setRecentSearches(loadRecentSearches());
    }
  }, [open]);

  // Debounced search
  React.useEffect(() => {
    if (!trimmedQuery || trimmedQuery.length < 2) {
      requestIdRef.current += 1;
      setResults([]);
      setIsLoading(false);
      setErrorMessage(null);
      return;
    }

    const timeoutId = setTimeout(async () => {
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const response = await globalSearchAction({
          query: trimmedQuery,
          entityTypes: selectedEntityFilter
            ? [selectedEntityFilter]
            : undefined,
          limit: selectedEntityFilter ? 15 : 5,
        });

        if (requestId === requestIdRef.current) {
          if (response.success && response.data) {
            setResults(response.data);
          } else {
            setResults([]);
            setErrorMessage(
              !response.success
                ? response.error || "Search failed. Please try again."
                : "Search failed. Please try again.",
            );
          }
        }
      } catch {
        if (requestId === requestIdRef.current) {
          setResults([]);
          setErrorMessage("Search failed. Please try again.");
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [trimmedQuery, selectedEntityFilter]);

  // Group results by entity type
  const groupedResults = React.useMemo(() => {
    const grouped: Record<string, SearchResultDTO[]> = {};
    for (const result of results) {
      if (!grouped[result.entityType]) {
        grouped[result.entityType] = [];
      }
      grouped[result.entityType].push(result);
    }
    return grouped;
  }, [results]);

  const availableEntityTypes = React.useMemo(
    () => Object.keys(groupedResults) as SearchEntityType[],
    [groupedResults],
  );

  const handleSelect = (url: string) => {
    if (trimmedQuery.length >= 2) {
      setRecentSearches(saveRecentSearch(trimmedQuery));
    }
    requestIdRef.current += 1;
    router.push(url);
    onOpenChange(false);
    setQuery("");
    setResults([]);
    setSelectedEntityFilter(null);
    setErrorMessage(null);
  };

  const handleClearRecent = () => {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore storage errors
    }
    setRecentSearches([]);
  };

  // Visible navigation items filtered by permissions, feature flags, and query
  const visibleNavItems = React.useMemo(() => {
    if (
      permissionsLoading ||
      featuresLoading ||
      permissionsError ||
      hasNoPermissions
    ) {
      return [];
    }

    const flattenItems = (items: NavItem[]): NavItem[] =>
      items.flatMap((item) => {
        const { children, ...rest } = item;
        if (children && children.length > 0) {
          return [rest, ...flattenItems(children)];
        }
        return [rest];
      });

    return getVisibleNavGroups(permissions, { enabledFeatures }).flatMap(
      (group) => flattenItems(group.items),
    );
  }, [
    permissions,
    enabledFeatures,
    permissionsLoading,
    featuresLoading,
    permissionsError,
    hasNoPermissions,
  ]);

  const navigationResults = React.useMemo(() => {
    if (!lowerQuery || selectedEntityFilter) return [];

    const seen = new Set<string>();
    const matches: typeof visibleNavItems = [];
    for (const item of visibleNavItems) {
      if (seen.has(item.href)) continue;
      const haystack =
        `${item.title} ${item.description ?? ""} ${item.href}`.toLowerCase();
      if (haystack.includes(lowerQuery)) {
        seen.add(item.href);
        matches.push(item);
        if (matches.length >= 6) break;
      }
    }
    return matches;
  }, [lowerQuery, visibleNavItems, selectedEntityFilter]);

  // Reset on close and cancel any in-flight response application
  React.useEffect(() => {
    if (!open) {
      requestIdRef.current += 1;
      setQuery("");
      setResults([]);
      setIsLoading(false);
      setErrorMessage(null);
      setSelectedEntityFilter(null);
    }
  }, [open]);

  const totalMatches = navigationResults.length + results.length;

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      shouldFilter={false}
      contentClassName="top-[8%] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] w-[calc(100%-1.5rem)] max-w-2xl"
    >
      <div className="relative">
        <CommandInput
          placeholder="Search navigation, assets, people, workflows, docs..."
          aria-label="Global search"
          value={query}
          onValueChange={setQuery}
          className="pr-16"
        />
        {isLoading && (
          <Loader2
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 right-11 h-4 w-4 -translate-y-1/2 animate-spin"
          />
        )}
      </div>

      {/* Entity filter chips */}
      {(selectedEntityFilter || availableEntityTypes.length > 1) && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto border-b px-3 py-2"
          role="group"
          aria-label="Filter results by type"
        >
          <button
            type="button"
            onClick={() => setSelectedEntityFilter(null)}
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
              selectedEntityFilter === null
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground",
            )}
          >
            All
          </button>
          {(selectedEntityFilter
            ? [selectedEntityFilter]
            : availableEntityTypes
          ).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() =>
                setSelectedEntityFilter(
                  selectedEntityFilter === type ? null : type,
                )
              }
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
                selectedEntityFilter === type
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {ENTITY_LABELS[type]}
              {!selectedEntityFilter && groupedResults[type]
                ? ` (${groupedResults[type].length})`
                : ""}
            </button>
          ))}
        </div>
      )}

      {/* Screen-reader status announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {isLoading
          ? "Searching..."
          : errorMessage
            ? errorMessage
            : trimmedQuery.length >= 2
              ? `${totalMatches} result${totalMatches === 1 ? "" : "s"} found`
              : ""}
      </div>

      <CommandList className="max-h-[55vh] min-h-[260px] overflow-y-auto">
        {errorMessage && (
          <div
            role="alert"
            className="text-destructive flex items-center gap-2 px-4 py-6 text-sm"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {!errorMessage && (
          <CommandEmpty>
            {isLoading
              ? "Searching..."
              : !trimmedQuery
                ? "Start typing to search navigation or records"
                : trimmedQuery.length < 2
                  ? "Keep typing to search records (min 2 characters)"
                  : "No results found"}
          </CommandEmpty>
        )}

        {/* Recent searches when query is empty */}
        {!trimmedQuery && recentSearches.length > 0 && (
          <CommandGroup
            heading={
              <div className="flex items-center justify-between">
                <span>Recent Searches</span>
                <button
                  type="button"
                  onClick={handleClearRecent}
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px] font-normal"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  Clear
                </button>
              </div>
            }
          >
            {recentSearches.map((recent) => (
              <CommandItem
                key={`recent-${recent}`}
                value={`recent-${recent}`}
                onSelect={() => setQuery(recent)}
                className="flex items-center gap-2 px-2 py-2.5"
              >
                <Clock
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 opacity-50"
                />
                <span className="truncate text-sm">{recent}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {navigationResults.length > 0 && (
          <CommandGroup heading={`Navigation (${navigationResults.length})`}>
            {navigationResults.map((item) => {
              const Icon = item.icon || Search;
              return (
                <CommandItem
                  key={`nav-${item.href}`}
                  value={`nav-${item.href} ${item.title}`}
                  onSelect={() => handleSelect(item.href)}
                  className="flex items-center gap-2 px-2 py-3"
                >
                  <Icon
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 opacity-50"
                  />
                  <div className="flex flex-col gap-0.5 overflow-hidden">
                    <div className="truncate font-medium">
                      <HighlightMatch text={item.title} query={trimmedQuery} />
                    </div>
                    <div className="text-muted-foreground truncate text-xs">
                      {item.description ?? item.href}
                    </div>
                  </div>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {Object.entries(groupedResults).map(([entityType, items]) => {
          const typedKey = entityType as SearchEntityType;
          const Icon = ENTITY_ICONS[typedKey] || Search;
          const label = ENTITY_LABELS[typedKey] || entityType;

          return (
            <CommandGroup
              key={entityType}
              heading={`${label} (${items.length})`}
            >
              {items.map((result) => (
                <CommandItem
                  key={`${result.entityType}-${result.id}`}
                  value={`${result.entityType}-${result.id} ${result.title}`}
                  onSelect={() => handleSelect(result.url)}
                  className="flex items-center gap-2 px-2 py-3"
                >
                  <Icon
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 opacity-50"
                  />
                  <div className="flex flex-col gap-0.5 overflow-hidden">
                    <div className="truncate font-medium">
                      <HighlightMatch
                        text={result.title}
                        query={trimmedQuery}
                      />
                    </div>
                    {result.subtitle && (
                      <div className="text-muted-foreground truncate text-xs">
                        <HighlightMatch
                          text={result.subtitle}
                          query={trimmedQuery}
                        />
                      </div>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>

      {/* Keyboard shortcut footer */}
      <div className="text-muted-foreground flex items-center justify-between border-t px-3 py-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-[10px]">
              ↑↓
            </kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1">
            <kbd className="bg-muted inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px]">
              <CornerDownLeft className="h-2.5 w-2.5" aria-hidden="true" />
            </kbd>
            Select
          </span>
          <span className="flex items-center gap-1">
            <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-[10px]">
              Esc
            </kbd>
            Close
          </span>
        </div>
        {trimmedQuery.length >= 2 && !isLoading && !errorMessage && (
          <span>
            {totalMatches} result{totalMatches === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </CommandDialog>
  );
}
