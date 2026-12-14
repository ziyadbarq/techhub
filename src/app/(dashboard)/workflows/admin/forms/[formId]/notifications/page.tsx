import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getFormNotificationsContext } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

import { PageBreadcrumbLabel } from "@/contexts/breadcrumb-context";
import { NotificationBindingsClient } from "./bindings-client";

export const dynamic = "force-dynamic";

export default async function FormNotificationsPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_MANAGE_NOTIFICATIONS);

  const { formId } = await params;

  const context = await getFormNotificationsContext(formId);
  if (!context) notFound();
  const { form, emailTemplates, roles, bindings } = context;

  return (
    <div className="space-y-6">
      <PageBreadcrumbLabel
        label={form.name}
        path={`/workflows/admin/forms/${form.id}`}
      />
      <Button asChild variant="ghost" size="sm">
        <Link href={`/workflows/admin/forms/${form.id}`}>← Form</Link>
      </Button>

      <header>
        {/* block, not inline: an inline-flex h1 sits beside the eyebrow
            instead of under it. */}
        <h1 className="mt-1 flex flex-wrap items-center gap-3 text-3xl font-bold tracking-tight">
          {form.name}
          {form.isBuiltIn ? <Badge variant="outline">Built-in</Badge> : null}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-base">
          Bind email templates to events on this form. The notification
          dispatcher reads these bindings when an event fires.
        </p>
      </header>

      {emailTemplates.length === 0 ? (
        <Card className="p-5">
          <div className="space-y-3">
            <p className="text-foreground max-w-2xl text-sm">
              No email templates exist yet, so there is nothing to bind to this
              form&apos;s events. Create a template first, then come back here
              to choose which event sends it.
            </p>
            {/* A real link rather than a ghost button: inside a sentence the
                button variant renders without visible text. */}
            <Link
              href="/workflows/admin/email-templates"
              className="text-foreground text-sm font-medium underline underline-offset-4"
            >
              Go to Email templates
            </Link>
          </div>
        </Card>
      ) : (
        <NotificationBindingsClient
          formId={form.id}
          isBuiltIn={form.isBuiltIn}
          initialBindings={bindings.map((b) => ({
            id: b.id,
            event: b.event,
            emailTemplateKey: b.emailTemplateKey,
            recipientKind: b.recipientKind,
            recipientRoleId: b.recipientRoleId,
            roleName: b.role?.name ?? null,
            isActive: b.isActive,
          }))}
          emailTemplates={emailTemplates.map((t) => ({
            key: t.key,
            subject: t.subject,
          }))}
          roles={roles}
        />
      )}
    </div>
  );
}
