import { describe, expect, it, vi } from "vitest";

import type { ExecCtx, IWorkflowEngine } from "@/core/repositories/workflow";
import type { ILoggerService } from "@/core/services/logger.service.interface";
import type { PrismaClient } from "@/generated/prisma/server";
import { ScheduleTickService } from "@/infrastructure/services/workflow/schedule-tick.service";
import { DelayStepExecutor } from "../delay.executor";
import { alignToMaintenanceWindow } from "../schedule.executor";

describe("DelayStepExecutor", () => {
  const executor = new DelayStepExecutor();

  it("auto-completes immediately when durationMs <= 0", async () => {
    const update = vi.fn();
    const exec = {
      tx: { stepInstance: { update } },
      stepInstanceId: "step-1",
    } as unknown as ExecCtx;

    const result = await executor.activate(
      { type: "DELAY", durationMs: 0 },
      exec,
    );
    expect(result).toEqual({ kind: "AUTO_COMPLETE" });
    expect(update).not.toHaveBeenCalled();
  });

  it("persists scheduledFor in outcomeJson and stays ACTIVE when durationMs > 0", async () => {
    const update = vi.fn<
      (arg: {
        data: { outcomeJson: { scheduledFor: string; durationMs: number } };
      }) => Promise<Record<string, never>>
    >(async () => ({}));
    const exec = {
      tx: { stepInstance: { update } },
      stepInstanceId: "step-1",
    } as unknown as ExecCtx;

    const before = Date.now();
    const result = await executor.activate(
      { type: "DELAY", durationMs: 60_000 },
      exec,
    );
    expect(result).toEqual({ kind: "ACTIVE" });
    expect(update).toHaveBeenCalledTimes(1);
    const saved = update.mock.calls[0][0].data.outcomeJson;
    expect(saved.durationMs).toBe(60_000);
    expect(new Date(saved.scheduledFor).getTime()).toBeGreaterThanOrEqual(
      before + 60_000 - 50,
    );
  });
});

describe("alignToMaintenanceWindow", () => {
  it("keeps timestamp inside an active maintenance window", () => {
    // 2026-12-13 is Sunday (dayOfWeek = 0). 23:00 UTC is inside 22..26 UTC.
    const inside = new Date("2026-12-13T23:00:00.000Z");
    const aligned = alignToMaintenanceWindow(inside, {
      dayOfWeek: 0,
      fromHour: 22,
      toHour: 26,
      timezone: "UTC",
    });
    expect(aligned.toISOString()).toBe(inside.toISOString());
  });

  it("projects an outside timestamp to the next maintenance window opening", () => {
    // 2026-12-13 is Sunday 10:00 UTC → should align to Sunday 22:00 UTC
    const before = new Date("2026-12-13T10:15:00.000Z");
    const aligned = alignToMaintenanceWindow(before, {
      dayOfWeek: 0,
      fromHour: 22,
      toHour: 26,
      timezone: "UTC",
    });
    expect(aligned.toISOString()).toBe("2026-12-13T22:00:00.000Z");
  });
});

describe("ScheduleTickService", () => {
  it("advances due DELAY and SCHEDULE steps and skips future ones", async () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    const findMany = vi.fn(async () => [
      {
        id: "step-delay-due",
        stepKey: "wait",
        activatedAt: new Date("2026-12-10T11:00:00.000Z"),
        outcomeJson: { scheduledFor: "2026-12-10T11:30:00.000Z" },
        workflowVersion: {
          graphJson: {
            start: "wait",
            steps: [
              {
                key: "wait",
                type: "DELAY",
                config: { type: "DELAY", durationMs: 1800_000 },
              },
            ],
          },
        },
      },
      {
        id: "step-sched-future",
        stepKey: "sched",
        activatedAt: new Date("2026-12-10T11:00:00.000Z"),
        outcomeJson: { scheduledFor: "2026-12-10T14:00:00.000Z" },
        workflowVersion: {
          graphJson: {
            start: "sched",
            steps: [
              { key: "sched", type: "SCHEDULE", config: { type: "SCHEDULE" } },
            ],
          },
        },
      },
    ]);

    const forceAdvance = vi.fn(async () => undefined);
    const logger = {
      child: () => ({ warn: vi.fn(), info: vi.fn() }),
    } as unknown as ILoggerService;

    const service = new ScheduleTickService(
      logger,
      { stepInstance: { findMany } } as unknown as PrismaClient,
      { forceAdvance } as unknown as IWorkflowEngine,
    );

    const res = await service.tick(now);
    expect(res.scanned).toBe(2);
    expect(res.fired).toBe(1);
    expect(res.errors).toEqual([]);
    expect(forceAdvance).toHaveBeenCalledWith("step-delay-due", {
      userId: null,
      system: "delay_tick",
    });
  });
});
