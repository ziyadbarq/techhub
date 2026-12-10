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
