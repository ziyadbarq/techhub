/**
 * Workflow engine access for route handlers.
 *
 * Routes call the engine's state-changing methods (submit, cancel, takeAction,
 * overrideOutcome, ...). Resolution from the DI container happens here so the
 * presentation layer does not import the engine interface from `core/repositories`.
 */

import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { IWorkflowEngine } from "@/core/repositories/workflow";

export function getWorkflowEngine(): IWorkflowEngine {
  return getContainer().get<IWorkflowEngine>(DI_TOKENS.IWorkflowEngine);
}
