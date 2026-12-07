"use client";

/**
 * "New request" button that opens into a simple list of the forms the
 * person can submit; picking one opens that form.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, FilePlus2, FileText, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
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
        className="w-[min(24rem,calc(100vw-2rem))] origin-[var(--radix-popover-content-transform-origin)] rounded-xl p-1.5 shadow-xl data-[state=closed]:duration-150 data-[state=open]:duration-200"
      >
        <ul className="max-h-[min(24rem,60vh)] overflow-y-auto">
          {forms.map((form, index) => (
            <li
              key={form.id}
              style={{ animationDelay: `${Math.min(index, 10) * 25}ms` }}
              className="animate-in fade-in-0 slide-in-from-top-1 fill-mode-both duration-300"
            >
              <button
                type="button"
                onClick={() => pick(form.id)}
                className="group hover:bg-accent focus-visible:bg-accent flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors outline-none"
              >
                <span className="bg-muted text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground group-focus-visible:bg-primary group-focus-visible:text-primary-foreground mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {form.name}
                  </span>
                  {form.description ? (
                    <span className="text-muted-foreground line-clamp-2 text-xs">
                      {form.description}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
