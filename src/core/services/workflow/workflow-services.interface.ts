/**
 * Core service interfaces for the Workflow Engine.
 *
 * Keeps workflow use cases, executors, and resolvers decoupled from
 * concrete infrastructure implementations.
 */

import type { NotificationChannel } from "@/generated/prisma";
import type {
  ActionKind,
  Expression,
  ExpressionContext,
} from "@/core/domain/workflow";
import type { Tx } from "@/core/repositories/workflow";

export interface IWorkflowTransactionClient {
  $transaction<T>(
    fn: (tx: Tx) => Promise<T>,
    options?: { maxWait?: number; timeout?: number },
  ): Promise<T>;
}

export interface IExpressionEvaluator {
  evaluate(expr: Expression, ctx: ExpressionContext): unknown;
  evaluateBoolean(expr: Expression, ctx: ExpressionContext): boolean;
  evaluateNumber(expr: Expression, ctx: ExpressionContext): number;
}

export interface CalendarSpec {
  timezone: string;
  workingHours: Record<string, Array<{ from: string; to: string }>>;
  holidays: string[];
}

export interface ICalendarService {
  workingMsBetween(start: Date, end: Date, cal: CalendarSpec): number;
  addWorkingMinutes(from: Date, minutes: number, cal: CalendarSpec): Date;
  calendarSpecFromDb(input: {
    timezone?: string | null;
    workingHoursJson: unknown;
    holidaysJson: unknown;
  }): CalendarSpec;
}

export interface DelegationResolution {
  resolved: string[];
  chains: Record<string, string[]>;
}

export interface IDelegationResolver {
  applyDelegations(
    tx: Tx,
    userIds: string[],
    now?: Date,
  ): Promise<DelegationResolution>;
}

export interface SendNotificationInput {
  userId: string;
  channel?: NotificationChannel;
  requestId?: string | null;
  stepInstanceId?: string | null;
  templateKey?: string;
  subject: string;
  body: string;
  payload?: Record<string, unknown>;
  actionLinks?: ActionKind[];
}

export interface SendToUsersInput extends Omit<
  SendNotificationInput,
  "userId" | "channel"
> {
  userIds: string[];
  formId?: string;
  emailByDefault?: boolean;
}

export interface INotificationService {
  send(tx: Tx, input: SendNotificationInput): Promise<{ id: string }>;
  sendToUsers(tx: Tx, input: SendToUsersInput): Promise<void>;
}

export interface ReferenceNumberFormatTokens {
  year4: string;
  year2: string;
  month: string;
  day: string;
  sequence: number;
}

export interface IReferenceNumberService {
  generate(formId: string, tx: Tx): Promise<string>;
  applyFormat(format: string, tokens: ReferenceNumberFormatTokens): string;
}
