import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PersonOption } from "@/components/workflows/people-picker";
import { getFormPeopleContext } from "@/interface-adapters/queries/workflow-admin.query";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";
import type { FormMemberRole } from "@/core/domain/workflow";

import { PageBreadcrumbLabel } from "@/contexts/breadcrumb-context";
import { FormPeopleClient } from "./form-people-client";

export const dynamic = "force-dynamic";

export default async function FormPeoplePage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_FORMS_UPDATE);

  const { formId } = await params;
  const context = await getFormPeopleContext(formId);
  if (!context) notFound();
  const { form, people, members } = context;

  const options: PersonOption[] = people.map((p) => ({
    id: p.userId ?? `person:${p.id}`,
    personId: p.id,
    userId: p.userId,
    name: `${p.firstName} ${p.lastName}`.trim(),
    email: p.email,
  }));
  const byId = new Map(options.map((o) => [o.id, o]));

  // A member who isn't in Persons (a local account) is still listed.
  const current: Record<FormMemberRole, PersonOption[]> = {
    OWNER: [],
    MANAGER: [],
    VIEWER: [],
  };
  for (const m of members) {
    const option = byId.get(m.user.id) ?? {
      id: m.user.id,
      personId: null,
      userId: m.user.id,
      name: m.user.name?.trim() || m.user.email,
      email: m.user.email,
    };
    if (!byId.has(option.id)) {
      byId.set(option.id, option);
      options.push(option);
    }
    current[m.role].push(option);
  }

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
        <h1 className="mt-1 flex flex-wrap items-center gap-3 text-3xl font-bold tracking-tight">
          {form.name}
          {form.isBuiltIn ? <Badge variant="outline">Built-in</Badge> : null}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-base">
          People with a role on every request of this form, besides the
          approvers in its workflow. An owner can also do what a manager and a
          viewer can; a manager can also do what a viewer can.
        </p>
      </header>

      <FormPeopleClient formId={form.id} people={options} initial={current} />
    </div>
  );
}
