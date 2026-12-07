"use client";

/**
 * "New request" button that opens into a searchable list of the forms the
 * person can submit; picking one opens that form.
 */

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  FilePlus2,
  FileText,
  LoaderCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { RequestFormLink } from "../dashboard-types";

export function NewRequestPicker({ forms }: { forms: RequestFormLink[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [opening, startOpening] = useTransition();

  const pick = (formId: string) => {
    setOpen(false);
    startOpening(() => router.push(`/workflows/requests/new/${formId}`));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" aria-expanded={open} disabled={opening}>
          {opening ? (
            <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
          )}
          {opening ? "Opening…" : "New request"}
          <ChevronDown
            className={cn(
              "ml-1 h-3.5 w-3.5 transition-transform duration-300",
              open && "rotate-180",
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(26rem,calc(100vw-2rem))] origin-[var(--radix-popover-content-transform-origin)] overflow-hidden rounded-xl p-0 shadow-xl data-[state=closed]:duration-150 data-[state=open]:duration-200"
      >
        <Command>
          <div className="px-4 pt-3 pb-1">
            <p className="text-sm font-semibold">What do you need?</p>
            <p className="text-muted-foreground text-xs">
              Pick a form to fill in
            </p>
          </div>
          <CommandInput placeholder="Search forms…" autoFocus />
          <CommandList className="max-h-[min(22rem,60vh)]">
            <CommandEmpty>No form matches.</CommandEmpty>
            <CommandGroup>
              {forms.map((form, index) => (
                <CommandItem
                  key={form.id}
                  value={`${form.name} ${form.description ?? ""} ${form.id}`}
                  onSelect={() => pick(form.id)}
                  style={{ animationDelay: `${Math.min(index, 10) * 25}ms` }}
                  className="animate-in fade-in-0 slide-in-from-top-1 fill-mode-both group items-start gap-3 rounded-lg px-2.5 py-2 duration-300"
                >
                  <span className="bg-muted text-muted-foreground group-data-[selected=true]:bg-primary group-data-[selected=true]:text-primary-foreground mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors">
                    <FileText />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {form.name}
                    </span>
                    {form.description ? (
                      <span className="text-muted-foreground line-clamp-2 text-xs">
                        {form.description}
                      </span>
                    ) : null}
                  </span>
                  <ArrowRight className="text-muted-foreground mt-2 opacity-0 transition-opacity group-data-[selected=true]:opacity-100" />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          <div className="flex items-center justify-between border-t px-4 py-2">
            <span className="text-muted-foreground text-xs">
              {forms.length} form{forms.length === 1 ? "" : "s"}
            </span>
            <Link
              href="/workflows/forms"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground text-xs font-medium"
            >
              All forms →
            </Link>
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
