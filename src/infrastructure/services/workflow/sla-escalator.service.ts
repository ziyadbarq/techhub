import { inject, injectable } from "inversify";

import type { PrismaClient } from "@/generated/prisma/server";
import { DI_TOKENS } from "@/di/types";
import type {
  SLAEscalationRule,
  StepConfig,
  StepDefinition,
  WorkflowGraph,
} from "@/core/domain/workflow";
import { actionLinksFor } from "@/core/use-cases/workflow/engine/workflow-engine-helpers";
import type { IWorkflowEngine } from "@/core/repositories/workflow";
import type { ILoggerService } from "@/core/services/logger.service.interface";

import { calendarSpecFromDb, type CalendarSpec } from "./calendar.service";
import type { ISLACalculator } from "./sla-calculator.service";
import type { INotificationService } from "./notification.service";

export interface TickResult {
  scanned: number;
  fired: number;
  skipped: number;
  errors: Array<{ stepInstanceId: string; ruleKey: string; error: string }>;
}

/**
 * SLA escalator service interface.
 *
 * Scans every ACTIVE step that has SLA config, evaluates its rules against
 * the append-only event log, and fires unfired rules. Idempotent via the
 * (stepInstanceId, ruleKey) unique constraint on sla_escalation_logs.
 *
 * Run from cron (every minute is fine). Safe to run concurrently — duplicate
 * fires are blocked by the unique constraint.
 */
export interface ISLAEscalator {
  tick(now?: Date): Promise<TickResult>;
}

@injectable()
export class SLAEscalatorService implements ISLAEscalator {
  private readonly logger: ILoggerService;

  constructor(
    @inject(DI_TOKENS.ILoggerService) logger: ILoggerService,
    @inject(DI_TOKENS.PrismaClient) private readonly db: PrismaClient,
    @inject(DI_TOKENS.IWorkflowEngine)
    private readonly engine: IWorkflowEngine,
    @inject(DI_TOKENS.IWorkflowNotificationService)
    private readonly notifications: INotificationService,
    @inject(DI_TOKENS.IWorkflowSLACalculator)
    private readonly calc: ISLACalculator,
  ) {
    this.logger = logger.child({ service: "SLAEscalatorService" });
  }

