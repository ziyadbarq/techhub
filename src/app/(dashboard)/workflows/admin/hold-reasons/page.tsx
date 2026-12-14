import { listHoldReasons } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { HoldReasonsClient } from "./hold-reasons-client";

export const dynamic = "force-dynamic";

export default async function HoldReasonsPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_HOLD_REASONS_MANAGE);

  const reasons = await listHoldReasons();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Hold reasons</h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          Reasons that can pause an in-flight request.
        </p>
      </header>

      <HoldReasonsClient initialReasons={reasons} />
    </div>
  );
}
