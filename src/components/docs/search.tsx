"use client";

/**
 * Documentation Search Component
 * Client-side search with glossary expansion and Cmd+K support
 *
 * Features:
 * - Glossary-aware search (synonyms and related terms)
 * - Relevance-based ranking
 * - Keyboard navigation
 * - Query highlighting in results
 */

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  Search as SearchIcon,
  X,
  FileText,
  ArrowRight,
  CornerDownLeft,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { expandSearchQuery } from "@/lib/docs/glossary";

interface SearchResult {
  slug: string;
  title: string;
  description: string;
  excerpt: string;
  score: number;
  matchType: "title" | "description" | "content";
}

export interface SearchDocItem {
  slug: string;
  title: string;
  description: string;
  content: string;
}

interface DocsSearchContextValue {
  openSearch: () => void;
}

const DocsSearchContext = createContext<DocsSearchContextValue | null>(null);

export function DocsSearchTrigger() {
  const ctx = useContext(DocsSearchContext);
  return (
    <Button
      variant="outline"
      className="border-border/60 bg-muted/50 text-foreground hover:border-foreground/40 hover:bg-muted/80 relative w-full justify-start rounded-full text-sm shadow-[0_12px_30px_-24px_rgba(0,0,0,0.7)] transition"
      onClick={() => ctx?.openSearch()}
    >
      <SearchIcon
        aria-hidden="true"
        className="mr-2 h-4 w-4 text-emerald-300"
      />
      <span className="text-muted-foreground">Search documentation...</span>
    </Button>
  );
}

