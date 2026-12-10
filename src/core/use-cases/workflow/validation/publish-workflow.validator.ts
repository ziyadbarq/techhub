/**
 * Validates a workflow graph draft before it can be published.
 * Returns an array of human-readable error strings; empty means valid.
 */

import type { WorkflowGraph, AssigneeSpec } from "@/core/domain/workflow";

export interface LinkedFormField {
  key: string;
  type: string;
  config?: Record<string, unknown>;
}

export interface PublishWorkflowValidationResult {
  isValid: boolean;
  errors: string[];
}

/** Recursively collect all AssigneeSpecs from a step */
function collectSpecs(spec: AssigneeSpec): AssigneeSpec[] {
  if (spec.kind === "FALLBACK") {
    return [spec, ...collectSpecs(spec.primary)];
  }
  return [spec];
}

function getAccessServiceFields(fields: LinkedFormField[]): Set<string> {
  return new Set(
    fields
      .filter(
        (f) =>
          f.type === "LOOKUP" &&
          (f.config as { dataSource?: string } | undefined)?.dataSource ===
            "ACCESS_SERVICES",
      )
      .map((f) => f.key),
  );
}

function getUserPickerFields(fields: LinkedFormField[]): Set<string> {
  return new Set(
    fields.filter((f) => f.type === "USER_PICKER").map((f) => f.key),
  );
}

export function validateWorkflowForPublish(
  graph: WorkflowGraph,
  linkedFormFields: LinkedFormField[], // fields from all linked published/draft form schemas
): PublishWorkflowValidationResult {
  const errors: string[] = [];
  const stepKeys = new Set(graph.steps.map((s) => s.key));
  const accessServiceFields = getAccessServiceFields(linkedFormFields);
  const userPickerFields = getUserPickerFields(linkedFormFields);

  // start key must exist
  if (!stepKeys.has(graph.start)) {
    errors.push(`Start step "${graph.start}" is not defined in the workflow.`);
  }

  for (const step of graph.steps) {
    // next targets must exist
    if (step.next) {
      if ("default" in step.next) {
        if (!stepKeys.has(step.next.default)) {
          errors.push(
            `Step "${step.key}" next.default "${step.next.default}" is not a defined step.`,
          );
        }
      } else if ("onAction" in step.next) {
        for (const [action, target] of Object.entries(step.next.onAction)) {
          if (!stepKeys.has(target)) {
            errors.push(
              `Step "${step.key}" next.onAction["${action}"] "${target}" is not a defined step.`,
            );
          }
        }
      }
    }

    // Validate assignees in approval / execution / info_ack steps
    const config = step.config as {
      assignees?: AssigneeSpec[];
      branches?: Array<{ when: unknown; goTo: string }>;
      default?: string;
    };

    if (config?.assignees) {
      for (const spec of config.assignees) {
        for (const s of collectSpecs(spec)) {
          if (s.kind === "ACCESS_SERVICE_ROLE") {
            if (accessServiceFields.size === 0) {
              errors.push(
                `Step "${step.key}" uses ACCESS_SERVICE_ROLE but no linked form has a LOOKUP[ACCESS_SERVICES] field.`,
              );
            } else if (!accessServiceFields.has(s.serviceSnapshotKey)) {
              errors.push(
                `Step "${step.key}" ACCESS_SERVICE_ROLE references field "${s.serviceSnapshotKey}" ` +
                  `which is not an ACCESS_SERVICES lookup field in the linked form.`,
              );
            }
          }

          if (s.kind === "FALLBACK") {
            if (!userPickerFields.has(s.fallbackFieldKey)) {
              errors.push(
                `Step "${step.key}" FALLBACK references fallbackFieldKey "${s.fallbackFieldKey}" ` +
                  `which is not a USER_PICKER field in the linked form.`,
              );
            }
          }
        }
      }
    }

    // A step gated on a service must point at a service lookup field.
    const gate = (
      step.config as { onlyWhenServiceRequiresManagerApproval?: string }
    ).onlyWhenServiceRequiresManagerApproval;
    if (gate !== undefined && gate !== null) {
      if (step.type !== "APPROVAL") {
        errors.push(
          `Step "${step.key}" can only depend on the chosen service when it is an APPROVAL step.`,
        );
      } else if (!accessServiceFields.has(gate)) {
        errors.push(
          `Step "${step.key}" depends on field "${gate}", which is not an ACCESS_SERVICES lookup field in the linked form.`,
        );
      }
    }

    // Validate CONDITIONAL_BRANCH branch targets
    if (step.type === "CONDITIONAL_BRANCH" && config?.branches) {
      for (const branch of config.branches) {
        if (!stepKeys.has(branch.goTo)) {
          errors.push(
            `CONDITIONAL_BRANCH "${step.key}" branch targets "${branch.goTo}" which is not a defined step.`,
          );
        }
      }
      if (config.default && !stepKeys.has(config.default)) {
        errors.push(
          `CONDITIONAL_BRANCH "${step.key}" default target "${config.default}" is not a defined step.`,
        );
      }
    }
  }

  // Detect cycles among auto-completing steps (which would infinite-loop inside
  // a single activateStep transaction).
  const AUTO_STEP_TYPES = new Set([
    "AUTOMATION",
    "NOTIFICATION",
    "CONDITIONAL_BRANCH",
    "WEBHOOK",
  ]);
  const autoAdj = new Map<string, string[]>();
  for (const step of graph.steps) {
    if (!AUTO_STEP_TYPES.has(step.type)) continue;
    const targets: string[] = [];
    if (step.next) {
      if ("default" in step.next && step.next.default) {
        targets.push(step.next.default);
      } else if ("onAction" in step.next && step.next.onAction) {
        targets.push(...Object.values(step.next.onAction));
      }
    }
    const cfg = step.config as {
      branches?: Array<{ goTo: string }>;
      default?: string;
    };
    if (cfg.branches) {
      for (const b of cfg.branches) targets.push(b.goTo);
    }
    if (cfg.default) targets.push(cfg.default);
    autoAdj.set(
      step.key,
      targets.filter(
        (t) =>
          autoAdj.has(t) ||
          graph.steps.some((s) => s.key === t && AUTO_STEP_TYPES.has(s.type)),
      ),
    );
  }
  const visitState = new Map<string, 1 | 2>(); // 1 = visiting, 2 = visited
  const hasAutoCycle = (node: string): boolean => {
    visitState.set(node, 1);
    for (const next of autoAdj.get(node) ?? []) {
      const state = visitState.get(next);
      if (state === 1) return true;
      if (!state && hasAutoCycle(next)) return true;
    }
    visitState.set(node, 2);
    return false;
  };
  for (const key of autoAdj.keys()) {
    if (!visitState.has(key) && hasAutoCycle(key)) {
      errors.push(
        `Workflow contains an automatic-step cycle involving "${key}" that would loop infinitely.`,
      );
      break;
    }
  }

  return { isValid: errors.length === 0, errors };
}
