import type { RequestStatus } from "@/generated/prisma";

export interface EntryAutomationRule {
  /** Stable rule key — used for idempotency / logging. */
  key: string;
  description?: string;
  /** Filter applied via Prisma `where`. */
  matcher: {
    status?: RequestStatus;
    olderThanDays?: number;
    formId?: string;
  };
  /** Action to execute on each matched request. */
  action:
    | {
        kind: "CANCEL";
        outcome?: "ABANDONED" | "SUPERSEDED" | "EXPIRED" | "WITHDRAWN";
      }
    | { kind: "PLACE_ON_HOLD"; holdReasonKey: string }
    | { kind: "NOOP" };
}

export interface RunResult {
  matched: number;
  acted: number;
  errors: Array<{ requestId: string; error: string }>;
}

export interface OrphanedUploadCleanupResult {
  scanned: number;
  deleted: number;
  errors: Array<{ attachmentId: string; error: string }>;
}

/**
 * Entry automation runner interface.
 *
 * Scheduled rules that act on requests matching a filter. Run from cron
 * (e.g., once an hour). Idempotent at the action level — the engine's
 * transition guards prevent double-cancel of an already-closed request.
 */
export interface IEntryAutomationService {
  runRule(rule: EntryAutomationRule): Promise<RunResult>;
  runAll(rules: EntryAutomationRule[]): Promise<Record<string, RunResult>>;
  cleanupOrphanedUploads(
    olderThanHours?: number,
  ): Promise<OrphanedUploadCleanupResult>;
}
