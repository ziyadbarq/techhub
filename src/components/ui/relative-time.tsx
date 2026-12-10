"use client";

import { useSyncExternalStore } from "react";

import { useDateFormat } from "@/contexts/user-preferences-context";
import { toValidDate } from "@/lib/utils/date-format";

const TICK_MS = 60_000;

/**
 * One shared interval drives every mounted `RelativeTime`, so a table with
 * many rows still schedules a single timer. It runs only while at least one
 * instance is mounted.
 */
const listeners = new Set<() => void>();
let tickCount = 0;
let timerId: ReturnType<typeof setInterval> | null = null;

function subscribe(onTick: () => void) {
  listeners.add(onTick);
  timerId ??= setInterval(() => {
    tickCount += 1;
    listeners.forEach((listener) => listener());
  }, TICK_MS);

  return () => {
    listeners.delete(onTick);
    if (listeners.size === 0 && timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  };
}

const getTick = () => tickCount;
// Server render and hydration use -1, so the absolute time is shown first
// and the relative label appears only after mount (no hydration mismatch).
const getServerTick = () => -1;

export interface RelativeTimeProps {
  value: Date | string | number | null | undefined;
  /** Short labels ("5m ago") instead of "about 5 minutes ago". */
  compact?: boolean;
  className?: string;
}

/**
 * Relative timestamp ("5 minutes ago") that re-renders every minute on the
 * client. Shows the absolute time in the user's timezone as a tooltip and as
 * the SSR/hydration fallback.
 */
export function RelativeTime({
  value,
  compact = false,
  className,
}: RelativeTimeProps) {
  const { formatDateTime, formatDateTimeWithTz, formatRelativeTime } =
    useDateFormat();
  const tick = useSyncExternalStore(subscribe, getTick, getServerTick);

  const date = toValidDate(value);
  if (!date) {
    return <span className={className}>—</span>;
  }

  const isMounted = tick >= 0;

  return (
    <time
      dateTime={date.toISOString()}
      title={formatDateTimeWithTz(date)}
      className={className}
    >
      {isMounted ? formatRelativeTime(date, compact) : formatDateTime(date)}
    </time>
  );
}
