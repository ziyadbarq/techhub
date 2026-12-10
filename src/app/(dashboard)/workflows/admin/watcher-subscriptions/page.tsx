import { LinkButton } from "@/components/design";
import { listWatcherSubscriptionsWithOptions } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import { WatcherSubscriptionsClient } from "./watcher-subscriptions-client";

export const dynamic = "force-dynamic";

export default async function WatcherSubscriptionsPage() {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_WATCHERS_MANAGE);

  const { subs, forms, roles } = await listWatcherSubscriptionsWithOptions();

  return (
    <div className="space-y-6">
      <LinkButton href="/workflows/admin" variant="ghost" size="sm">
        ← Admin
      </LinkButton>

      <header className="space-y-1">
        <h1 className="text-h2">Watcher subscriptions</h1>
        <p className="text-subtitle text-slate max-w-2xl">
          Auto-add every member of a role as a watcher on every request
          submitted through a given form.
        </p>
      </header>

      <WatcherSubscriptionsClient
        initial={subs.map((s) => ({
          id: s.id,
          form: s.form,
          role: s.role,
        }))}
        forms={forms}
        roles={roles}
      />
    </div>
  );
}
