"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { AlertCircle, Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

interface RequestOption {
  id: string;
  referenceNumber: string | null;
  status: string;
  outcome: string | null;
  requester: string | null;
  createdAt: string;
}

interface PickerResponse {
  requests: RequestOption[];
  hasMore?: boolean;
}

/**
 * Searchable picker for REQUEST_LINK fields. Stores the selected request's
 * id as the field value (so cascade and link rows can resolve it on submit).
 * The label shown to the user is `referenceNumber`.
 */
export function RequestLinkPicker({
  value,
  onChange,
  targetFormId,
  readOnly = false,
  placeholder = "Pick a request",
}: {
  value: string | undefined;
  onChange: (id: string) => void;
  targetFormId: string;
  readOnly?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<RequestOption[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [selected, setSelected] = useState<RequestOption | null>(null);

  // Fetch the currently-selected request directly by ID so older selections always resolve
  useEffect(() => {
    if (!value || !targetFormId) return;
    if (selected?.id === value) return;
    const controller = new AbortController();
    fetch(
      `/api/workflow/forms/${targetFormId}/requests?id=${encodeURIComponent(value)}`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Failed"))))
      .then((data: PickerResponse) => {
        const hit = data.requests[0];
        if (hit) setSelected(hit);
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [value, targetFormId, selected]);

  // Debounced search with AbortController whenever popover opens or query changes
  useEffect(() => {
    if (!open || !targetFormId) return;
    const controller = new AbortController();
    const trimmed = debouncedSearch.trim();
    const url = `/api/workflow/forms/${targetFormId}/requests${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ""}`;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok)
          throw new Error(`Request failed (${response.status})`);
        const data = (await response.json()) as PickerResponse;
        setItems(data.requests ?? []);
        setHasMore(Boolean(data.hasMore));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setItems([]);
        setHasMore(false);
        setError("Failed to load requests. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      controller.abort();
    };
  }, [open, debouncedSearch, targetFormId]);

  const displaySelected = selected && selected.id === value ? selected : null;
  const triggerLabel = displaySelected
    ? (displaySelected.referenceNumber ?? displaySelected.id.slice(0, 8))
    : "";

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={placeholder}
          disabled={readOnly}
          className={cn(
            "text-body-sm flex h-10 w-full items-center justify-between gap-2 rounded-md border px-3 transition-colors",
            "border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:border-[var(--color-hairline-strong)]",
            "focus:border-transparent focus:ring-2 focus:ring-[var(--color-brand-yellow)] focus:outline-none",
            !triggerLabel && "text-[var(--color-stone)]",
            readOnly &&
              "cursor-not-allowed bg-[var(--color-surface-soft)] text-[var(--color-stone)]",
          )}
        >
          <span className="truncate text-left">
            {triggerLabel ? (
              <span className="inline-flex items-center gap-2">
                <span className="text-body-sm-medium font-mono text-[var(--color-ink)]">
                  {triggerLabel}
                </span>
                {displaySelected?.requester ? (
                  <span className="text-caption text-[var(--color-stone)]">
                    · {displaySelected.requester}
                  </span>
                ) : null}
              </span>
            ) : (
              placeholder
            )}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[var(--color-stone)]"
            strokeWidth={1.75}
          />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className="data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 z-50 w-[var(--radix-popover-trigger-width)] min-w-[320px] overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] shadow-[var(--shadow-3)]"
        >
          <div
            role="search"
            className="flex items-center gap-2 border-b border-[var(--color-hairline-soft)] px-3 py-2"
          >
            <Search
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[var(--color-stone)]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              autoFocus
              aria-label="Search by reference number or requester"
              placeholder="Search by reference or requester…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSearch("");
                }
              }}
              className="text-body-sm flex-1 bg-transparent text-[var(--color-ink)] placeholder:text-[var(--color-stone)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="text-[var(--color-stone)] hover:text-[var(--color-ink)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div
            className="max-h-[320px] overflow-y-auto"
            role="listbox"
            aria-label="Matching requests"
          >
            {loading ? (
              <div
                role="status"
                aria-live="polite"
                className="text-body-sm px-3 py-6 text-center text-[var(--color-stone)]"
              >
                Loading…
              </div>
            ) : error ? (
              <div
                role="alert"
                className="text-destructive flex items-center justify-center gap-2 px-3 py-6 text-center text-sm"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : items.length === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="text-body-sm px-3 py-6 text-center text-[var(--color-stone)]"
              >
                No matching requests.
              </div>
            ) : (
              <>
                <ul className="py-1">
                  {items.map((r) => {
                    const isSelected = r.id === value;
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChange(r.id);
                            setSelected(r);
                            setOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-[var(--color-surface-soft)]",
                            isSelected && "bg-[var(--color-yellow-light)]",
                          )}
                        >
                          <Check
                            aria-hidden="true"
                            className={cn(
                              "h-4 w-4 shrink-0",
                              isSelected
                                ? "text-[var(--color-brand-yellow-deep)]"
                                : "opacity-0",
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-body-sm-medium truncate font-mono text-[var(--color-ink)]">
                              {r.referenceNumber ?? r.id.slice(0, 12)}
                            </p>
                            <p className="text-caption truncate text-[var(--color-stone)]">
                              {r.status}
                              {r.outcome ? ` · ${r.outcome}` : ""}
                              {r.requester ? ` · by ${r.requester}` : ""}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {hasMore && (
                  <div className="text-caption border-t border-[var(--color-hairline-soft)] px-3 py-2 text-center text-[var(--color-stone)]">
                    Showing first {items.length} results — type to narrow down
                  </div>
                )}
              </>
            )}
          </div>
          {value ? (
            <div className="border-t border-[var(--color-hairline-soft)] px-3 py-2 text-right">
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setSelected(null);
                }}
                className="text-caption-bold text-[var(--color-stone)] hover:text-[var(--color-ink)]"
              >
                Clear selection
              </button>
            </div>
          ) : null}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
