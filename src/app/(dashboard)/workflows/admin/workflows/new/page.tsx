import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { NewWorkflowClient } from "./new-workflow-client";

export const dynamic = "force-dynamic";

export default async function NewWorkflowPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_DEFINITIONS_CREATE);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/workflows/designer">← Workflows</Link>
      </Button>

      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">New workflow</h1>
        <p className="text-muted-foreground max-w-2xl text-base">
          Define the steps a request goes through.
        </p>
      </header>

      <NewWorkflowClient />
    </div>
  );
}
