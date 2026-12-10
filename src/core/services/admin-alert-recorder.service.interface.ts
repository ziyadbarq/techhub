/**
 * Admin Alert Recorder Interface
 *
 * Persists system warnings and errors so administrators can review them in
 * the admin alerts inbox. The logger sends every warn/error that is not
 * marked `skipAdminAlert`; implementations decide how to store it.
 */

export type AdminAlertLevel = "WARN" | "ERROR";

export interface AdminAlertRecord {
  level: AdminAlertLevel;
  /** Originating logger scope, e.g. "UserSync.run". */
  source: string;
  /** Constant, human-readable message. Dynamic values belong in `context`. */
  message: string;
  context?: Record<string, unknown>;
}

export interface IAdminAlertRecorder {
  /**
   * Stores the alert, deduplicating repeats. Must never throw: failures to
   * record an alert must not break the request or job that logged it.
   */
  record(alert: AdminAlertRecord): Promise<void>;
}
