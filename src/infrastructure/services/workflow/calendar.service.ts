/**
 * Calendar utilities for working-time computation. Used by the SLA calculator
 * to count only "working hours" toward elapsed time / deadlines (PRD §13).
 *
 * A calendar is timezone-aware. Working hours are wall-clock times in that
 * timezone (e.g. "09:00"–"17:00"). Holidays are full-day exclusions
 * keyed by YYYY-MM-DD in the calendar's timezone.
 */

import { injectable } from "inversify";
import {
  getZonedDateParts,
  zonedDateTimeToUtc,
  type ZonedDateParts,
} from "@/lib/utils/date-format";

export interface CalendarSpec {
  timezone: string;
  workingHours: Record<string, Array<{ from: string; to: string }>>;
  holidays: string[];
}

function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  return zonedDateTimeToUtc(year, month, day, hour, minute, 0, 0, timeZone);
}

function dayKeyFor(parts: ZonedDateParts): string {
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function parseClock(s: string): { h: number; m: number } {
  const [h, m] = s.split(":").map((n) => Number.parseInt(n, 10));
  return { h, m };
}

function* iterateWorkingSlots(
  start: Date,
  end: Date,
  cal: CalendarSpec,
): Generator<{ from: Date; to: Date }> {
  if (start.getTime() >= end.getTime()) return;

  let cursor = new Date(start.getTime());
  const holidaySet = new Set(cal.holidays);
  let safety = 0;

  while (cursor.getTime() < end.getTime() && safety < 400) {
    safety++;
    const z = getZonedDateParts(cursor, cal.timezone);
    const isHoliday = holidaySet.has(dayKeyFor(z));

    if (!isHoliday) {
      const slots = cal.workingHours[String(z.weekday)] ?? [];
      for (const slot of slots) {
        const fromClock = parseClock(slot.from);
        const toClock = parseClock(slot.to);
        const slotStart = zonedToUtc(
          z.year,
          z.month,
          z.day,
          fromClock.h,
          fromClock.m,
          cal.timezone,
        );
        const slotEnd = zonedToUtc(
          z.year,
          z.month,
          z.day,
          toClock.h,
          toClock.m,
          cal.timezone,
        );
        if (slotEnd.getTime() > slotStart.getTime()) {
          yield { from: slotStart, to: slotEnd };
        }
      }
    }

    cursor = zonedToUtc(z.year, z.month, z.day + 1, 0, 0, cal.timezone);
  }
}

export function workingMsBetween(
  start: Date,
  end: Date,
  cal: CalendarSpec,
): number {
  if (end.getTime() <= start.getTime()) return 0;
  let total = 0;
  for (const slot of iterateWorkingSlots(start, end, cal)) {
    const overlapStart = Math.max(slot.from.getTime(), start.getTime());
    const overlapEnd = Math.min(slot.to.getTime(), end.getTime());
    if (overlapEnd > overlapStart) {
      total += overlapEnd - overlapStart;
    }
  }
  return total;
}

/**
 * Project `from` forward by `minutes` of working time. Returns the wall-clock
 * UTC instant when that many working minutes will have elapsed. Skips
 * weekends, holidays, and non-working hours.
 */
export function addWorkingMinutes(
  from: Date,
  minutes: number,
  cal: CalendarSpec,
): Date {
  if (minutes <= 0) return from;
  let remainingMs = minutes * 60_000;
  let cursor = new Date(from.getTime());
  const holidaySet = new Set(cal.holidays);

  for (let safety = 0; safety < 400 && remainingMs > 0; safety++) {
    const z = getZonedDateParts(cursor, cal.timezone);
    const isHoliday = holidaySet.has(dayKeyFor(z));

    if (!isHoliday) {
      const slots = cal.workingHours[String(z.weekday)] ?? [];
      for (const slot of slots) {
        const fromClock = parseClock(slot.from);
        const toClock = parseClock(slot.to);
        const slotStart = zonedToUtc(
          z.year,
          z.month,
          z.day,
          fromClock.h,
          fromClock.m,
          cal.timezone,
        );
        const slotEnd = zonedToUtc(
          z.year,
          z.month,
          z.day,
          toClock.h,
          toClock.m,
          cal.timezone,
        );

        if (cursor.getTime() >= slotEnd.getTime()) continue;
        const startMs = Math.max(cursor.getTime(), slotStart.getTime());
        const available = slotEnd.getTime() - startMs;
        if (available <= 0) continue;

        if (remainingMs <= available) {
          return new Date(startMs + remainingMs);
        }
        remainingMs -= available;
        cursor = slotEnd;
      }
    }
    cursor = zonedToUtc(z.year, z.month, z.day + 1, 0, 0, cal.timezone);
  }

  return cursor;
}

/**
 * Convert raw DB JSON ({workingHoursJson, holidaysJson, timezone}) into a
 * CalendarSpec. Tolerant to missing fields — defaults to "always working".
 */
export function calendarSpecFromDb(input: {
  timezone?: string | null;
  workingHoursJson: unknown;
  holidaysJson: unknown;
}): CalendarSpec {
  const wh = input.workingHoursJson as
    | { days?: Record<string, Array<{ from: string; to: string }>> }
    | null
    | undefined;
  const days = wh?.days ?? {};
  const holidays = Array.isArray(input.holidaysJson)
    ? (input.holidaysJson as string[])
    : [];
  return {
    timezone: input.timezone ?? "UTC",
    workingHours: days,
    holidays,
  };
}

/**
 * Calendar service interface
 */
export interface ICalendarService {
  workingMsBetween(start: Date, end: Date, cal: CalendarSpec): number;
  addWorkingMinutes(from: Date, minutes: number, cal: CalendarSpec): Date;
  calendarSpecFromDb(input: {
    timezone?: string | null;
    workingHoursJson: unknown;
    holidaysJson: unknown;
  }): CalendarSpec;
}

@injectable()
export class CalendarService implements ICalendarService {
  workingMsBetween(start: Date, end: Date, cal: CalendarSpec): number {
    return workingMsBetween(start, end, cal);
  }

  addWorkingMinutes(from: Date, minutes: number, cal: CalendarSpec): Date {
    return addWorkingMinutes(from, minutes, cal);
  }

  calendarSpecFromDb(input: {
    timezone?: string | null;
    workingHoursJson: unknown;
    holidaysJson: unknown;
  }): CalendarSpec {
    return calendarSpecFromDb(input);
  }
}
