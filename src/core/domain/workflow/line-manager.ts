/**
 * Who a person's line manager is.
 *
 * The manager from Microsoft Entra ID / Active Directory (Person.managerId,
 * linked by the user sync) comes first. The organisation unit's manager is
 * only a fallback for people with no manager in the directory, and never
 * the person themselves (the head of a unit doesn't approve their own
 * requests). Pure: the form, the engine and the approval step agree.
 */
export function lineManagerPersonId(person: {
  id: string;
  managerId: string | null;
  orgUnitManagerId: string | null;
}): string | null {
  if (person.managerId && person.managerId !== person.id) {
    return person.managerId;
  }
  if (person.orgUnitManagerId && person.orgUnitManagerId !== person.id) {
    return person.orgUnitManagerId;
  }
  return null;
}

export type LineManagerRequirement =
  | { kind: "never" }
  | { kind: "always" }
  | { kind: "when_service_requires"; serviceFieldKeys: string[] };

interface GraphStepLike {
  type?: string;
  config?: {
    type?: string;
    assignees?: Array<{ kind?: string }>;
    onlyWhenServiceRequiresManagerApproval?: string;
  };
}

const HUMAN_STEP_TYPES = new Set(["APPROVAL", "EXECUTION", "INFO_ACK"]);

/**
 * Whether a published workflow graph requires the requester to have a line
 * manager, and whether that requirement depends on a chosen access service.
 *
 * A step with a `FALLBACK` assignee spec does not hard-require a manager
 * because the engine falls back to the configured user field.
 */
export function workflowLineManagerRequirement(
  graph:
    | {
        steps?: GraphStepLike[];
      }
    | null
    | undefined,
): LineManagerRequirement {
  const serviceFieldKeys = new Set<string>();

  for (const step of graph?.steps ?? []) {
    const stepType = step.config?.type ?? step.type;
    if (!stepType || !HUMAN_STEP_TYPES.has(stepType)) continue;
    const assignees = step.config?.assignees;
    if (!Array.isArray(assignees)) continue;
    const usesRequesterManager = assignees.some(
      (spec) => spec?.kind === "REQUESTER_MANAGER",
    );
    if (!usesRequesterManager) continue;

    const gatingField =
      stepType === "APPROVAL"
        ? step.config?.onlyWhenServiceRequiresManagerApproval?.trim() || null
        : null;
    if (!gatingField) {
      return { kind: "always" };
    }
    serviceFieldKeys.add(gatingField);
  }

  if (serviceFieldKeys.size > 0) {
    return {
      kind: "when_service_requires",
      serviceFieldKeys: Array.from(serviceFieldKeys),
    };
  }
  return { kind: "never" };
}
