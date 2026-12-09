import Link from "next/link";

import { ChevronRight, FileText } from "lucide-react";

import { Badge, Card } from "@/components/design";
import { RequestSearchInput } from "@/app/(dashboard)/workflows/requests/request-search-input";
import { prisma } from "@/infrastructure/database/prisma/client";
import { FEATURE_FLAGS } from "@/lib/features/feature-flag-keys";
import { requireFeature } from "@/lib/features/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";
import { requirePermission } from "@/lib/permissions/server";

export const dynamic = "force-dynamic";

export default async function WorkflowFormsPage(props: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireFeature(FEATURE_FLAGS.WORKFLOW_ENGINE);
  await requirePermission(PERMISSIONS.WORKFLOWS_REQUESTS_SUBMIT);

  const params = await props.searchParams;
  const q = (params.q ?? "").trim().slice(0, 200);

  const forms = await prisma.form.findMany({
    // A form whose approval path isn't published can't be submitted (the
    // engine refuses it), so employees shouldn't be offered it.
    where: {
      isActive: true,
      publishedVersionId: { not: null },
      workflowDefinition: { publishedVersionId: { not: null } },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      description: true,
      publishedVersionId: true,
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <header className="space-y-1">
          <h1 className="text-h1">Browse Forms</h1>
          <p className="text-subtitle text-slate max-w-2xl">
            Pick a request type to fill it out and send it for approval.
          </p>
        </header>
        <form role="search" method="GET" className="w-full sm:w-80">
          <RequestSearchInput
            defaultValue={q}
            placeholder="Search forms by name or description…"
            ariaLabel="Search forms"
            className="border-input bg-background placeholder:text-muted-foreground h-9 w-full rounded-md border px-3 text-sm"
          />
        </form>
      </div>

      {forms.length === 0 ? (
        <Card>
          <p className="text-body-md text-slate">
            {q
              ? `No forms match "${q}".`
              : "No published forms are available yet. An administrator can publish an active form from Workflow Admin to make it available here."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {forms.map((f) => (
            <Link
              key={f.id}
              href={`/workflows/requests/new/${f.id}`}
              className="group bg-card hover:bg-muted/40 flex h-full flex-col rounded-xl border p-5 shadow-sm transition-colors"
            >
              <div className="flex items-start gap-3">
                <div className="bg-muted grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold">{f.name}</h2>
                  {f.description ? (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {f.description}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between pt-5">
                {f.publishedVersionId ? (
                  <Badge tone="success">Published</Badge>
                ) : (
                  <Badge tone="neutral">Draft only</Badge>
                )}
                <span className="flex items-center gap-1 text-sm font-medium">
                  Start
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
