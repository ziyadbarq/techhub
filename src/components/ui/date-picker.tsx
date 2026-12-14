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
                "flex h-11 w-full items-center gap-2.5 rounded-md border pr-10 pl-3.5 text-left text-sm transition-colors",
                "border-input bg-card text-foreground",
                "hover:border-foreground focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-1 focus-visible:outline-none",
                open && "border-ring",
                readOnly &&
                  "bg-muted text-muted-foreground hover:border-input cursor-not-allowed",
              )}
            >
              <CalendarIcon
                className="text-muted-foreground h-4 w-4 shrink-0"
                strokeWidth={1.75}
              />
              {selected ? (
                <span className="truncate">{format(selected, dateFormat)}</span>
              ) : (
                <span className="text-muted-foreground truncate">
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
              className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md transition-colors"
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
            className="data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 border-border bg-card z-[70] flex overflow-hidden rounded-xl border shadow-lg"
          >
            {quick.length > 0 ? (
              <div className="border-border bg-muted hidden w-36 flex-col gap-0.5 border-r p-2 sm:flex">
                <p className="text-muted-foreground px-2 pt-1 pb-1.5 text-xs">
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
                        "flex flex-col items-start rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                        active
                          ? "bg-card text-foreground font-semibold shadow-xs"
                          : "text-foreground hover:bg-card hover:text-foreground",
                      )}
                    >
                      {q.label}
                      <span className="text-muted-foreground text-[11px]">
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
              <div className="border-border flex items-center justify-between border-t px-3 py-2">
                <button
                  type="button"
                  onClick={() => pick(today)}
                  className="text-foreground hover:bg-muted hover:text-foreground rounded-md px-2 py-1 text-xs font-semibold"
                >
                  Today
                </button>
                {selected && clearable ? (
                  <button
                    type="button"
                    onClick={() => pick(undefined)}
                    className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-2 py-1 text-xs font-semibold"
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
            "flex h-11 w-32 items-center justify-between gap-2 rounded-md border px-3 text-sm transition-colors",
            "border-border bg-card text-foreground hover:border-input",
            "focus:ring-ring focus:border-transparent focus:ring-2 focus:outline-none",
            !value && "text-muted-foreground",
            readOnly && "bg-muted text-muted-foreground cursor-not-allowed",
          )}
        >
          <span className="tabular-nums">{display}</span>
          <ClockIcon
            className="text-muted-foreground h-4 w-4 shrink-0"
            strokeWidth={1.75}
          />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className="data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 border-border bg-card z-50 rounded-xl border p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-muted-foreground text-xs">Hour</span>
            <span className="text-muted-foreground text-xs">Minute</span>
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
          <div className="border-border mt-2 flex items-center justify-between border-t pt-2">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="text-muted-foreground hover:text-foreground text-xs font-semibold"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-foreground hover:text-foreground text-xs font-semibold"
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
      className="border-border bg-muted max-h-52 w-16 overflow-y-auto rounded-md border p-1"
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
                "h-8 rounded-md text-center text-sm tabular-nums transition-colors",
                selected
                  ? "bg-brand-accent text-brand-accent-foreground font-semibold"
                  : "text-foreground hover:bg-card hover:text-foreground",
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
