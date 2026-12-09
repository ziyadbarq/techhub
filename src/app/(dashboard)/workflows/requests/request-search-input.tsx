"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * The requests search box: results follow the typing (a short pause after
 * the last key), without pressing Enter. The query lives in the URL, so
 * links and the back button keep it; a new search starts at page one.
 * Inside the page's GET form, so Enter still works without JavaScript.
 */
export function RequestSearchInput({
  defaultValue,
  className,
  placeholder = "Search by reference, form or requester…",
  ariaLabel = "Search requests",
}: {
  defaultValue: string;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(defaultValue);
  const [pending, startTransition] = useTransition();
  const lastSent = useRef(defaultValue.trim());

  useEffect(() => {
    const query = value.trim();
    if (query === lastSent.current) return;
    const timer = setTimeout(() => {
      lastSent.current = query;
      const params = new URLSearchParams(searchParams.toString());
      if (query) params.set("q", query);
      else params.delete("q");
      params.delete("page");
      const qs = params.toString();
      startTransition(() => {
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [value, pathname, router, searchParams]);

  return (
    <input
      type="search"
      name="q"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && value) {
          event.preventDefault();
          setValue("");
        }
      }}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-busy={pending}
      autoComplete="off"
      className={className}
    />
  );
}