export function DocsSearchProvider({
  docs,
  children,
}: {
  docs: SearchDocItem[];
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const openSearch = useCallback(() => setIsOpen(true), []);

  return (
    <DocsSearchContext.Provider value={{ openSearch }}>
      {children}
      <DocsSearchDialog docs={docs} isOpen={isOpen} setIsOpen={setIsOpen} />
    </DocsSearchContext.Provider>
  );
}

interface SearchProps {
  docs: SearchDocItem[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

/**
 * Calculate relevance score for a document
 */
function calculateRelevanceScore(
  doc: SearchProps["docs"][0],
  searchTerms: string[],
): { score: number; matchType: "title" | "description" | "content" } {
  let score = 0;
  let matchType: "title" | "description" | "content" = "content";

  const lowerTitle = doc.title.toLowerCase();
  const lowerDesc = doc.description.toLowerCase();
  const lowerContent = doc.content.toLowerCase();

  for (const term of searchTerms) {
    // Title matches are most valuable
    if (lowerTitle.includes(term)) {
      score += 10;
      if (lowerTitle === term) score += 5; // Exact title match bonus
      matchType = "title";
    }
    // Description matches are second
    if (lowerDesc.includes(term)) {
      score += 5;
      if (matchType === "content") matchType = "description";
    }
    // Content matches
    if (lowerContent.includes(term)) {
      score += 1;
      // Bonus for multiple occurrences (safe literal substring count, no RegExp)
      let occurrences = 0;
      let pos = 0;
      while (
        term.length > 0 &&
        (pos = lowerContent.indexOf(term, pos)) !== -1
      ) {
        occurrences += 1;
        pos += term.length;
        if (occurrences >= 6) break;
      }
      score += Math.min(occurrences * 0.5, 3);
    }
  }

  return { score, matchType };
}

/**
 * Extract and highlight excerpt around matched term
 */
function extractExcerpt(
  content: string,
  searchTerms: string[],
  maxLength: number = 150,
): string {
  const lowerContent = content.toLowerCase();

  // Find the first matching term
  let matchIndex = -1;
  let matchedTerm = "";

  for (const term of searchTerms) {
    const index = lowerContent.indexOf(term);
    if (index !== -1 && (matchIndex === -1 || index < matchIndex)) {
      matchIndex = index;
      matchedTerm = term;
    }
  }

  if (matchIndex === -1) {
    // No match found, return beginning of content
    return (
      content.slice(0, maxLength) + (content.length > maxLength ? "..." : "")
    );
  }

  // Extract context around match
  const contextBefore = 50;
  const start = Math.max(0, matchIndex - contextBefore);
  const end = Math.min(
    content.length,
    matchIndex + matchedTerm.length + maxLength - contextBefore,
  );

  let excerpt = "";
  if (start > 0) excerpt += "...";
  excerpt += content.slice(start, end);
  if (end < content.length) excerpt += "...";

  return excerpt;
}

function DocsSearchDialog({ docs, isOpen, setIsOpen }: SearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Handle select function (defined before useEffect that uses it)
  const handleSelect = useCallback(
    (slug: string) => {
      setIsOpen(false);
      setQuery("");
      setResults([]);
      router.push(`/docs/${slug}`);
    },
    [router, setIsOpen],
  );

  // Keyboard navigation within results
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, results.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "Enter":
          e.preventDefault();
          if (results[selectedIndex]) {
            handleSelect(results[selectedIndex].slug);
          }
          break;
        case "Escape":
          setIsOpen(false);
          break;
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, results, selectedIndex, handleSelect, setIsOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (resultsRef.current && results.length > 0) {
      const selectedElement = resultsRef.current.children[
        selectedIndex
      ] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: "nearest" });
      }
    }
  }, [selectedIndex, results.length]);

  // Search function with glossary expansion
  const performSearch = useCallback(
    (searchQuery: string) => {
      if (!searchQuery.trim()) {
        setResults([]);
        setSelectedIndex(0);
        return;
      }

      // Expand query with glossary synonyms
      const searchTerms = expandSearchQuery(searchQuery);

      const searchResults = docs
        .map((doc) => {
          const { score, matchType } = calculateRelevanceScore(
            doc,
            searchTerms,
          );

          if (score === 0) {
            return null;
          }

          // Extract excerpt around match
          const excerpt = extractExcerpt(doc.content, searchTerms);

          return {
            slug: doc.slug,
            title: doc.title,
            description: doc.description,
            excerpt,
            score,
            matchType,
          };
        })
        .filter((result): result is SearchResult => result !== null)
        .sort((a, b) => b.score - a.score) // Sort by relevance
        .slice(0, 10);

      setResults(searchResults);
      setSelectedIndex(0);
    },
    [docs],
  );

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      performSearch(query);
    }, 150);

    return () => clearTimeout(timeoutId);
  }, [query, performSearch]);

  // Get match type label
  const getMatchTypeLabel = (matchType: SearchResult["matchType"]) => {
    switch (matchType) {
      case "title":
        return "Title match";
      case "description":
        return "Description match";
      default:
        return "Content match";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="border-border/60 bg-card/90 gap-0 p-0 shadow-2xl backdrop-blur sm:max-w-2xl">
        <DialogHeader className="border-border/60 border-b px-4 py-3">
          <DialogTitle className="sr-only">Search Documentation</DialogTitle>
          <div role="search" className="relative">
            <SearchIcon
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <Input
              ref={inputRef}
              type="search"
              aria-label="Search documentation"
              placeholder="Search documentation..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="border-border/60 bg-background/80 pr-10 pl-9 text-sm focus-visible:ring-emerald-300 [&::-webkit-search-cancel-button]:hidden"
              autoFocus
            />
            {query && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Clear search"
                className="absolute top-1/2 right-0 h-7 w-7 -translate-y-1/2 p-0"
                onClick={() => {
                  setQuery("");
                  setResults([]);
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Clear</span>
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* Search results */}
        <div className="max-h-[400px] overflow-y-auto p-2">
          {query && results.length === 0 ? (
            <div role="status" aria-live="polite" className="py-12 text-center">
              <p className="text-muted-foreground text-sm">
                No results found for &quot;{query}&quot;
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                Try different keywords or check for typos
              </p>
            </div>
          ) : results.length > 0 ? (
            <div
              ref={resultsRef}
              role="listbox"
              aria-label="Documentation search results"
              className="space-y-1"
            >
              {results.map((result, index) => (
                <button
                  key={result.slug}
                  type="button"
                  role="option"
                  aria-selected={selectedIndex === index}
                  onClick={() => handleSelect(result.slug)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={cn(
                    "w-full rounded-xl p-3 text-left transition-colors",
                    "focus:outline-none",
                    selectedIndex === index
                      ? "bg-emerald-400/10 ring-1 ring-emerald-300/30"
                      : "hover:bg-muted/50",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <FileText className="mt-1 h-4 w-4 flex-shrink-0 text-emerald-300" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{result.title}</p>
                        {selectedIndex === index && (
                          <ArrowRight className="text-muted-foreground h-3 w-3" />
                        )}
                      </div>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {result.description}
                      </p>
                      {result.excerpt && (
                        <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                          {result.excerpt}
                        </p>
                      )}
                      <p className="text-muted-foreground/60 mt-2 text-xs">
                        {getMatchTypeLabel(result.matchType)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center">
              <p className="text-muted-foreground text-sm">
                Start typing to search...
              </p>
              <p className="text-muted-foreground mt-2 text-xs">
                Search includes synonyms and related terms
              </p>
            </div>
          )}
        </div>

        {/* Keyboard hints footer */}
        {results.length > 0 && (
          <div className="border-border text-muted-foreground flex items-center gap-4 border-t px-4 py-2 text-xs">
            <span className="flex items-center gap-1">
              <kbd className="bg-muted rounded px-1.5 py-0.5">↑↓</kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" />
              Select
            </span>
            <span className="flex items-center gap-1">
              <kbd className="bg-muted rounded px-1.5 py-0.5">esc</kbd>
              Close
            </span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
