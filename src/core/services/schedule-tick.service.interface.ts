export interface ScheduleTickResult {
  scanned: number;
  fired: number;
  errors: Array<{ stepInstanceId: string; error: string }>;
}

/**
 * Schedule tick service interface.
 *
 * Scans ACTIVE `SCHEDULE` and `DELAY` steps on non-held, non-terminal requests
 * and auto-completes any whose `scheduledFor` (persisted in
 * `StepInstance.outcomeJson` at activation) has arrived.
 */
export interface IScheduleTickService {
  tick(now?: Date): Promise<ScheduleTickResult>;
}
