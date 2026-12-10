import "server-only";
import { getPrisma } from "@/lib/di/get-prisma";
import { hasPermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { formAccessFor } from "@/core/domain/workflow";
import type { FormAccess } from "@/core/domain/workflow";

/** What the user may do on this form's requests as one of its people. */
export async function getFormAccess(
  userId: string,
  formId: string,
): Promise<FormAccess> {
  const rows = await getPrisma().formMember.findMany({
    where: { formId, userId },
    select: { role: true },
  });
  return formAccessFor(rows.map((r) => r.role));
}

/**
 * Who may see a request — its page, timeline, comments and attachments:
 *
 * - someone who may view every request (`workflows-requests:view`);
 * - its requester;
 * - anyone assigned to one of its steps, current or past;
 * - anyone watching the request (`Watcher` row);
 * - the form's people (owner, manager or viewer).
 */
export async function canSeeRequest(
  userId: string,
  requestId: string,
): Promise<boolean> {
  const request = await getPrisma().request.findUnique({
    where: { id: requestId },
    select: { requesterId: true, formId: true },
  });
  if (!request) return false;
  if (await hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW)) return true;
  if (
    request.requesterId === userId &&
    (await hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_VIEW_OWN, {
      resourceOwnerId: request.requesterId,
    }))
  ) {
    return true;
  }
  const assigned = await getPrisma().assigneeSnapshot.findFirst({
    where: { userId, stepInstance: { requestId } },
    select: { id: true },
  });
  if (assigned) return true;
  const watcher = await getPrisma().watcher.findFirst({
    where: { userId, requestId },
    select: { id: true },
  });
  if (watcher) return true;
  return (await getFormAccess(userId, request.formId)).canView;
}

/**
 * Who may cancel a request (the same rule for the button and the API):
 *
 * - someone who may cancel any request (`workflows-requests:cancel`);
 * - its requester, with `workflows-requests:cancel:own`;
 * - someone assigned to its current step, who may act on requests — so the
 *   person handling it can close a duplicate.
 */
export async function canCancelRequest(
  userId: string,
  request: { id: string; requesterId: string },
): Promise<boolean> {
  // With the owner passed, the ":own" variant satisfies it for the requester.
  if (
    await hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_CANCEL, {
      resourceOwnerId: request.requesterId,
    })
  ) {
    return true;
  }
  const assigned = await getPrisma().assigneeSnapshot.findFirst({
    where: {
      userId,
      stepInstance: { requestId: request.id, status: "ACTIVE" },
    },
    select: { id: true },
  });
  return (
    !!assigned && (await hasPermission(PERMISSIONS.WORKFLOWS_REQUESTS_ACT))
  );
}
