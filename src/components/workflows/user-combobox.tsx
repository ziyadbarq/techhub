"use client";

/**
 * Pick one person from a long list: type part of a name or email, move with
 * the arrow keys, Enter to choose. Matching ignores case, accents and word
 * order ("ahmed harbi" finds "Ahmed Khalaf Alharbi").
 */

import { Check, ChevronsUpDown, X } from "lucide-react";
import { useMemo, useState } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  matchesSearch,
  normalizeSearchText,
  searchTerms,
} from "@/components/ui/data-table-search";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface UserComboboxOption {
  id: string;
  name: string | null;
  email: string;
}

/** Drawn at once; the rest are a few letters away. */
const MAX_SHOWN = 100;

export function UserCombobox({
  users,
  value,
  onChange,
  placeholder = "Choose a person",
  marked = [],
  markedLabel = "Assigned now",
  disabled = false,
  className,
}: {
  users: readonly UserComboboxOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  /** People to tag in the list (e.g. who the step is with now). */
  marked?: readonly string[];
  markedLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const indexed = useMemo(
    () =>
      [...users]
        .sort((a, b) => displayName(a).localeCompare(displayName(b)))
        .map((user) => ({
          user,
          text: normalizeSearchText(`${user.name ?? ""} ${user.email}`),
        })),
    [users],
  );
  const terms = searchTerms(query);
  const matches = terms.length
    ? indexed.filter((entry) => matchesSearch(entry.text, terms))
    : indexed;
  const shown = matches.slice(0, MAX_SHOWN);
  const markedSet = new Set(marked);
  const selected = users.find((u) => u.id === value) ?? null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="border-input bg-card text-foreground focus-visible:ring-ring flex h-auto min-h-10 w-full items-center gap-2.5 rounded-md border px-2.5 py-1.5 pr-9 text-left text-sm outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {selected ? (
              <>
                <Initial user={selected} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {displayName(selected)}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {selected.email}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-muted-foreground flex-1 truncate">
                {placeholder}
              </span>
            )}
          </button>
        </PopoverTrigger>
        {selected && !disabled ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Clear"
            className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 rounded p-1"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <ChevronsUpDown className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2" />
        )}
      </div>
      <PopoverContent
        align="start"
        className="z-[70] w-[min(28rem,calc(100vw-2rem))] p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search by name or email…"
          />
          <CommandList className="max-h-72">
            <CommandEmpty>No one matches “{query.trim()}”.</CommandEmpty>
            <CommandGroup>
              {shown.map(({ user }) => (
                <CommandItem
                  key={user.id}
                  value={user.id}
                  onSelect={() => {
                    onChange(user.id);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="gap-2.5"
                >
                  <Initial user={user} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{displayName(user)}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {user.email}
                    </span>
                  </span>
                  {markedSet.has(user.id) ? (
                    <span className="text-muted-foreground shrink-0 rounded-full border px-1.5 py-0.5 text-[10px]">
                      {markedLabel}
                    </span>
                  ) : null}
                  <Check
                    className={cn(
                      "h-4 w-4 shrink-0",
                      user.id === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <div className="text-muted-foreground border-t px-3 py-1.5 text-xs">
            {matches.length > shown.length
              ? `Showing ${shown.length} of ${matches.length} — type to narrow`
              : `${matches.length} ${matches.length === 1 ? "person" : "people"}`}
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function displayName(user: UserComboboxOption): string {
  return user.name?.replace(/\s+/g, " ").trim() || user.email;
}

function Initial({ user }: { user: UserComboboxOption }) {
  return (
    <span
      aria-hidden
      className="bg-warning/15 text-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium"
    >
      {displayName(user).slice(0, 1).toUpperCase()}
    </span>
  );
}
