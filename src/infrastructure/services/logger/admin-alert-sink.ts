/**
 * Admin alert sink
 *
 * Called by the Pino logger for every warn/error. Forwards it to the
 * IAdminAlertRecorder resolved from the container. The recorder is looked up
 * lazily because the logger is created before the container is fully built.
 *
 * Contexts marked `skipAdminAlert: true` are not recorded. Use it for
 * expected client errors (validation, not-found, permission denied) and for
 * performance telemetry, whose messages embed durations and would create a
 * new alert on every call.
 */

import { DI_TOKENS } from "@/di/types";
import type {
  AdminAlertLevel,
  IAdminAlertRecorder,
} from "@/core/services/admin-alert-recorder.service.interface";
import {
  getContainerFromState,
  isContainerInitialized,
} from "@/lib/logger-state";

/** Upper bound on in-flight writes; excess alerts are dropped during a DB outage. */
const MAX_PENDING_WRITES = 50;
let pendingWrites = 0;

export function captureAdminAlert(
  level: AdminAlertLevel,
  message: string,
  context?: Record<string, unknown>,
): void {
  if (context?.skipAdminAlert === true) return;
  // Tests use mocked containers; never write alerts to a real database from them.
  if (process.env.NODE_ENV === "test") return;
  if (pendingWrites >= MAX_PENDING_WRITES) return;
  if (!isContainerInitialized()) return;

  let recorder: IAdminAlertRecorder;
  try {
    const container = getContainerFromState();
    if (!container) return;
    recorder = container.get<IAdminAlertRecorder>(
      DI_TOKENS.IAdminAlertRecorder,
    );
  } catch {
    return;
  }

  const {
    module,
    function: fn,
    skipAdminAlert: _skip,
    ...rest
  } = context ?? {};
  const source = `${typeof module === "string" ? module : "app"}.${
    typeof fn === "string" ? fn : "unknown"
  }`;

  pendingWrites++;
  recorder
    .record({ level, source, message, context: rest })
    .catch(() => undefined)
    .finally(() => {
      pendingWrites--;
    });
}
