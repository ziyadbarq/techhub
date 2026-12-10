/**
 * Workflow Engine — requester & access-service snapshot helpers.
 */

import {
  ConfigurationError,
  InvalidStateError,
  lineManagerPersonId,
  workflowLineManagerRequirement,
} from "@/core/domain/workflow";
import type { WorkflowGraph } from "@/core/domain/workflow";
import type { Tx } from "@/core/repositories/workflow";
import type {
  IAccessServiceRepository,
  IAccessServiceSnapshotRepository,
  IRequesterIdentitySnapshotRepository,
} from "@/core/repositories/workflow/access-service.repository.interface";
import { resolveRequesterSystemContext } from "./requester-system-fields";

/**
 * Ensure the requester has an assignable line manager whenever the workflow
 * has a `REQUESTER_MANAGER` step that will actually run for this submission.
 */
export async function assertLineManagerAvailable(
  tx: Tx,
  accessServices: IAccessServiceRepository,
  requesterId: string,
  graph: WorkflowGraph,
  fieldValues: Record<string, unknown>,
): Promise<void> {
  const requirement = workflowLineManagerRequirement(graph);
  if (requirement.kind === "never") return;

  let required = requirement.kind === "always";
  if (requirement.kind === "when_service_requires") {
    for (const fieldKey of requirement.serviceFieldKeys) {
      const serviceId = fieldValues[fieldKey];
      if (typeof serviceId !== "string" || !serviceId) {
        required = true;
        break;
      }
      const service = await accessServices.findById(serviceId, tx);
      if (!service || service.requireManagerApproval) {
        required = true;
        break;
      }
    }
  }
  if (!required) return;

  const systemCtx = requesterId
    ? await resolveRequesterSystemContext(tx, requesterId)
    : null;
  if (!systemCtx?.hasAssignableManager) {
    throw new InvalidStateError(
      "You cannot submit this request because you do not have an active line manager assigned in your profile. Contact your administrator.",
    );
  }
}

export async function createRequesterIdentitySnapshot(
  tx: Tx,
  requesterIdentitySnapshots: IRequesterIdentitySnapshotRepository,
  requestId: string,
  requesterId: string,
): Promise<void> {
  const person = await tx.person.findFirst({
    where: { userId: requesterId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      managerId: true,
      orgUnit: { select: { managerId: true } },
    },
  });

  let managerUserId: string | null = null;
  let managerName: string | null = null;
  let managerEmail: string | null = null;

  const managerPersonId = person
    ? lineManagerPersonId({
        id: person.id,
        managerId: person.managerId,
        orgUnitManagerId: person.orgUnit.managerId,
      })
    : null;
  if (managerPersonId) {
    const mgr = await tx.person.findUnique({
      where: { id: managerPersonId },
      select: {
        firstName: true,
        lastName: true,
        email: true,
        userId: true,
        isActive: true,
        isExcluded: true,
      },
    });
    if (mgr?.userId && mgr.isActive && !mgr.isExcluded) {
      managerUserId = mgr.userId;
      managerName = `${mgr.firstName} ${mgr.lastName}`.trim();
      managerEmail = mgr.email;
    }
  }

  const requesterName = person
    ? `${person.firstName} ${person.lastName}`.trim()
    : "";

  await requesterIdentitySnapshots.create(
    {
      requestId,
      requesterUserId: requesterId,
      requesterName,
      requesterEmail: person?.email ?? "",
      managerUserId,
      managerName,
      managerEmail,
    },
    tx,
  );
}

export async function createAccessServiceSnapshots(
  tx: Tx,
  accessServices: IAccessServiceRepository,
  accessServiceSnapshots: IAccessServiceSnapshotRepository,
  requestId: string,
  schemaFields: Array<{ key: string; type: string; config?: unknown }>,
  fieldValues: Record<string, unknown>,
): Promise<void> {
  const serviceFields = schemaFields.filter(
    (f) =>
      f.type === "LOOKUP" &&
      (f.config as { dataSource?: string } | undefined)?.dataSource ===
        "ACCESS_SERVICES",
  );

  for (const field of serviceFields) {
    const serviceId = fieldValues[field.key];
    if (typeof serviceId !== "string" || !serviceId) continue;

    // Re-read service and active assignees inside the transaction (A6: revalidate mutable state).
    const svcData = await accessServices.findById(serviceId, tx);
    if (!svcData || !svcData.isActive) {
      throw new ConfigurationError(
        `Access service "${serviceId}" is inactive or does not exist. ` +
          `Cannot create request snapshot.`,
      );
    }

    const [owners, cyber, impl] = await Promise.all([
      accessServices.findActiveAssigneesByRole(serviceId, "OWNER", tx),
      accessServices.findActiveAssigneesByRole(serviceId, "CYBERSECURITY", tx),
      accessServices.findActiveAssigneesByRole(serviceId, "IMPLEMENTER", tx),
    ]);
    const activeAssignees = [...owners, ...cyber, ...impl].map((a) => ({
      userId: a.userId,
      userName: a.userName,
      userEmail: a.userEmail,
      role: a.role,
    }));

    await accessServiceSnapshots.createSnapshot(
      {
        requestId,
        sourceFieldKey: field.key,
        accessServiceId: svcData.id,
        serviceName: svcData.name,
        serviceSlug: svcData.slug,
        requireManagerApproval: svcData.requireManagerApproval,
        instructions: svcData.instructions,
        assignees: activeAssignees,
      },
      tx,
    );
  }
}
