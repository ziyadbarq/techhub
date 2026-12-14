import { listRejectionPolicies } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { RejectionPoliciesClient } from "./rejection-policies-client";

export const dynamic = "force-dynamic";

export default async function RejectionPoliciesPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REJECTION_POLICIES_MANAGE);

  const policies = await listRejectionPolicies();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">
          Rejection policies
        </h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          What happens when a request is rejected — full restart vs resume from
          the rejection step.
        </p>
      </header>

      <RejectionPoliciesClient
        initialPolicies={policies.map((p) => ({
          id: p.id,
          name: p.name,
          restartMode: p.restartMode,
        }))}
      />
    </div>
  );
}
