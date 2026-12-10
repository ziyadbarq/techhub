/**
 * Schedule Step Executor
 *
 * Defers completion until a target wall-clock time computed from
 * (now + leadTimeMinutes) projected through the configured calendar's
 * working hours, aligned to any named MaintenanceWindow, and pushed past any
 * BLOCK blackout period it lands in. The tick cron (`scheduleTick`)
 * auto-completes the step when its time arrives.
 */

import { inject, injectable } from "inversify";

import { DI_TOKENS } from "@/di/types";
import { InvalidStateError } from "@/core/domain/workflow";
import type { ActionKind, StepConfig } from "@/core/domain/workflow";
import type {
  ActionResult,
  ActivationResult,
  ExecCtx,
  IStepExecutor,
} from "@/core/repositories/workflow";
import type { ICalendarService } from "@/core/services/workflow/workflow-services.interface";

interface WindowRecurrence {
  dayOfWeek: number;
  fromHour: number;
  toHour: number;
  timezone?: string;
}

function parseRecurrence(raw: unknown): WindowRecurrence | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.dayOfWeek !== "number" ||
    typeof r.fromHour !== "number" ||
    typeof r.toHour !== "number" ||
    r.dayOfWeek < 0 ||
    r.dayOfWeek > 6 ||
    r.toHour <= r.fromHour
  ) {
    return null;
  }
  return {
    dayOfWeek: r.dayOfWeek,
    fromHour: r.fromHour,
    toHour: r.toHour,
    timezone: typeof r.timezone === "string" ? r.timezone : "UTC",
  };
}

/**
 * Returns local weekday (0 = Sun .. 6 = Sat) and hour (0..23) in `timeZone`.
 */
function zonedWeekdayAndHour(
  date: Date,
  timeZone: string,
): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    weekday: map[weekdayStr] ?? 0,
    hour: Number.parseInt(hourStr, 10) % 24,
  };
}

/**
 * Projects `from` to the earliest instant at or after `from` that falls inside
 * the recurring maintenance window (stepping by 1 hour up to 14 days).
 */
export function alignToMaintenanceWindow(
  from: Date,
  rec: WindowRecurrence,
): Date {
  const tz = rec.timezone || "UTC";
  const cursor = new Date(from.getTime());
  for (let step = 0; step < 24 * 14; step++) {
    const { weekday, hour } = zonedWeekdayAndHour(cursor, tz);
    const sameDayInWindow =
      weekday === rec.dayOfWeek && hour >= rec.fromHour && hour < rec.toHour;
    const prevDay = (weekday + 6) % 7;
    const nextDaySpillInWindow =
      rec.toHour > 24 && prevDay === rec.dayOfWeek && hour + 24 < rec.toHour;
    if (sameDayInWindow || nextDaySpillInWindow) {
      return cursor;
    }
    // Advance to the start of the next hour.
    cursor.setMinutes(0, 0, 0);
    cursor.setTime(cursor.getTime() + 3600_000);
  }
  return from;
}

@injectable()
export class ScheduleStepExecutor implements IStepExecutor {
  readonly type = "SCHEDULE" as const;

  constructor(
    @inject(DI_TOKENS.IWorkflowCalendarService)
    private readonly calendar: ICalendarService,
  ) {}

  async activate(config: StepConfig, exec: ExecCtx): Promise<ActivationResult> {
    const cfg = config as Extract<StepConfig, { type: "SCHEDULE" }>;
    const lead = cfg.leadTimeMinutes ?? 0;
    let scheduledFor = new Date(Date.now() + lead * 60_000);

    if (cfg.calendarId) {
      const cal = await exec.tx.calendar.findUnique({
        where: { id: cfg.calendarId },
        select: { timezone: true, workingHoursJson: true, holidaysJson: true },
      });
      if (cal) {
        const spec = this.calendar.calendarSpecFromDb(cal);
        scheduledFor = this.calendar.addWorkingMinutes(new Date(), lead, spec);
      }
    }

    let windowRecurrence: WindowRecurrence | null = null;
    if (cfg.windowName) {
      const win = await exec.tx.maintenanceWindow.findUnique({
        where: { name: cfg.windowName },
        select: { recurrenceJson: true },
      });
      windowRecurrence = parseRecurrence(win?.recurrenceJson);
      if (windowRecurrence) {
        scheduledFor = alignToMaintenanceWindow(scheduledFor, windowRecurrence);
      }
    }

    const blockBehavior = cfg.blackoutBehavior ?? "BLOCK";
    if (blockBehavior !== "IGNORE") {
      let safety = 0;
      while (safety++ < 50) {
        const blackout = await exec.tx.blackoutPeriod.findFirst({
          where: {
            behavior: "BLOCK",
            startsAt: { lte: scheduledFor },
            endsAt: { gt: scheduledFor },
          },
          select: { endsAt: true },
        });
        if (!blackout) break;
        scheduledFor = new Date(blackout.endsAt.getTime() + 60_000);
        if (windowRecurrence) {
          scheduledFor = alignToMaintenanceWindow(
            scheduledFor,
            windowRecurrence,
          );
        }
      }
    }

    await exec.tx.stepInstance.update({
      where: { id: exec.stepInstanceId },
      data: {
        outcomeJson: {
          scheduledFor: scheduledFor.toISOString(),
          calendarId: cfg.calendarId ?? null,
          windowName: cfg.windowName ?? null,
          leadTimeMinutes: lead,
        },
      },
    });

    return { kind: "ACTIVE" };
  }

  async handleAction(
    _config: StepConfig,
    action: ActionKind,
  ): Promise<ActionResult> {
    if (action === "COMPLETE") return { kind: "ADVANCE" };
    throw new InvalidStateError(
      `Schedule step does not accept action: ${action}`,
    );
  }
}
