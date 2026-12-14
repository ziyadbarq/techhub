import { listDelegationsWithUsers } from "@/interface-adapters/queries/workflow-admin.query";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requireWorkflowPage } from "@/lib/workflows/page-guard";

import { DelegationsClient } from "./delegations-client";

export const dynamic = "force-dynamic";

export default async function DelegationsPage() {
  await requireWorkflowPage(PERMISSIONS.WORKFLOWS_DELEGATIONS_MANAGE);

  const { delegations, users } = await listDelegationsWithUsers();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Delegations</h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          Out-of-office routing. When a user has an active delegation, every
          assignment to them redirects to their delegate (chains up to 3 hops).
        </p>
      </header>
      <DelegationsClient
        initial={delegations.map((d) => ({
          id: d.id,
          isActive: d.isActive,
          startsAt: d.startsAt.toISOString(),
          endsAt: d.endsAt?.toISOString() ?? null,
          fromUser: d.fromUser,
          toUser: d.toUser,
        }))}
        users={users}
      />
    </div>
  );
}
