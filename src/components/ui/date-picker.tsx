"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { addMonths, addWeeks, addYears, format, isSameDay } from "date-fns";
import { Calendar as CalendarIcon, Clock as ClockIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Calendar } from "@/components/ui/calendar";
import { useDateFormat } from "@/contexts/user-preferences-context";
import { cn } from "@/lib/utils";

export interface DatePickerProps {
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with `withTime`. Empty means no date. */
  value: string | undefined;
  onChange: (next: string) => void;
  readOnly?: boolean;
  /** Shows an extra time slot next to the date. */
  withTime?: boolean;
  /** Quick choices next to the calendar. */
  presets?: "none" | "future";
  /** Disables individual days in the calendar (for example, past dates). */
  disabled?: (date: Date) => boolean;
  /** Shows the clear control. Required fields pass `false`. */
  clearable?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * The one date (and optional time) picker for forms. The value is a
 * `YYYY-MM-DD` string, so the chosen calendar day is never shifted by a UTC
 * conversion. The day is shown in the user's `dateFormat` preference.
 *
 * Picking a day closes the calendar. With `presets="future"` (an expiry, an
 * end date) the calendar also offers quick choices: in a week, a month, 3 or
 * 6 months, a year.
 */
export function DatePicker({
  value,
  onChange,
  readOnly = false,
  withTime = false,
  presets = "none",
  disabled,
  clearable = true,
  placeholder = "Select a date",
  className,
}: DatePickerProps) {
  const { dateFormat } = useDateFormat();
  const [open, setOpen] = useState(false);
  const dateStr = withTime ? (value ?? "").slice(0, 10) : (value ?? "");
  const timeStr = withTime ? (value ?? "").slice(11, 16) : "";

  const parsedDate = dateStr ? new Date(`${dateStr}T00:00:00`) : undefined;
  const selected =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : undefined;

  const toDateStr = (d: Date) => format(d, "yyyy-MM-dd");

  const updateDate = (d: Date | undefined) => {
    if (!d) {
      onChange("");
      return;
    }
    const newDate = toDateStr(d);
    onChange(withTime ? `${newDate}T${timeStr || "09:00"}` : newDate);
  };

  const pick = (d: Date | undefined) => {
    updateDate(d);
    setOpen(false);
  };

  const updateTime = (t: string) => {
    // No date yet: today, so the value stays valid.
    onChange(`${dateStr || toDateStr(new Date())}T${t}`);
  };

  const today = new Date();
  const quick =
    presets === "future"
      ? [
          { label: "In 1 week", date: addWeeks(today, 1) },
          { label: "In 1 month", date: addMonths(today, 1) },
          { label: "In 3 months", date: addMonths(today, 3) },
          { label: "In 6 months", date: addMonths(today, 6) },
          { label: "In 1 year", date: addYears(today, 1) },
        ]
      : [];

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <div className="relative min-w-0 flex-1">
          <PopoverPrimitive.Trigger asChild>
            <button
              type="button"
              disabled={readOnly}
              className={cn(
                "text-body-md flex h-11 w-full items-center gap-2.5 rounded-md border pr-10 pl-3.5 text-left transition-colors",
                "border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] text-[var(--color-ink)]",
                "hover:border-[var(--color-charcoal)] focus-visible:border-[var(--color-brand-blue)] focus-visible:ring-1 focus-visible:ring-[var(--color-brand-blue)] focus-visible:outline-none",
                open && "border-[var(--color-brand-blue)]",
                readOnly &&
                  "cursor-not-allowed bg-[var(--color-surface-soft)] text-[var(--color-stone)] hover:border-[var(--color-hairline-strong)]",
              )}
            >
              <CalendarIcon
                className="h-4 w-4 shrink-0 text-[var(--color-stone)]"
                strokeWidth={1.75}
              />
              {selected ? (
                <span className="truncate">{format(selected, dateFormat)}</span>
              ) : (
                <span className="truncate text-[var(--color-stone)]">
                  {placeholder}
                </span>
              )}
            </button>
          </PopoverPrimitive.Trigger>
          {selected && !readOnly && clearable ? (
            <button
              type="button"
              aria-label="Clear date"
              onClick={() => updateDate(undefined)}
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--color-stone)] transition-colors hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 z-[70] flex overflow-hidden rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] shadow-[var(--shadow-3)]"
          >
            {quick.length > 0 ? (
              <div className="hidden w-36 flex-col gap-0.5 border-r border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] p-2 sm:flex">
                <p className="text-caption px-2 pt-1 pb-1.5 text-[var(--color-stone)]">
                  Quick pick
                </p>
                {quick.map((q) => {
                  const active = !!selected && isSameDay(selected, q.date);
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => pick(q.date)}
                      className={cn(
                        "text-body-sm flex flex-col items-start rounded-md px-2 py-1.5 text-left transition-colors",
                        active
                          ? "bg-[var(--color-canvas)] font-semibold text-[var(--color-ink)] shadow-[var(--shadow-1)]"
                          : "text-[var(--color-charcoal)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)]",
                      )}
                    >
                      {q.label}
                      <span className="text-[11px] text-[var(--color-stone)]">
                        {format(q.date, "d MMM yyyy")}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div>
              <div className="p-3">
                <Calendar
                  mode="single"
                  selected={selected}
                  defaultMonth={selected ?? today}
                  onSelect={pick}
                  disabled={disabled}
                  showOutsideDays
                  weekStartsOn={0}
                  className="border-0 bg-transparent p-0 shadow-none"
                />
              </div>
              <div className="flex items-center justify-between border-t border-[var(--color-hairline-soft)] px-3 py-2">
                <button
                  type="button"
                  onClick={() => pick(today)}
                  className="text-caption-bold rounded-md px-2 py-1 text-[var(--color-charcoal)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
                >
                  Today
                </button>
                {selected && clearable ? (
                  <button
                    type="button"
                    onClick={() => pick(undefined)}
                    className="text-caption-bold rounded-md px-2 py-1 text-[var(--color-stone)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {withTime ? (
        <TimePicker value={timeStr} onChange={updateTime} readOnly={readOnly} />
      ) : null}
    </div>
  );
}

/**
 * Popover-based time picker. Two scrollable columns (hours + minutes)
 * styled to match the date calendar. Emits `HH:mm` (24h). Snaps
 * minutes to 5-minute steps to keep the list tight.
 */
function TimePicker({
  value,
  onChange,
  readOnly = false,
}: {
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hoursRef = useRef<HTMLDivElement | null>(null);
  const minutesRef = useRef<HTMLDivElement | null>(null);

  const [hourStr, minuteStr] = value ? value.split(":") : ["", ""];
  const hourNum = hourStr ? Number.parseInt(hourStr, 10) : null;
  const minuteNum = minuteStr ? Number.parseInt(minuteStr, 10) : null;

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);

  const commit = (h: number | null, m: number | null) => {
    const hh = String(h ?? 9).padStart(2, "0");
    const mm = String(m ?? 0).padStart(2, "0");
    onChange(`${hh}:${mm}`);
  };

  // Scroll the current selection into view when the popover opens.
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      const scrollTo = (container: HTMLDivElement | null, selector: string) => {
        if (!container) return;
        const target = container.querySelector<HTMLElement>(selector);
        if (target) {
          container.scrollTop =
            target.offsetTop -
            container.clientHeight / 2 +
            target.clientHeight / 2;
        }
      };
      scrollTo(hoursRef.current, "[data-selected='true']");
      scrollTo(minutesRef.current, "[data-selected='true']");
    });
  }, [open]);

  const display = value || "--:--";

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          disabled={readOnly}
          className={cn(
            "text-body-sm flex h-11 w-32 items-center justify-between gap-2 rounded-md border px-3 transition-colors",
            "border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:border-[var(--color-hairline-strong)]",
            "focus:border-transparent focus:ring-2 focus:ring-[var(--color-brand-yellow)] focus:outline-none",
            !value && "text-[var(--color-stone)]",
            readOnly &&
              "cursor-not-allowed bg-[var(--color-surface-soft)] text-[var(--color-stone)]",
          )}
        >
          <span className="tabular-nums">{display}</span>
          <ClockIcon
            className="h-4 w-4 shrink-0 text-[var(--color-stone)]"
            strokeWidth={1.75}
          />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className="data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 z-50 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-3 shadow-[var(--shadow-3)]"
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-caption text-[var(--color-stone)]">Hour</span>
            <span className="text-caption text-[var(--color-stone)]">
              Minute
            </span>
          </div>
          <div className="flex gap-2">
            <TimeColumn
              scrollRef={hoursRef}
              items={hours}
              current={hourNum}
              onSelect={(h) => commit(h, minuteNum)}
            />
            <TimeColumn
              scrollRef={minutesRef}
              items={minutes}
              current={
                minuteNum !== null
                  ? // Snap non-multiples of 5 to the nearest slot for highlight.
                    Math.round(minuteNum / 5) * 5
                  : null
              }
              onSelect={(m) => commit(hourNum, m)}
            />
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-[var(--color-hairline-soft)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="text-caption-bold text-[var(--color-stone)] hover:text-[var(--color-ink)]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-caption-bold text-[var(--color-charcoal)] hover:text-[var(--color-ink)]"
            >
              Done
            </button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function TimeColumn({
  items,
  current,
  onSelect,
  scrollRef,
}: {
  items: number[];
  current: number | null;
  onSelect: (n: number) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={scrollRef}
      className="max-h-52 w-16 overflow-y-auto rounded-md border border-[var(--color-hairline-soft)] bg-[var(--color-surface-soft)] p-1"
    >
      <div className="flex flex-col gap-0.5">
        {items.map((n) => {
          const selected = current === n;
          return (
            <button
              key={n}
              type="button"
              data-selected={selected}
              onClick={() => onSelect(n)}
              className={cn(
                "text-body-sm h-8 rounded-md text-center tabular-nums transition-colors",
                selected
                  ? "bg-[var(--color-brand-yellow)] font-semibold text-[var(--color-ink)]"
                  : "text-[var(--color-charcoal)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)]",
              )}
            >
              {String(n).padStart(2, "0")}
            </button>
          );
        })}
      </div>
    </div>
  );
}
