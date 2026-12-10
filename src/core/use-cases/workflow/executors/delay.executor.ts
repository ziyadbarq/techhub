/**
 * Delay Step Executor
 *
 * Waits N ms. Stores `scheduledFor` in `StepInstance.outcomeJson` so
 * `ScheduleTickService` advances the step once the delay has elapsed.
 * Activation completes immediately if duration is 0; otherwise stays ACTIVE.
 */

import { injectable } from "inversify";

import { InvalidStateError } from "@/core/domain/workflow";
import type { StepConfig } from "@/core/domain/workflow";
import type {
  ActionResult,
  ActivationResult,
  ExecCtx,
  IStepExecutor,
} from "@/core/repositories/workflow";

@injectable()
export class DelayStepExecutor implements IStepExecutor {
  readonly type = "DELAY" as const;

  async activate(config: StepConfig, exec: ExecCtx): Promise<ActivationResult> {
    const cfg = config as Extract<StepConfig, { type: "DELAY" }>;
    const durationMs = cfg.durationMs ?? 0;
    if (durationMs <= 0) return { kind: "AUTO_COMPLETE" };

    const scheduledFor = new Date(Date.now() + durationMs);
    await exec.tx.stepInstance.update({
      where: { id: exec.stepInstanceId },
      data: {
        outcomeJson: {
          scheduledFor: scheduledFor.toISOString(),
          durationMs,
        },
      },
    });

    return { kind: "ACTIVE" };
  }

  async handleAction(): Promise<ActionResult> {
    throw new InvalidStateError("Delay steps do not accept user actions");
  }
}