  async tick(now: Date = new Date()): Promise<TickResult> {
    const result: TickResult = {
      scanned: 0,
      fired: 0,
      skipped: 0,
      errors: [],
    };
    const calendarCache = new Map<string, CalendarSpec | null>();

    const activeSteps = await this.db.stepInstance.findMany({
      where: { status: "ACTIVE" },
      select: {
        id: true,
        stepKey: true,
        requestId: true,
        workflowVersionId: true,
        request: { select: { status: true } },
      },
    });

    if (activeSteps.length === 0) {
      return result;
    }

    // Batch-load all referenced workflow versions and fired escalation logs to avoid N+1 queries
    const uniqueVersionIds = [
      ...new Set(activeSteps.map((s) => s.workflowVersionId)),
    ];
    const activeStepIds = activeSteps.map((s) => s.id);

    const [workflowVersions, allFiredLogs] = await Promise.all([
      this.db.workflowVersion.findMany({
        where: { id: { in: uniqueVersionIds } },
        select: { id: true, graphJson: true },
      }),
      this.db.sLAEscalationLog.findMany({
        where: { stepInstanceId: { in: activeStepIds } },
        select: { stepInstanceId: true, ruleKey: true },
      }),
    ]);

    const workflowVersionMap = new Map(
      workflowVersions.map((wfv) => [
        wfv.id,
        wfv.graphJson as unknown as WorkflowGraph,
      ]),
    );
    const firedKeysByStep = new Map<string, Set<string>>();
    for (const log of allFiredLogs) {
      let keys = firedKeysByStep.get(log.stepInstanceId);
      if (!keys) {
        keys = new Set<string>();
        firedKeysByStep.set(log.stepInstanceId, keys);
      }
      keys.add(log.ruleKey);
    }

    for (const step of activeSteps) {
      result.scanned++;
      if (step.request.status === "ON_HOLD") {
        result.skipped++;
        continue;
      }

      const graph = workflowVersionMap.get(step.workflowVersionId);
      if (!graph) {
        result.skipped++;
        continue;
      }
      const def: StepDefinition | undefined = graph.steps.find(
        (s) => s.key === step.stepKey,
      );
      const sla =
        def && "sla" in def.config
          ? (def.config as Extract<StepConfig, { sla?: unknown }>).sla
          : undefined;
      if (!sla?.escalations || sla.escalations.length === 0) {
        result.skipped++;
        continue;
      }

      let calendar: CalendarSpec | null = null;
      if (sla.calendarId) {
        if (!calendarCache.has(sla.calendarId)) {
          const cal = await this.db.calendar.findUnique({
            where: { id: sla.calendarId },
            select: {
              timezone: true,
              workingHoursJson: true,
              holidaysJson: true,
            },
          });
          calendarCache.set(
            sla.calendarId,
            cal ? calendarSpecFromDb(cal) : null,
          );
        }
        calendar = calendarCache.get(sla.calendarId) ?? null;
      }

      const status = await this.calc.status(
        this.db,
        step.id,
        sla.durationMinutes,
        now,
        calendar,
      );

      const elapsedMinutes = status.totalElapsedMs / 60_000;

      // Record a single BREACH SLAEvent once a step crosses its SLA duration.
      if (status.hasBreached) {
        const existingBreach = await this.db.sLAEvent.findFirst({
          where: { stepInstanceId: step.id, eventType: "BREACH" },
          select: { id: true },
        });
        if (!existingBreach) {
          await this.db.sLAEvent.create({
            data: {
              stepInstanceId: step.id,
              eventType: "BREACH",
              payloadJson: {
                durationMinutes: sla.durationMinutes,
                elapsedMinutes: Math.round(elapsedMinutes),
              },
            },
          });
        }
      }

      const firedKeys = firedKeysByStep.get(step.id) ?? new Set<string>();

      for (const rule of sla.escalations) {
        if (firedKeys.has(rule.key)) continue;
        if (elapsedMinutes < rule.thresholdMinutes) continue;

        try {
          await this.fireRule(step.id, step.requestId, rule, def);
          result.fired++;
        } catch (error) {
          result.errors.push({
            stepInstanceId: step.id,
            ruleKey: rule.key,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    return result;
  }

  private async fireRule(
    stepInstanceId: string,
    requestId: string,
    rule: SLAEscalationRule,
    stepDef?: StepDefinition,
  ): Promise<void> {
    // Reserve the slot first to make ourselves idempotent against concurrent ticks.
    let logId: string;
    try {
      const created = await this.db.sLAEscalationLog.create({
        data: {
          stepInstanceId,
          ruleKey: rule.key,
          thresholdMs: rule.thresholdMinutes * 60_000,
          payloadJson: rule as unknown as object,
        },
        select: { id: true },
      });
      logId = created.id;
    } catch {
      // Unique constraint hit → another worker fired this rule first; bail out cleanly.
      return;
    }

    const systemActor = {
      userId: null,
      system: "sla_escalation",
    };

    try {
      switch (rule.action.kind) {
        case "REMINDER": {
          const snapshot = await this.db.assigneeSnapshot.findMany({
            where: { stepInstanceId },
            select: { userId: true },
          });
          if (snapshot.length > 0) {
            const formId = (
              await this.db.request.findUnique({
                where: { id: requestId },
                select: { formId: true },
              })
            )?.formId;
            await this.notifications.sendToUsers(this.db, {
              userIds: snapshot.map((s) => s.userId),
              formId: formId ?? undefined,
              requestId,
              stepInstanceId,
              subject: `Reminder: SLA threshold crossed`,
              body: `Action still pending (rule: ${rule.key})`,
              payload: { rule: rule.key },
              templateKey: "sla.reminder",
            });
          }
          break;
        }
        case "ADD_ASSIGNEE": {
          await this.db.assigneeSnapshot.upsert({
            where: {
              stepInstanceId_userId: {
                stepInstanceId,
                userId: rule.action.userId,
              },
            },
            update: {},
            create: { stepInstanceId, userId: rule.action.userId },
          });
          const req = await this.db.request.findUnique({
            where: { id: requestId },
            select: { formId: true, referenceNumber: true },
          });
          if (req) {
            const actionLinks = stepDef ? actionLinksFor(stepDef) : undefined;
            await this.notifications.sendToUsers(this.db, {
              userIds: [rule.action.userId],
              formId: req.formId,
              requestId,
              stepInstanceId,
              subject: `Escalation: action needed on ${req.referenceNumber}`,
              body: `You were added as an assignee due to SLA escalation (${rule.key}).`,
              payload: { rule: rule.key },
              templateKey: "step.action_needed",
              actionLinks: actionLinks ? [...actionLinks] : undefined,
            });
          }
          break;
        }
        case "REASSIGN": {
          await this.engine.reassign(
            stepInstanceId,
            rule.action.toUserId,
            systemActor,
          );
          break;
        }
        case "AUTO_ADVANCE": {
          await this.engine.forceAdvance(stepInstanceId, systemActor);
          break;
        }
        case "AUTO_REJECT": {
          await this.engine.reject(
            stepInstanceId,
            `SLA auto-reject (${rule.key})`,
            systemActor,
          );
          break;
        }
      }

      // Record every fired escalation in the audit trail (PRD §13.2)
      await this.db.auditEntry.create({
        data: {
          requestId,
          stepInstanceId,
          actorSystem: "sla_escalation",
          action: "step.sla_escalation",
          payloadJson: {
            ruleKey: rule.key,
            thresholdMinutes: rule.thresholdMinutes,
            actionKind: rule.action.kind,
          },
        },
      });
    } catch (error) {
      // Release the reservation so the next tick can retry the failed action.
      await this.db.sLAEscalationLog
        .delete({ where: { id: logId } })
        .catch(() => undefined);
      throw error;
    }
  }
}
