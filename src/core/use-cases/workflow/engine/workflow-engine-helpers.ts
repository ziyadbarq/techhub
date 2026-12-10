/**
 * Workflow Engine — pure step/graph helpers and action constants.
 */

import { ConfigurationError } from "@/core/domain/workflow";
import type {
  StepDefinition,
  TakeActionInput,
  WorkflowGraph,
} from "@/core/domain/workflow";

export const ACTION_TO_AUDIT: Record<TakeActionInput["action"], string> = {
  APPROVE: "step.approve",
  REJECT: "step.reject",
  COMPLETE: "step.complete",
  ACKNOWLEDGE: "step.acknowledge",
  REQUEST_INFO: "step.request_info",
  PROVIDE_INFO: "step.provide_info",
};

/** Steps that wait for a person to act. */
export const HUMAN_STEP_TYPES = new Set(["APPROVAL", "EXECUTION", "INFO_ACK"]);

/** A step's name as the workflow builder shows it. */
export function stepDisplayName(def: StepDefinition): string {
  if (def.name?.trim()) return def.name.trim();
  const words = def.key.replace(/[_-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : def.key;
}

/** The emailed one-click actions for a step a person must act on. */
export function actionLinksFor(def: StepDefinition) {
  return def.config.type === "APPROVAL"
    ? (["APPROVE", "REJECT"] as const)
    : def.config.type === "EXECUTION"
      ? (["COMPLETE"] as const)
      : def.config.type === "INFO_ACK"
        ? (["ACKNOWLEDGE"] as const)
        : undefined;
}

export function findStep(graph: WorkflowGraph, key: string): StepDefinition {
  const def = graph.steps.find((s) => s.key === key);
  if (!def) {
    throw new ConfigurationError(`Step not found in workflow graph: ${key}`);
  }
  return def;
}
