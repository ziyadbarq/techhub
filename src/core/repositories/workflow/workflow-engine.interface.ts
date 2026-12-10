import type {
  ActorContext,
  SubmitInput,
  TakeActionInput,
} from "@/core/domain/workflow";
import type { Tx } from "./types";

/** Cancellable outcomes (set when status → CANCELLED). */
export type CancelOutcome =
  "WITHDRAWN" | "REJECTED" | "SUPERSEDED" | "ABANDONED" | "EXPIRED";

/** Closable outcomes (set when status → CLOSED). */
export type CloseOutcome =
  "SUCCESSFUL" | "SUCCESSFUL_WITH_ISSUES" | "UNSUCCESSFUL";

/** Any terminal outcome — the union of CancelOutcome and CloseOutcome. */
export type TerminalOutcome = CancelOutcome | CloseOutcome;

export interface IWorkflowEngine {
  submit(
    input: SubmitInput,
    ctx: ActorContext,
  ): Promise<{ requestId: string; referenceNumber: string }>;
  /**
   * Submit a request inside an existing Prisma transaction (used by
   * `SubWorkflowStepExecutor` so child creation rolls back atomically with the parent).
   */
  submitInTx(
    tx: Tx,
    input: SubmitInput,
    ctx: ActorContext,
  ): Promise<{ requestId: string; referenceNumber: string }>;
  /**
   * Atomically apply mapped payload fields (with audit + field history + computed
   * field recomputation) and advance an active `WAIT_FOR_EVENT` step.
   */
  completeWaitForEvent(
    stepInstanceId: string,
    fieldUpdates: Record<string, unknown>,
    ctx: ActorContext,
  ): Promise<void>;
  resubmit(
    requestId: string,
    fieldUpdates: Record<string, unknown>,
    ctx: ActorContext,
  ): Promise<void>;
  takeAction(input: TakeActionInput, ctx: ActorContext): Promise<void>;
  /**
   * A form manager (or owner) corrects field values of a submitted request.
   * Recorded in the audit log and field history with the previous values.
   */
  correctFields(
    requestId: string,
    updates: Record<string, unknown>,
    ctx: ActorContext,
  ): Promise<void>;
  placeOnHold(
    requestId: string,
    holdReasonId: string,
    ctx: ActorContext,
  ): Promise<void>;
  resume(requestId: string, ctx: ActorContext): Promise<void>;
  cancel(
    requestId: string,
    outcome: CancelOutcome,
    note: string | undefined,
    ctx: ActorContext,
    outcomeCodeId?: string | null,
  ): Promise<void>;
  reject(
    stepInstanceId: string,
    reason: string,
    ctx: ActorContext,
  ): Promise<void>;
  reassign(
    stepInstanceId: string,
    toUserId: string,
    ctx: ActorContext,
  ): Promise<void>;
  forceAdvance(stepInstanceId: string, ctx: ActorContext): Promise<void>;
  overrideOutcome(
    requestId: string,
    outcome: TerminalOutcome,
    ctx: ActorContext,
    notes?: string,
    outcomeCodeId?: string | null,
  ): Promise<void>;
}
